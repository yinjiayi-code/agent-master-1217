# 接口权限挂接 实现计划书（api-permission-wiring）

> **For agentic workers:** REQUIRED SUB-SKILL: 用 superpowers:subagent-driven-development 或 superpowers:executing-plans 逐任务执行本计划。步骤用 `- [ ]` 复选框语法。**必须同时携带** `docs/design/plans/overview-plan.md`（§5 权限清单、§6 角色权限集、§7 契约是权威）与 `docs/prd/PROJECT_SPEC_V2.md` §5.3。依赖 permission-core 已完成（`require_permission`、`get_user_permission_codes`、`GET /auth/permissions`、`test/conftest.py` 的 `client`/`seed_rbac`/`auth_headers`）。

**Goal：** 把 `/api/v1` 下 **72 个业务路由**逐一声明所需权限编码，使未授权请求在业务逻辑执行之前被拒绝（业务码 403），并用两个守护测试保证"漏挂"和"清单过期"都能被自动发现；同时补上"不能删除自己的账号"这条防呆规则。

**Architecture：** 只改 9 个 `src/modules/*/api.py` 的 `@router.*(...)` 装饰器参数（追加 `dependencies=[Depends(require_permission("…"))]`）与 3 个需要当前用户的端点的参数注入，**不改 service/repository 的业务逻辑、不改 schema、不改异常 handler**。每个模块的验证方式是同一个"权限矩阵"测试：匿名 → 401；viewer/operator 按角色权限集分别期望 403 或"非 401/403"；超管恒非 403。最后由一个遍历 `app.routes` 的守护测试锁定 77 个路由的完整清单。

**Tech Stack：** Python 3.13 / FastAPI 0.135.1 / pytest 9.0.2 + pytest-asyncio 1.3.0 / httpx 0.28.1（`AsyncClient` + `ASGITransport`，已在 `requirements.txt`）。

**Spec：** `docs/prd/PROJECT_SPEC_V2.md` §5.1、§5.3、§8.1(2)(4)。

## Global Constraints

见 overview-plan.md §9。本模块额外强调：

- 权限编码只能取自 overview-plan.md §5 的 56 条；写错一个字符会被守护测试抓到（`_required_permission` 与映射表逐字比对）。
- 挂接必须发生在业务逻辑之前：用装饰器的 `dependencies=[...]`（不引入未使用的参数），只有确实需要当前用户的 3 个端点用返回值注入。
- 403 的判定结果：HTTP 200 + `{"code":403,"message":"无权限执行该操作","data":null}`；401 保持现状。
- **不改** `src/modules/*/service.py` 与 `repository.py`，唯一例外：`UserService.delete_user` 加一个 `current_user_id` 参数（Task 6）。
- 矩阵测试对"允许"的用例只断言 `code not in (401, 403)`——业务层找不到记录时返回 404/422 属于正常，不在本模块断言范围（本模块只验证授权层）。
- `GET /api/v1/roles/` 与 `GET /api/v1/permissions/` 的实际路径带结尾斜杠（`role/api.py:54`、`permission/api.py:45` 写的是 `"/"`），测试与前端请求都必须带斜杠，否则被 Starlette 307 重定向。
- 提交消息由用户指定。

## Review Focus（本模块承担 overview §10 的哪几条）

| overview 编号 | 本模块怎么兜住 |
|---------------|----------------|
| R-1 业务码 401/403 都走 HTTP 200，前端与测试都容易误按 HTTP 状态判断 | 每个矩阵测试的匿名分支断言 `resp.status_code == 200 and body["code"] == 401`；越权分支断言 `body["code"] == 403` |
| R-3 `user/api.py:47` 端点函数名 `get_current_user` 遮蔽了 import 的同名依赖 | Task 6 Step 3 显式禁令 + Task 7 守护测试（该模块 8 个路由的挂接逐一比对） |
| R-4 逐个挂接时漏挂（`""` 空路径路由、`/{id}/config` 复合路径最容易漏） | Task 7 `test_every_api_v1_route_is_declared_in_the_map` 用**集合相等**判定，多挂/少挂都失败 |
| 新增风险：某模块用了 `include_router` 级挂接导致守护测试看不到权限，或权限挂在了错误的装饰器上 | Task 7 断言权限必须出现在该路由自身的 `route.dependencies` 树里 |
| 新增风险：`GET /prompts/{id}/versions` 与 `GET /agents/{id}/versions` 权限合并规则不同（前者并入 `prompt:read`，后者独立 `agent:version`），写错会让 viewer 看到或看不到版本页 | Task 3 与 Task 1 的矩阵分别钉死这两行 |

## 挂接规范（所有 Task 共用）

**A. 不需要当前用户 → `dependencies`（首选，端点签名零改动）**

```python
# 改前（src/modules/agent/api.py:55）
@router.delete("/{agent_id}", response_model=ResponseSchema, summary="删除Agent")
# 改后
@router.delete("/{agent_id}", response_model=ResponseSchema, summary="删除Agent",
               dependencies=[Depends(require_permission("agent:delete"))])
```

**B. 需要当前用户 → 返回值注入（仅 3 处）**

```python
# src/modules/knowledge/api.py:81 upload_document：把 Depends(get_current_user) 换成
current_user: User = Depends(require_permission("knowledge:document:upload"))
# src/modules/user/api.py:94 delete_user：注入 current_user 并传给 service（防自删）
# src/modules/auth/api.py（permission-core Task 5 已完成）保持 get_current_user（仅需登录，无编码）
```

**禁止的写法**

- `APIRouter(..., dependencies=[...])` 或 `include_router(..., dependencies=[...])`：整模块共用一个编码，粒度错误。
- 在 service 内部读 `current_user` 做判断：越层，且无法被守护测试发现。
- 在 `user/api.py` 第 47 行之后写 `Depends(get_current_user)`：该文件里这个名字已被端点函数遮蔽。

**权限映射总表（72 行，权威；`V`=viewer 允许，`O`=operator 允许）**

| # | 方法 | 路径（`/api/v1` 前缀已含） | 权限编码 | V | O | 文件:行 |
|---|------|---------------------------|----------|---|---|---------|
| 1 | POST | `/agents` | `agent:create` | ✗ | ✔ | agent/api.py:19 |
| 2 | GET | `/agents` | `agent:read` | ✔ | ✔ | :28 |
| 3 | GET | `/agents/{agent_id}` | `agent:read` | ✔ | ✔ | :37 |
| 4 | PUT | `/agents/{agent_id}` | `agent:update` | ✗ | ✔ | :46 |
| 5 | DELETE | `/agents/{agent_id}` | `agent:delete` | ✗ | ✗ | :55 |
| 6 | POST | `/agents/{agent_id}/start` | `agent:run` | ✗ | ✔ | :64 |
| 7 | POST | `/agents/{agent_id}/stop` | `agent:run` | ✗ | ✔ | :73 |
| 8 | POST | `/agents/{agent_id}/publish` | `agent:publish` | ✗ | ✔ | :82 |
| 9 | GET | `/agents/{agent_id}/versions` | `agent:version` | ✔ | ✔ | :91 |
| 10 | POST | `/agents/{agent_id}/rollback` | `agent:rollback` | ✗ | ✔ | :100 |
| 11 | POST | `/models` | `model:create` | ✗ | ✔ | model/api.py:16 |
| 12 | GET | `/models` | `model:read` | ✔ | ✔ | :25 |
| 13 | GET | `/models/{model_id}` | `model:read` | ✔ | ✔ | :35 |
| 14 | PUT | `/models/{model_id}` | `model:update` | ✗ | ✔ | :44 |
| 15 | DELETE | `/models/{model_id}` | `model:delete` | ✗ | ✗ | :54 |
| 16 | POST | `/providers` | `provider:create` | ✗ | ✔ | provider/api.py:17 |
| 17 | GET | `/providers` | `provider:read` | ✔ | ✔ | :26 |
| 18 | GET | `/providers/{provider_id}` | `provider:read` | ✔ | ✔ | :35 |
| 19 | PUT | `/providers/{provider_id}` | `provider:update` | ✗ | ✔ | :44 |
| 20 | DELETE | `/providers/{provider_id}` | `provider:delete` | ✗ | ✗ | :54 |
| 21 | POST | `/providers/{provider_id}/test` | `provider:test` | ✗ | ✔ | :63 |
| 22 | POST | `/prompts` | `prompt:create` | ✗ | ✔ | prompt/api.py:19 |
| 23 | GET | `/prompts` | `prompt:read` | ✔ | ✔ | :28 |
| 24 | GET | `/prompts/{prompt_id}` | `prompt:read` | ✔ | ✔ | :37 |
| 25 | PUT | `/prompts/{prompt_id}` | `prompt:update` | ✗ | ✔ | :46 |
| 26 | DELETE | `/prompts/{prompt_id}` | `prompt:delete` | ✗ | ✗ | :56 |
| 27 | POST | `/prompts/{prompt_id}/publish` | `prompt:publish` | ✗ | ✔ | :65 |
| 28 | GET | `/prompts/{prompt_id}/versions` | `prompt:read` | ✔ | ✔ | :75 |
| 29 | POST | `/prompts/{prompt_id}/rollback` | `prompt:rollback` | ✗ | ✔ | :84 |
| 30 | POST | `/knowledge-bases` | `knowledge:create` | ✗ | ✔ | knowledge/api.py:25 |
| 31 | GET | `/knowledge-bases` | `knowledge:read` | ✔ | ✔ | :34 |
| 32 | GET | `/knowledge-bases/{kb_id}` | `knowledge:read` | ✔ | ✔ | :43 |
| 33 | PUT | `/knowledge-bases/{kb_id}` | `knowledge:update` | ✗ | ✔ | :52 |
| 34 | PUT | `/knowledge-bases/{kb_id}/config` | `knowledge:config` | ✗ | ✔ | :61 |
| 35 | DELETE | `/knowledge-bases/{kb_id}` | `knowledge:delete` | ✗ | ✗ | :70 |
| 36 | POST | `/knowledge-bases/{kb_id}/documents` | `knowledge:document:upload` | ✗ | ✔ | :81 |
| 37 | GET | `/knowledge-bases/{kb_id}/documents` | `knowledge:document:read` | ✔ | ✔ | :102 |
| 38 | DELETE | `/knowledge-bases/{kb_id}/documents/{doc_id}` | `knowledge:document:delete` | ✗ | ✗ | :112 |
| 39 | POST | `/knowledge-bases/{kb_id}/documents/{doc_id}/retry` | `knowledge:document:retry` | ✗ | ✔ | :121 |
| 40 | GET | `/knowledge-bases/{kb_id}/documents/{doc_id}/segments` | `knowledge:segment:read` | ✔ | ✔ | :131 |
| 41 | GET | `/knowledge-bases/{kb_id}/segments` | `knowledge:segment:read` | ✔ | ✔ | :143 |
| 42 | PUT | `/knowledge-bases/{kb_id}/segments/{seg_id}` | `knowledge:segment:update` | ✗ | ✔ | :153 |
| 43 | DELETE | `/knowledge-bases/{kb_id}/segments/{seg_id}` | `knowledge:segment:delete` | ✗ | ✗ | :162 |
| 44 | POST | `/knowledge-bases/{kb_id}/retrieval-test` | `knowledge:retrieval-test` | ✗ | ✔ | :171 |
| 45 | POST | `/tools` | `tool:create` | ✗ | ✔ | tool/api.py:19 |
| 46 | GET | `/tools` | `tool:read` | ✔ | ✔ | :28 |
| 47 | GET | `/tools/{tool_id}` | `tool:read` | ✔ | ✔ | :37 |
| 48 | PUT | `/tools/{tool_id}` | `tool:update` | ✗ | ✔ | :46 |
| 49 | DELETE | `/tools/{tool_id}` | `tool:delete` | ✗ | ✗ | :55 |
| 50 | POST | `/tools/{tool_id}/enable` | `tool:enable` | ✗ | ✔ | :64 |
| 51 | POST | `/tools/{tool_id}/disable` | `tool:enable` | ✗ | ✔ | :73 |
| 52 | POST | `/tools/{tool_id}/test` | `tool:test` | ✗ | ✔ | :82 |
| 53 | POST | `/users` | `system:user:create` | ✗ | ✗ | user/api.py:20 |
| 54 | GET | `/users/search` | `system:user:list` | ✔ | ✔ | :30 |
| 55 | GET | `/users/me` | 仅需登录（不变） | ✔ | ✔ | :46 |
| 56 | GET | `/users/{user_id}` | `system:user:list` | ✔ | ✔ | :53 |
| 57 | GET | `/users` | `system:user:list` | ✔ | ✔ | :62 |
| 58 | PUT | `/users/{user_id}/roles` | `system:user:assign-role` | ✗ | ✗ | :72 |
| 59 | GET | `/users/{user_id}/roles` | `system:user:list` | ✔ | ✔ | :83 |
| 60 | DELETE | `/users/{user_id}` | `system:user:delete` | ✗ | ✗ | :94 |
| 61 | GET | `/roles/search` | `system:role:list` | ✔ | ✔ | role/api.py:22 |
| 62 | POST | `/roles` | `system:role:create` | ✗ | ✗ | :38 |
| 63 | GET | `/roles/{role_id}` | `system:role:list` | ✔ | ✔ | :44 |
| 64 | GET | `/roles/` | `system:role:list` | ✔ | ✔ | :54 |
| 65 | PUT | `/roles/{role_id}` | `system:role:update` | ✗ | ✗ | :60 |
| 66 | DELETE | `/roles/{role_id}` | `system:role:delete` | ✗ | ✗ | :66 |
| 67 | PUT | `/roles/{role_id}/permissions` | `system:role:assign-permission` | ✗ | ✗ | :72 |
| 68 | GET | `/permissions/search` | `system:permission:list` | ✔ | ✔ | permission/api.py:17 |
| 69 | GET | `/permissions/{permission_id}` | `system:permission:list` | ✔ | ✔ | :35 |
| 70 | GET | `/permissions/` | `system:permission:list` | ✔ | ✔ | :45 |
| 71 | POST | `/permissions` | `system:permission:create` | ✗ | ✗ | :56 |
| 72 | PUT | `/permissions/{permission_id}` | `system:permission:update` | ✗ | ✗ | :63 |
| 73 | DELETE | `/permissions/{permission_id}` | `system:permission:delete` | ✗ | ✗ | :73 |

（第 55 行 `GET /users/me` 计入 77 路由清单但不计入"挂权限的 72 个"；表里 73 行 − 1 = 72。）

**公开 / 仅需登录白名单（5 个）**

| 路径 | 要求 |
|------|------|
| `POST /api/v1/auth/login` | 公开 |
| `GET /api/v1/captcha` | 公开 |
| `POST /api/v1/captcha` | 公开（校验验证码，登录流程用） |
| `GET /api/v1/auth/permissions` | 仅需登录 |
| `GET /api/v1/users/me` | 仅需登录 |

`GET /health` 在 `/api/v1` 之外，不在守护测试范围。

## 文件结构

| 文件 | 类型 | 职责 |
|------|------|------|
| `test/conftest.py` | 修改 | 追加 `perm_matrix` fixture（矩阵断言器）与 `ROUTE_PERMISSIONS` 常量（供矩阵与守护测试共用） |
| `test/test_api_permissions_agent.py` | 新建 | Agent 10 路由矩阵（Task 1） |
| `test/test_api_permissions_model_provider.py` | 新建 | 模型 5 + 供应商 6（Task 2） |
| `test/test_api_permissions_prompt.py` | 新建 | Prompt 8（Task 3） |
| `test/test_api_permissions_knowledge.py` | 新建 | 知识库 15（Task 4） |
| `test/test_api_permissions_tool.py` | 新建 | 工具 8（Task 5） |
| `test/test_api_permissions_system.py` | 新建 | 用户 7 + 角色 7 + 权限 6 + 防自删（Task 6） |
| `test/test_route_coverage.py` | 新建 | 77 路由清单相等 + 权限确实挂在路由上（Task 7） |
| `src/modules/{agent,model,provider,prompt,knowledge,tool,user,role,permission}/api.py` | 修改 | 挂 `require_permission` |
| `src/modules/user/service.py` | 修改 | `delete_user(user_id, current_user_id)` |

---

### Task 1: 矩阵断言器 + Agent 模块挂接

**Files:**
- Modify: `test/conftest.py`
- Modify: `src/modules/agent/api.py`
- Test: `test/test_api_permissions_agent.py`

**Interfaces:**
- Consumes: permission-core 的 `client` / `seed_rbac` / `auth_headers` fixtures；`src/core/deps.require_permission`
- Produces:
  - conftest 常量 `ROUTE_PERMISSIONS: dict[tuple[str, str], str | None]`——键 `(method, full_path)`，值为权限编码或 `None`（仅需登录）；内容 = 本计划书总表 73 行 + `("GET", "/api/v1/auth/permissions"): None`，共 **74 键**（72 个有编码 + 2 个仅需登录）。另 `PUBLIC_ROUTES: set[tuple[str, str]]` = 白名单里 3 个公开路由。三者并集 = 77，即 V2 完成后 `/api/v1` 下全部路由。
  - fixture `perm_matrix`：`async def run(method: str, path: str, *, code: str, viewer_ok: bool, operator_ok: bool) -> None`
    断言语义（唯一权威，所有模块测试复用）：
    1. 无 token：`resp.status_code == 200` 且 `resp.json()["code"] == 401`
    2. viewer：`viewer_ok` → `code not in (401, 403)`；否则 `code == 403` 且 `message == "无权限执行该操作"`
    3. operator：`operator_ok` → `code not in (401, 403)`；否则 `code == 403`
    4. admin（超管）：`code not in (401, 403)`
    5. 若该路由 `code == "system:permission:list"` 或为列表型 GET（路径无 `{}` 段）：额外断言 viewer/operator/admin 的 `code == 200`（列表接口无数据也返回 200，这是 PRD §8.1(2)"operator 调 `agent:read` → 200"的证据）

- [ ] **Step 1: 在 `test/conftest.py` 追加 `ROUTE_PERMISSIONS` / `PUBLIC_ROUTES` / `perm_matrix`**

`ROUTE_PERMISSIONS` 逐字照本计划书总表（73 行）。`perm_matrix` 用 `client` + `auth_headers`，四种身份各发一次请求；请求体统一用 `json={}`（矩阵只验证授权层，业务校验 422 与业务 404 都在允许范围，见 Global Constraints）。

- [ ] **Step 2: 写失败测试 `test/test_api_permissions_agent.py`**

```python
import pytest

AGENT_ROUTES = [
    # (method, path, code, viewer_ok, operator_ok)
    ("POST",   "/api/v1/agents",                  "agent:create",    False, True),
    ("GET",    "/api/v1/agents",                  "agent:read",      True,  True),
    ("GET",    "/api/v1/agents/999999",           "agent:read",      True,  True),
    ("PUT",    "/api/v1/agents/999999",           "agent:update",    False, True),
    ("DELETE", "/api/v1/agents/999999",           "agent:delete",    False, False),
    ("POST",   "/api/v1/agents/999999/start",     "agent:run",       False, True),
    ("POST",   "/api/v1/agents/999999/stop",      "agent:run",       False, True),
    ("POST",   "/api/v1/agents/999999/publish",   "agent:publish",   False, True),
    ("GET",    "/api/v1/agents/999999/versions",  "agent:version",   True,  True),
    ("POST",   "/api/v1/agents/999999/rollback",  "agent:rollback",  False, True),
]

@pytest.mark.asyncio
@pytest.mark.parametrize("method,path,code,viewer_ok,operator_ok", AGENT_ROUTES)
async def test_agent_route_permission_matrix(client, seed_rbac, perm_matrix,
                                             method, path, code, viewer_ok, operator_ok):
    await perm_matrix(method, path, code=code, viewer_ok=viewer_ok, operator_ok=operator_ok)

@pytest.mark.asyncio
async def test_agent_routes_in_conftest_map_match_module_table():
    # 防止 ROUTE_PERMISSIONS 与本测试的表漂移
    from conftest import ROUTE_PERMISSIONS
    for method, path, code, _v, _o in AGENT_ROUTES:
        key = (method, path.replace("/999999", "/{agent_id}"))
        assert ROUTE_PERMISSIONS[key] == code, key

@pytest.mark.asyncio
async def test_operator_agent_list_returns_200(client, seed_rbac, auth_headers):
    headers = await auth_headers(client, seed_rbac, "operator")
    body = (await client.get("/api/v1/agents", headers=headers)).json()
    assert body["code"] == 200 and body["data"]["items"] == []     # 空库也 200
```

- [ ] **Step 3: 跑到失败**

Run: `pytest test/test_api_permissions_agent.py -v`
Expected: FAIL —矩阵的 viewer 越权行得到 200/401 而非 403（Agent 路由尚未挂权限）

- [ ] **Step 4: 在 `src/modules/agent/api.py` 给 10 个装饰器加 `dependencies`**

照规范 A；文件顶部加 `from src.core.deps import require_permission`。10 行的编码逐字照总表 #1–#10。

- [ ] **Step 5: 跑到通过**

Run: `pytest test/test_api_permissions_agent.py -v`
Expected: 12 passed

- [ ] **Step 6: 提交**

```bash
git add src/modules/agent/api.py test/conftest.py test/test_api_permissions_agent.py
git commit   # 消息由用户指定
```

---

### Task 2: 模型 + 供应商挂接

**Files:**
- Modify: `src/modules/model/api.py`、`src/modules/provider/api.py`
- Test: `test/test_api_permissions_model_provider.py`

**Interfaces:**
- Consumes: Task 1 的 `perm_matrix`、`ROUTE_PERMISSIONS`
- Produces: 该测试文件里的 `MODEL_ROUTES`（5 行）、`PROVIDER_ROUTES`（6 行），值照总表 #11–#21

- [ ] **Step 1: 写失败测试 `test/test_api_permissions_model_provider.py`**

结构与 Task 1 相同：两张 `ROUTES` 表（内容 = 总表 #11–#15、#16–#21，路径中的 `{model_id}`/`{provider_id}` 用 `999999`）+ 参数化矩阵用例 + `test_model_and_provider_routes_in_conftest_map_match_module_table`（把哨兵 id 还原成 `{model_id}`/`{provider_id}` 后比对 `ROUTE_PERMISSIONS`）+ `test_operator_models_and_providers_lists_return_200`（两个列表接口都 `code == 200`）。

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_api_permissions_model_provider.py -v`
Expected: FAIL（越权行未 403）

- [ ] **Step 3: 给 `model/api.py` 5 个、`provider/api.py` 6 个装饰器加 `dependencies`**

- [ ] **Step 4: 跑到通过**

Run: `pytest test/test_api_permissions_model_provider.py -v`
Expected: 13 passed（11 矩阵 + 1 映射比对 + 1 列表 200）

- [ ] **Step 5: 提交**

```bash
git add src/modules/model/api.py src/modules/provider/api.py test/test_api_permissions_model_provider.py
git commit   # 消息由用户指定
```

---

### Task 3: Prompt 挂接（含版本读权限合并规则）

**Files:**
- Modify: `src/modules/prompt/api.py`
- Test: `test/test_api_permissions_prompt.py`

**Interfaces:**
- Consumes: Task 1 的 fixtures
- Produces: `PROMPT_ROUTES`（8 行，照总表 #22–#29）

- [ ] **Step 1: 写失败测试 `test/test_api_permissions_prompt.py`**

矩阵用例同 Task 1。追加一条专用用例钉死合并规则（PRD §11.3）：

```python
@pytest.mark.asyncio
async def test_prompt_versions_share_prompt_read_not_a_separate_code(client, seed_rbac, auth_headers):
    headers = await auth_headers(client, seed_rbac, "viewer")
    body = (await client.get("/api/v1/prompts/999999/versions", headers=headers)).json()
    assert body["code"] not in (401, 403)          # viewer 有 prompt:read → 可见版本
    from conftest import ROUTE_PERMISSIONS
    assert ROUTE_PERMISSIONS[("GET", "/api/v1/prompts/{prompt_id}/versions")] == "prompt:read"
    assert "prompt:version" not in ROUTE_PERMISSIONS.values()   # 不新增 prompt:version
```

对照 Agent 的反向事实：`("GET", "/api/v1/agents/{agent_id}/versions") == "agent:version"`（已在 Task 1 钉住），两处规则不同是有意的，改动前先看 overview-plan.md §5。

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_api_permissions_prompt.py -v`
Expected: FAIL（viewer 越权行未 403）

- [ ] **Step 3: 给 `prompt/api.py` 8 个装饰器加 `dependencies`**

- [ ] **Step 4: 跑到通过**

Run: `pytest test/test_api_permissions_prompt.py -v`
Expected: 11 passed

- [ ] **Step 5: 提交**

```bash
git add src/modules/prompt/api.py test/test_api_permissions_prompt.py
git commit   # 消息由用户指定
```

---

### Task 4: 知识库挂接（15 路由，含把现有登录校验升级为权限校验）

**Files:**
- Modify: `src/modules/knowledge/api.py`
- Test: `test/test_api_permissions_knowledge.py`

**Interfaces:**
- Consumes: Task 1 的 fixtures
- Produces: `KNOWLEDGE_ROUTES`（15 行，照总表 #30–#44）

- [ ] **Step 1: 写失败测试 `test/test_api_permissions_knowledge.py`**

矩阵用例同 Task 1（路径哨兵：`{kb_id}`→`999999`、`{doc_id}`→`999999`、`{seg_id}`→`999999`）。追加一条用例钉死"上传文档从仅需登录变为需要编码"：

```python
@pytest.mark.asyncio
async def test_document_upload_now_requires_code(client, seed_rbac, auth_headers):
    headers = await auth_headers(client, seed_rbac, "viewer")
    resp = await client.post("/api/v1/knowledge-bases/999999/documents", headers=headers)
    assert resp.json()["code"] == 403              # 现状：viewer 只要登录就能上传
    from conftest import ROUTE_PERMISSIONS
    assert ROUTE_PERMISSIONS[("POST", "/api/v1/knowledge-bases/{kb_id}/documents")] == "knowledge:document:upload"
```

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_api_permissions_knowledge.py -v`
Expected: FAIL（viewer 可上传、写接口不 403）

- [ ] **Step 3: 挂 14 个 `dependencies` + 改 1 个返回值注入**

- 14 个装饰器按规范 A 加 `dependencies=[Depends(require_permission(...))]`。
- `POST /{kb_id}/documents`（`knowledge/api.py:81`）按规范 B：把 `user: User = Depends(get_current_user)` 替换为 `current_user: User = Depends(require_permission("knowledge:document:upload"))`，并同步把函数体内 `current_user=str(user.id)`（`api.py:96`）改为 `current_user=str(current_user.id)`；随后删除该文件里已无引用的 `get_current_user` import（TS 侧无此约束，但 Python 侧留着未使用 import 会被 lint 与后续维护误读）。

- [ ] **Step 4: 跑到通过**

Run: `pytest test/test_api_permissions_knowledge.py -v`
Expected: 18 passed

- [ ] **Step 5: 提交**

```bash
git add src/modules/knowledge/api.py test/test_api_permissions_knowledge.py
git commit   # 消息由用户指定
```

---

### Task 5: 工具挂接（含 enable/disable 共用一个编码）

**Files:**
- Modify: `src/modules/tool/api.py`
- Test: `test/test_api_permissions_tool.py`

**Interfaces:**
- Consumes: Task 1 的 fixtures
- Produces: `TOOL_ROUTES`（8 行，照总表 #45–#52）

- [ ] **Step 1: 写失败测试 `test/test_api_permissions_tool.py`**

矩阵用例同 Task 1。追加一条合并规则用例：

```python
@pytest.mark.asyncio
async def test_enable_and_disable_share_one_code(client, seed_rbac, auth_headers):
    from conftest import ROUTE_PERMISSIONS
    assert ROUTE_PERMISSIONS[("POST", "/api/v1/tools/{tool_id}/enable")] == "tool:enable"
    assert ROUTE_PERMISSIONS[("POST", "/api/v1/tools/{tool_id}/disable")] == "tool:enable"
    headers = await auth_headers(client, seed_rbac, "viewer")
    for suffix in ("enable", "disable"):
        assert (await client.post(f"/api/v1/tools/999999/{suffix}", headers=headers)).json()["code"] == 403
```

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_api_permissions_tool.py -v`
Expected: FAIL

- [ ] **Step 3: 给 `tool/api.py` 8 个装饰器加 `dependencies`**

- [ ] **Step 4: 跑到通过**

Run: `pytest test/test_api_permissions_tool.py -v`
Expected: 11 passed

- [ ] **Step 5: 提交**

```bash
git add src/modules/tool/api.py test/test_api_permissions_tool.py
git commit   # 消息由用户指定
```

---

### Task 6: 用户 / 角色 / 权限三件套挂接 + 禁止自删账号

**Files:**
- Modify: `src/modules/user/api.py`、`src/modules/user/service.py`
- Test: `test/test_api_permissions_system.py`

**Interfaces:**
- Consumes: Task 1 的 fixtures
- Produces: `SYSTEM_ROUTES`（20 行：用户 7 + 角色 7 + 权限 6，照总表 #53–#54、#56–#60、#61–#67、#68–#73；`GET /users/me` 单独记为 `None`）；`UserService.delete_user(self, user_id: int, current_user_id: int) -> None`

- [ ] **Step 1: 写失败测试 `test/test_api_permissions_system.py`**

矩阵用例同 Task 1（哨兵 `{user_id}`/`{role_id}`/`{permission_id}` → `999999`；`/roles/`、`/permissions/` 带结尾斜杠）。追加三组专用用例：

```python
@pytest.mark.asyncio
async def test_users_me_stays_login_only(client, seed_rbac, auth_headers):
    from conftest import ROUTE_PERMISSIONS
    assert ROUTE_PERMISSIONS[("GET", "/api/v1/users/me")] is None
    headers = await auth_headers(client, seed_rbac, "viewer")     # viewer 看自己没问题
    body = (await client.get("/api/v1/users/me", headers=headers)).json()
    assert body["code"] == 200 and body["data"]["username"] == "viewer"

@pytest.mark.asyncio
async def test_system_write_codes_are_not_granted_to_operator(client, seed_rbac, auth_headers):
    headers = await auth_headers(client, seed_rbac, "operator")
    for method, path in (("POST", "/api/v1/users"), ("PUT", "/api/v1/users/999999/roles"),
                         ("DELETE", "/api/v1/users/999999"), ("POST", "/api/v1/roles"),
                         ("PUT", "/api/v1/roles/999999"), ("DELETE", "/api/v1/roles/999999"),
                         ("PUT", "/api/v1/roles/999999/permissions"), ("POST", "/api/v1/permissions"),
                         ("PUT", "/api/v1/permissions/999999"), ("DELETE", "/api/v1/permissions/999999")):
        body = (await client.request(method, path, json={}, headers=headers)).json()
        assert body["code"] == 403, (method, path)     # PRD §8.2：operator 系统管理只读

@pytest.mark.asyncio
async def test_admin_cannot_delete_own_account(client, seed_rbac, auth_headers, db):
    admin_id = seed_rbac["admin"]["user"].id
    headers = await auth_headers(client, seed_rbac, "admin")
    body = (await client.delete(f"/api/v1/users/{admin_id}", headers=headers)).json()
    assert body["code"] == 400 and "自己" in body["message"]
    from src.modules.user.model import User
    from sqlalchemy import select
    assert await db.scalar(select(User).where(User.id == admin_id)) is not None    # 未被删除

@pytest.mark.asyncio
async def test_admin_can_delete_another_user(client, seed_rbac, auth_headers, db):
    victim_id = seed_rbac["viewer"]["user"].id
    headers = await auth_headers(client, seed_rbac, "admin")
    body = (await client.delete(f"/api/v1/users/{victim_id}", headers=headers)).json()
    assert body["code"] == 200
```

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_api_permissions_system.py -v`
Expected: FAIL（operator 能删角色；admin 能自删）

- [ ] **Step 3: 挂 20 个装饰器**

- `user/api.py` 7 个（`GET /me` 保持 `Depends(get_current_user)` 不动）；`role/api.py` 7 个；`permission/api.py` 6 个。
- **注意**：`user/api.py:47` 的端点函数名叫 `get_current_user`，遮蔽了模块级 import。该文件内除 `GET /me`（在遮蔽点之前）外一律用 `require_permission(...)` 的返回值取当前用户；若要在 `/{user_id}` 之后再用登录依赖，把 import 改成 `from src.core.deps import get_current_user as current_user_dep` 或直接把 `GET /me` 的端点改名为 `read_my_profile`（改名更干净，且 `app/` 内没有任何代码引用该函数名）。

- [ ] **Step 4: 在 `src/modules/user/service.py` 实现防自删**

`delete_user` 增加参数 `current_user_id: int`；函数体第一句：`if user_id == current_user_id: raise BizException(code=400, message="不能删除自己的账号")`。`api.py` 的 `DELETE /{user_id}` 改为 `current_user: User = Depends(require_permission("system:user:delete"))` 并传 `current_user.id`。

- [ ] **Step 5: 跑到通过**

Run: `pytest test/test_api_permissions_system.py -v`
Expected: 27 passed（20 矩阵 + 7 专用；注意 `db` fixture 已在 conftest 提供）

- [ ] **Step 6: 检查前端调用未被破坏**

`app/src/services/api/system.ts` 对 `/users`、`/roles/`、`/permissions/` 的调用形态不变（本 Task 没改路径与响应结构）。Run: `cd app && npm run build` → Expected: 构建成功（若 Task 4 改过 knowledge 上传的参数名，这里也会一并暴露）。

- [ ] **Step 7: 提交**

```bash
git add src/modules/user/api.py src/modules/user/service.py src/modules/role/api.py src/modules/permission/api.py test/test_api_permissions_system.py
git commit   # 消息由用户指定
```

---

### Task 7: 路由全覆盖守护测试（防漏挂 / 防清单过期）

**Files:**
- Test: `test/test_route_coverage.py`

**Interfaces:**
- Consumes: `app`（`from src.main import app`，注意 import 会触发 `create_app()`）、Task 1 的 `ROUTE_PERMISSIONS` / `PUBLIC_ROUTES`
- Produces: 无（纯守护）

- [ ] **Step 1: 写测试 `test/test_route_coverage.py`**

```python
from fastapi import APIRoute
from fastapi.routing import APIRouter
from src.main import app
from conftest import PUBLIC_ROUTES, ROUTE_PERMISSIONS

EXPECTED_API_V1 = {(m, p) for (m, p) in ROUTE_PERMISSIONS} | PUBLIC_ROUTES

def _declared_permission(route: APIRoute) -> str | None:
    # 递归查 dependencies 树上挂的 checker 的 _required_permission
    def walk(deps):
        for d in deps:
            call = getattr(d, "call", None)
            code = getattr(call, "_required_permission", None)
            if code:
                return code
            found = walk(getattr(d, "dependencies", []) or [])
            if found:
                return found
        return None
    code = walk(route.dependencies)
    if code is None:                    # 规范 B：编码挂在函数参数上，不在 route.dependencies
        import inspect
        for p in inspect.signature(route.endpoint).parameters.values():
            default = p.default
            code = getattr(getattr(default, "call", None), "_required_permission", None)
            if code:
                break
    return code

def test_api_v1_route_set_matches_the_map_exactly():
    actual = {(sorted(r.methods)[0], r.path) for r in app.routes if isinstance(r, APIRoute)}
    actual = {k for k in actual if k[1].startswith("/api/v1")}
    assert actual == EXPECTED_API_V1          # 漏挂或多挂或改了路径都会在这里失败

def test_every_declared_route_carries_its_permission_checker():
    for route in app.routes:
        if not isinstance(route, APIRoute) or not route.path.startswith("/api/v1"):
            continue
        key = (sorted(route.methods)[0], route.path)
        expected = ROUTE_PERMISSIONS.get(key)
        if expected is None:
            continue                          # 白名单 / 仅需登录
        assert _declared_permission(route) == expected, key

def test_no_business_route_is_left_login_only():
    login_only = {
        (sorted(r.methods)[0], r.path) for r in app.routes
        if isinstance(r, APIRoute) and r.path.startswith("/api/v1")
        and (sorted(r.methods)[0], r.path) not in ROUTE_PERMISSIONS
    }
    assert login_only == PUBLIC_ROUTES | {("GET", "/api/v1/users/me"), ("GET", "/api/v1/auth/permissions")}
```

- [ ] **Step 2: 跑到通过**

Run: `pytest test/test_route_coverage.py -v`
Expected: 3 passed（若失败，失败信息里的 key 就是漏挂的路由；按总表补挂后重跑）

- [ ] **Step 3: 反向自检（确认守护测试真的会失败）**

临时把 `src/modules/agent/api.py` 里 `DELETE /{agent_id}` 的 `dependencies` 注释掉，Run: `pytest test/test_route_coverage.py -v`
Expected: FAIL 且失败 key 为 `('DELETE', '/api/v1/agents/{agent_id}')`
**然后撤销这次临时改动**（不提交），再 Run 一次确认 3 passed。

- [ ] **Step 4: 提交**

```bash
git add test/test_route_coverage.py
git commit   # 消息由用户指定
```

---

### Task 8: 全量回归与三账号手工验证

**Files:**
- 无新增（验收任务）

**Interfaces:**
- Consumes: 前 7 个 Task 的全部产出

- [ ] **Step 1: 后端全绿**

Run: `pytest -v`
Expected: 0 failed；`test/test_file_uploader.py` 可为 skipped

- [ ] **Step 2: 后端进程与种子**

```bash
python init_data.py --force-auth
uvicorn src.main:app --port 8080
```
Expected: 启动日志无异常；`GET http://localhost:8080/health` → `{"status":"ok"}`

- [ ] **Step 3: 三账号 curl 验证（对照 PRD §8.2）**

对 admin / operator / viewer 依次：
1. `GET /api/v1/captcha` 取 `key`，用返回的图片里的码登录（或查 fakeredis：本地开发时验证码值在服务内存里，取图辨认）→ 得 `access_token`
2. `GET /api/v1/auth/permissions` → `permissions` 条数 = 56 / 37 / 13
3. `GET /api/v1/agents` → 200（三账号）
4. `POST /api/v1/agents`（空 body）→ admin 422（业务校验，说明授权已过）、operator 422、**viewer 403**
5. `DELETE /api/v1/agents/1` → admin 通过、operator **403**、viewer **403**
6. `PUT /api/v1/roles/2/permissions` → admin 通过、operator **403**、viewer **403**
7. 无 token 调 `GET /api/v1/agents` → `{"code":401,...}`（HTTP 200）

Expected: 与 §8.2 第 1–4 条一致。把实际输出贴在执行记录里。

- [ ] **Step 4: 前端未被破坏**

Run: `cd app && npm run build && npm run lint`
Expected: 构建与 lint 均通过（此时前端尚未接权限，行为与 V1 一致；系统管理三页仍可读，admin 账号可完整操作）

- [ ] **Step 5: 提交（若 Step 1–4 产生了修复性改动）**

```bash
git add -A   # 逐一确认没有 .db / .testbak / logs 等不应入库的文件
git commit   # 消息由用户指定
```

## 完成标准（本模块自查）

- [ ] 72 个业务路由全部挂上编码，5 个白名单保持登录/公开；`test_route_coverage.py` 三条用例通过，且反向自检证明它会失败
- [ ] 三账号矩阵：viewer 13 条可通、37+ 类写操作 403；operator 37 条可通、任何 `:delete` 与系统写权限 403；admin 恒不 403
- [ ] 未登录直连任一业务路由 → `{"code":401}`（HTTP 200）
- [ ] admin 无法删除自己（`code=400`），能删除他人
- [ ] `pytest -v` 0 failed；`cd app && npm run build && npm run lint` 通过
- [ ] 未改任何 service/repository（除 `UserService.delete_user` 签名），未新增 alembic 版本，未新增依赖
