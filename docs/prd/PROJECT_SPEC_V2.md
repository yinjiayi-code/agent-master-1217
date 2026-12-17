# 融创Agent平台 — 项目说明书 V2（PRD）

> 版本：V2.0-draft
> 日期：2026-12-17
> 上一版本：`docs/PROJECT_SPEC.md`（V1）
> 本文档为 V2 迭代的需求基线。V1 中已完成的内容不再重复，仅记录增量与变更。

---

## 一、背景与动机

V1 阶段平台已完成：

- 后端 RBAC **数据模型与基础 CRUD**（`users` / `roles` / `permissions` / `user_roles` / `role_permissions`）
- 登录认证（验证码 + JWT）、用户/角色/权限管理页面
- 业务模块（Agent / 模型 / Prompt / 知识库 / 工具 / 供应商）的接口与前端页面

但存在一个关键缺口：**平台只有"认证"，没有"授权"**。

- `get_current_user`（`src/core/deps.py`）只回答"你是谁"，不回答"你能不能做这件事"。
- 全部 75 个业务路由中，仅知识库模块的 1 个接口挂了登录校验，其余接口任何拿到 token 的人都可以任意操作；没有 token 的人也大量可直接调用。
- `init_data.py` 预置的权限编码是 `agent:*` 这类粗粒度通配码，与实际接口无法一一对应，处于"有编码、无消费"状态。

V2 的目标就是把 RBAC 从"有数据模型"补全为"真正生效的访问控制"，为平台从演示阶段走向真实多用户使用立好闸门。

---

## 二、V2 范围

### 2.1 目标（本期交付）

| # | 目标 | 说明 |
|---|------|------|
| G1 | 后端接口级授权 | 全部 75 个业务路由（登录/验证码除外）声明所需权限编码，未授权请求被拒绝 |
| G2 | 统一权限校验机制 | 新增 `require_permission(code)` 依赖工厂，与现有 `Depends` 风格一致 |
| G3 | 权限编码体系重定义 | 废弃 `agent:*` 通配码，统一为 `模块:操作` 细粒度编码（详见 §5.2） |
| G4 | 当前用户权限查询接口 | `GET /api/v1/auth/permissions`，返回当前用户的权限编码列表 |
| G5 | 前端菜单级权限过滤 | 侧边栏/系统子菜单按当前用户权限动态显示 |
| G6 | 前端按钮级权限控制 | 无权限的新建/删除等操作按钮隐藏 |
| G7 | 预置角色与权限数据重构 | `init_data.py` 按新权限清单重建角色-权限映射（admin / operator / viewer） |
| G8 | 权限单元测试 | `test/` 下新增权限校验测试用例 |

### 2.2 非目标（本期不做，留待 V3）

| # | 非目标 | 说明 |
|---|--------|------|
| N1 | 智能助手模块 | 对话式 Agent 使用能力，V3 实现（见 §9） |
| N2 | 数据级权限隔离 | "只能操作自己创建的 Agent"这类按资源归属的过滤 |
| N3 | 临时授权 / 审批流 | 权限申请、限时授权等 |
| N4 | 权限变更实时推送 | 管理员改权限后强制在线用户重新拉取 |
| N5 | 前端路由级硬拦截 | 前端仅做菜单/按钮过滤，不做路由守卫级别的 403 页面（直接 URL 访问仍由后端拒绝兜底） |

### 2.3 反目标（做对了也不算成功的情形）

- 授权只做在前端、后端不校验 —— 接口仍可被直接调用，视为失败。
- 权限编码散落各处、无统一清单 —— 无法审计，视为失败。
- 加了权限校验但把现有测试和已联通的用户/角色/权限管理页面弄坏 —— 视为失败。

---

## 三、术语定义

| 术语 | 定义 |
|------|------|
| 认证（Authentication） | 确认"你是谁"。本期沿用 V1 的验证码 + 密码 + JWT 登录，不改动 |
| 授权（Authorization） | 确认"你能不能做这件事"。本期新增，发生在 API 层 |
| 权限编码 | 一个字符串，格式 `模块:操作`（如 `agent:create`），代表一种操作许可 |
| 角色 | 权限编码的集合。用户通过角色获得权限 |
| 超级管理员 | `users.is_superuser = True` 的用户，绕过一切权限检查 |
| 权限校验依赖 | `require_permission(code)`，FastAPI 依赖工厂，校验失败抛 `BizException(403)` |

---

## 四、用例

### 用例 A：认证（登录）

沿用 V1 流程，本期不改动其行为：

1. `GET /api/v1/captcha` 获取验证码
2. `POST /api/v1/auth/login` 提交 `{username, password, captcha_key, captcha_code}`
3. 成功返回 JWT（30 分钟有效期）
4. 前端存储 token，后续请求携带 `Authorization: Bearer <token>`

**本期唯一变化**：登录成功后，前端追加调用 `GET /api/v1/auth/permissions` 拉取权限列表并缓存（见 §6.1）。

### 用例 B：授权（每次 API 调用）

```
请求 → Bearer token 校验（认证）→ is_superuser？──是──→ 放行
                                    │否
                                    ▼
                       用户所有角色的权限编码集合
                       是否包含该接口要求的编码？
                          │是 → 放行        │否 → 拒绝
```

**拒绝时的表现**：

- HTTP 状态 200，响应体 `{"code": 403, "message": "无权限执行该操作", "data": null}`（沿用项目 BizException 约定）
- 前端 `apiClient` 识别 `code=403`，弹出错误提示（不跳转登录页；401 才跳登录）

**示例场景**：

| 场景 | 结果 |
|------|------|
| operator 用户打开 Agent 列表 | `agent:read` ✔ 正常显示 |
| operator 用户点击"删除 Agent" | 无 `agent:delete` → 按钮不显示；若直接调接口 → `code=403` |
| viewer 用户尝试创建知识库 | 无 `knowledge:create` → 创建按钮不显示；直接调接口 → `code=403` |
| admin（is_superuser）做任何操作 | 直接放行 |
| 未登录（无 token / token 过期）调业务接口 | `code=401` → 前端清 token 跳登录页 |

---

## 五、后端详细设计

### 5.1 权限校验机制

**新增依赖工厂**（位置：`src/core/deps.py`）：

```python
def require_permission(code: str):
    """生成一个依赖：要求当前用户拥有指定权限编码"""
    async def checker(user: User = Depends(get_current_user)) -> User:
        if user.is_superuser:
            return user
        user_perms = {p.code for role in user.roles for p in role.permissions}
        if code not in user_perms:
            raise BizException(code=403, message="无权限执行该操作")
        return user
    return checker
```

**配套改造**：

- `get_current_user` 需确保加载 `user.roles → role.permissions`（当前实现 `db.get(User, id)`，`lazy="selectin"` 已覆盖 roles 与 permissions 两级，实现时验证；不足则显式 `selectinload`）。
- 路由用法：

```python
@router.post("/agents", ...)
async def create_agent(
    payload: AgentCreate,
    user: User = Depends(require_permission("agent:create")),
): ...
```

**错误码约定**：

| 情形 | 响应 |
|------|------|
| 未登录 / token 无效 / 过期 | `BizException(code=401)` → `{"code":401,...}`（现状保留） |
| 已登录但无权限 | `BizException(code=403)` → `{"code":403, "message":"无权限执行该操作", "data":null}` |
| 权限编码在数据库中不存在 | 视为该接口无人可用（除超管），启动期由测试兜底 |

### 5.2 权限编码全清单

编码格式：`模块:操作`。操作动词统一为：`read`（查/列表/详情）、`create`、`update`、`delete`，模块特有动作单独命名。

**共 56 个权限编码**：

| 模块 | 权限编码 | 名称 |
|------|----------|------|
| Agent | `agent:read` `agent:create` `agent:update` `agent:delete` | 查看 / 创建 / 编辑 / 删除 Agent |
| | `agent:run` | 启动/停止 Agent |
| | `agent:publish` | 发布版本 |
| | `agent:version` | 查看版本历史 |
| | `agent:rollback` | 回滚版本 |
| 模型 | `model:read` `model:create` `model:update` `model:delete` | 模型 CRUD |
| 供应商 | `provider:read` `provider:create` `provider:update` `provider:delete` | 供应商 CRUD |
| | `provider:test` | 测试连接 |
| Prompt | `prompt:read` `prompt:create` `prompt:update` `prompt:delete` | Prompt CRUD |
| | `prompt:publish` | 发布新版本 |
| | `prompt:rollback` | 回滚版本 |
| 知识库 | `knowledge:read` `knowledge:create` `knowledge:update` `knowledge:delete` | 知识库 CRUD |
| | `knowledge:config` | 编辑分段/检索配置 |
| | `knowledge:document:upload` `knowledge:document:read` `knowledge:document:delete` `knowledge:document:retry` | 文档管理 |
| | `knowledge:segment:read` `knowledge:segment:update` `knowledge:segment:delete` | 分段管理 |
| | `knowledge:retrieval-test` | 检索测试 |
| 工具 | `tool:read` `tool:create` `tool:update` `tool:delete` | 工具 CRUD |
| | `tool:enable` | 启用/禁用工具 |
| | `tool:test` | 测试工具 |
| 系统-用户 | `system:user:list` `system:user:create` `system:user:update` `system:user:delete` | 用户管理 |
| | `system:user:assign-role` | 给用户分配角色 |
| 系统-角色 | `system:role:list` `system:role:create` `system:role:update` `system:role:delete` | 角色管理 |
| | `system:role:assign-permission` | 给角色分配权限 |
| 系统-权限 | `system:permission:list` `system:permission:create` `system:permission:update` `system:permission:delete` | 权限管理 |

**无需权限编码的接口**（仅需登录或完全公开）：

| 接口 | 要求 |
|------|------|
| `GET /api/v1/captcha`、`POST /api/v1/captcha` | 公开 |
| `POST /api/v1/auth/login` | 公开 |
| `GET /api/v1/auth/permissions`（新增） | 仅需登录 |
| `GET /api/v1/users/me` | 仅需登录（本人信息，任何角色可查自己） |

### 5.3 接口-权限映射总表（75 路由）

**Agent（10）**

| 方法 | 路径 | 权限编码 |
|------|------|----------|
| POST | `/agents` | `agent:create` |
| GET | `/agents` | `agent:read` |
| GET | `/agents/{agent_id}` | `agent:read` |
| PUT | `/agents/{agent_id}` | `agent:update` |
| DELETE | `/agents/{agent_id}` | `agent:delete` |
| POST | `/agents/{agent_id}/start` | `agent:run` |
| POST | `/agents/{agent_id}/stop` | `agent:run` |
| POST | `/agents/{agent_id}/publish` | `agent:publish` |
| GET | `/agents/{agent_id}/versions` | `agent:version` |
| POST | `/agents/{agent_id}/rollback` | `agent:rollback` |

**模型（5）**

| 方法 | 路径 | 权限编码 |
|------|------|----------|
| POST | `/models` | `model:create` |
| GET | `/models` | `model:read` |
| GET | `/models/{model_id}` | `model:read` |
| PUT | `/models/{model_id}` | `model:update` |
| DELETE | `/models/{model_id}` | `model:delete` |

**供应商（6）**

| 方法 | 路径 | 权限编码 |
|------|------|----------|
| POST | `/providers` | `provider:create` |
| GET | `/providers` | `provider:read` |
| GET | `/providers/{provider_id}` | `provider:read` |
| PUT | `/providers/{provider_id}` | `provider:update` |
| DELETE | `/providers/{provider_id}` | `provider:delete` |
| POST | `/providers/{provider_id}/test` | `provider:test` |

**Prompt（8）**

| 方法 | 路径 | 权限编码 |
|------|------|----------|
| POST | `/prompts` | `prompt:create` |
| GET | `/prompts` | `prompt:read` |
| GET | `/prompts/{prompt_id}` | `prompt:read` |
| PUT | `/prompts/{prompt_id}` | `prompt:update` |
| DELETE | `/prompts/{prompt_id}` | `prompt:delete` |
| POST | `/prompts/{prompt_id}/publish` | `prompt:publish` |
| GET | `/prompts/{prompt_id}/versions` | `prompt:read` |
| POST | `/prompts/{prompt_id}/rollback` | `prompt:rollback` |

**知识库（15）**

| 方法 | 路径 | 权限编码 |
|------|------|----------|
| POST | `/knowledge-bases` | `knowledge:create` |
| GET | `/knowledge-bases` | `knowledge:read` |
| GET | `/knowledge-bases/{kb_id}` | `knowledge:read` |
| PUT | `/knowledge-bases/{kb_id}` | `knowledge:update` |
| PUT | `/knowledge-bases/{kb_id}/config` | `knowledge:config` |
| DELETE | `/knowledge-bases/{kb_id}` | `knowledge:delete` |
| POST | `/knowledge-bases/{kb_id}/documents` | `knowledge:document:upload` |
| GET | `/knowledge-bases/{kb_id}/documents` | `knowledge:document:read` |
| DELETE | `/knowledge-bases/{kb_id}/documents/{doc_id}` | `knowledge:document:delete` |
| POST | `/knowledge-bases/{kb_id}/documents/{doc_id}/retry` | `knowledge:document:retry` |
| GET | `/knowledge-bases/{kb_id}/documents/{doc_id}/segments` | `knowledge:segment:read` |
| GET | `/knowledge-bases/{kb_id}/segments` | `knowledge:segment:read` |
| PUT | `/knowledge-bases/{kb_id}/segments/{seg_id}` | `knowledge:segment:update` |
| DELETE | `/knowledge-bases/{kb_id}/segments/{seg_id}` | `knowledge:segment:delete` |
| POST | `/knowledge-bases/{kb_id}/retrieval-test` | `knowledge:retrieval-test` |

**工具（8）**

| 方法 | 路径 | 权限编码 |
|------|------|----------|
| POST | `/tools` | `tool:create` |
| GET | `/tools` | `tool:read` |
| GET | `/tools/{tool_id}` | `tool:read` |
| PUT | `/tools/{tool_id}` | `tool:update` |
| DELETE | `/tools/{tool_id}` | `tool:delete` |
| POST | `/tools/{tool_id}/enable` | `tool:enable` |
| POST | `/tools/{tool_id}/disable` | `tool:enable` |
| POST | `/tools/{tool_id}/test` | `tool:test` |

**用户（8）**

| 方法 | 路径 | 权限编码 |
|------|------|----------|
| POST | `/users` | `system:user:create` |
| GET | `/users` | `system:user:list` |
| GET | `/users/search` | `system:user:list` |
| GET | `/users/me` | 仅需登录 |
| GET | `/users/{user_id}` | `system:user:list` |
| PUT | `/users/{user_id}/roles` | `system:user:assign-role` |
| GET | `/users/{user_id}/roles` | `system:user:list` |
| DELETE | `/users/{user_id}` | `system:user:delete` |

**角色（6）**

| 方法 | 路径 | 权限编码 |
|------|------|----------|
| GET | `/roles/` | `system:role:list` |
| GET | `/roles/search` | `system:role:list` |
| GET | `/roles/{role_id}` | `system:role:list` |
| POST | `/roles` | `system:role:create` |
| PUT | `/roles/{role_id}` | `system:role:update` |
| DELETE | `/roles/{role_id}` | `system:role:delete` |
| PUT | `/roles/{role_id}/permissions` | `system:role:assign-permission` |

**权限（6）**

| 方法 | 路径 | 权限编码 |
|------|------|----------|
| GET | `/permissions/` | `system:permission:list` |
| GET | `/permissions/search` | `system:permission:list` |
| GET | `/permissions/{permission_id}` | `system:permission:list` |
| POST | `/permissions` | `system:permission:create` |
| PUT | `/permissions/{permission_id}` | `system:permission:update` |
| DELETE | `/permissions/{permission_id}` | `system:permission:delete` |

**认证/验证码（3）**：公开，无需权限（见 §5.2 末表）。

> 注：`user:delete` 对 `admin` 与 `operator` 的授予情况见 §5.4；删除自己的账号本期禁止（后端拒绝 `user_id == current_user.id` 的删除请求，`code=400`）。

### 5.4 预置角色与权限映射（init_data.py 重构）

**旧编码处置**：V1 的 12 条权限编码（含 `agent:*` 等通配码）**全部废弃**。演示库可直接清空 `permissions` 表按新 56 条重建；`init_data.py` 保持幂等。

**预置角色**：

| 角色 | code | 权限范围 |
|------|------|----------|
| 管理员 | `admin` | 全部 56 个权限 |
| 运营人员 | `operator` | 全部业务模块权限（Agent/模型/供应商/Prompt/知识库/工具，含发布、回滚、测试、文档管理），以及 `system:user:list`、`system:role:list`、`system:permission:list`（只读系统管理） |
| 只读访客 | `viewer`（新增） | 各业务模块 `*:read` + `knowledge:segment:read`、`agent:version` + 系统三件套 `list` |

**演示账号**（`init_data.py`）：

| 账号 | 密码 | 角色 | is_superuser |
|------|------|------|--------------|
| admin | 123456 | admin | True |
| operator | 123456 | operator | False |
| viewer | 123456 | viewer | False |

> `admin` 即使用 `is_superuser=True` 绕过校验，也完整授予 admin 角色权限，保证前端菜单逻辑对三类账号一致可测。

### 5.5 新增接口：当前用户权限列表

```
GET /api/v1/auth/permissions
Authorization: Bearer <token>
```

响应：

```json
{
  "code": 200,
  "message": "success",
  "data": {
    "is_superuser": false,
    "roles": [{"code": "operator", "name": "运营人员"}],
    "permissions": ["agent:read", "agent:create", "..."]
  }
}
```

- 超管返回全部权限编码（从 `permissions` 表全量查询），保证前端菜单逻辑统一，无需特判。
- 该接口只需登录，不需要额外权限。

---

## 六、前端详细设计

### 6.1 权限拉取与缓存

- 登录成功后（`authService.login` 内部或紧随其后）调用 `GET /auth/permissions`，将结果存入 `localStorage`（键：`user_permissions`）。
- 新增前端工具模块 `app/src/services/permission.ts`：

```typescript
export const permissionStore = {
  get(): string[]            // 读取缓存的权限编码
  has(code: string): boolean // 是否拥有权限（超管恒为 true）
  set(perms: string[]): void
  clear(): void              // 退出登录时清除
}
```

- 刷新页面不重新拉取（沿用 localStorage 缓存）；退出登录清除；管理员改动权限后，用户重新登录即生效（V2 接受此延迟，见 N4）。

### 6.2 菜单级过滤（DashboardLayout）

侧边栏导航项增加 `permission` 字段，渲染时过滤：

| 菜单 | 所需权限（满足其一即显示） |
|------|---------------------------|
| 工作台 `/` | 任意登录用户 |
| Agent管理 `/agents` | `agent:read` |
| 模型管理 `/models` | `model:read` |
| Prompt管理 `/prompts` | `prompt:read` |
| 知识库 `/knowledge` | `knowledge:read` |
| 工具管理 `/tools` | `tool:read` |
| 对话日志 `/conversations` | 任意登录用户（本期未接权限） |
| 数据统计 `/analytics` | 任意登录用户（本期未接权限） |
| 系统管理 › 用户管理 | `system:user:list` |
| 系统管理 › 角色管理 | `system:role:list` |
| 系统管理 › 权限管理 | `system:permission:list` |
| 系统管理 › 其余项 | 任意登录用户（本期未接权限） |

### 6.3 按钮级控制

- 各列表/详情页的"新建 / 编辑 / 删除 / 发布 / 回滚 / 启停 / 测试"按钮，用 `permissionStore.has('xxx')` 决定渲染与否（隐藏而非禁用，保持现有视觉风格）。
- 涉及页面：Agent（List/Create/Detail/Versions）、Knowledge（List/Create/Detail/Documents/Segments/Test）、Prompt（List/Create/Versions）、Tool（List/Create/Detail）、Model、Provider、System Users/Roles/Permissions。
- Mock 模式（`VITE_USE_MOCK=true`）下 `permissionStore` 返回全部权限，行为与现在一致。

### 6.4 错误处理

- `apiClient.handleResponse` 识别业务码 `403`：抛出 `Error('无权限执行该操作')`，页面沿用现有 toast/提示展示。
- 注意：后端 403 走 HTTP 200 + 业务码（BizException 约定），**不会**触发前端现有的 HTTP-401 跳登录逻辑；两条路径互不干扰。

---

## 七、数据与迁移

| 项 | 变更 |
|----|------|
| `permissions` 表 | 无 schema 变更；数据重灌为 56 条新编码 |
| `roles` 表 | 无 schema 变更；新增 `viewer` 角色 |
| `role_permissions` / `user_roles` | 无 schema 变更；映射按新清单重建 |
| Alembic | 本期无表结构变更，**不需要**新迁移版本 |
| `init_data.py` | 重写 `PERM_DEFS` / `ROLE_DEFS` / 角色-权限映射逻辑；新增 operator、viewer 演示账号 |
| `bootstrap_db.py` | 若检测到旧权限数据（含 `agent:*` 通配码），提示或自动重建（保持幂等） |

---

## 八、测试与验收标准

### 8.1 后端测试（pytest，`test/` 目录）

1. `require_permission` 单元测试：超管放行、有权限放行、无权限抛 `BizException(403)`。
2. 接口级测试（至少覆盖每模块 1 个代表接口）：viewer 调 `agent:create` → `code=403`；operator 调 `agent:read` → 200。
3. `GET /auth/permissions`：三类账号返回内容与 §5.4 映射一致。
4. 回归：现有 `test_jwt.py` 等全部通过；用户/角色/权限管理页面依赖的 CRUD 接口不被权限破坏（admin 全通）。

### 8.2 验收清单（人工验证）

- [ ] admin 登录：全部菜单可见，全部操作可执行
- [ ] operator 登录：系统管理下仅用户/角色/权限三项可见且只读；删除 Agent 按钮不可见；直接调 `DELETE /agents/{id}` 返回 `code=403`
- [ ] viewer 登录：只见各模块列表/详情；新建按钮全部不可见；直接调创建接口返回 `code=403`
- [ ] 未登录直接访问业务接口：返回 `code=401`，前端跳登录页
- [ ] Mock 模式（`VITE_USE_MOCK=true`）前端行为与 V1 一致
- [ ] `pytest` 全绿

---

## 九、V3 预留：智能助手模块（仅立项说明，本期不设计）

**一句话定义**：智能助手是平台的对话式 Agent 使用入口——用户与已发布 Agent 直接对话，运行时完成 Prompt 组装、工具调用、RAG 检索注入与流式应答。

**V3 拟覆盖的内容（届时再细化）**：

- Agent 运行时/对话执行引擎（LLM 调用编排）
- 对话 API（会话、消息、流式 SSE）与对话日志、链路 Trace
- 工具调用编排、知识库检索注入
- 智能助手自身的权限点（预留命名空间 `assistant:*`，如 `assistant:chat`、`assistant:manage`）

**V2 为 V3 预留的锚点**：

1. 权限体系已就绪，`assistant:*` 编码届时直接增量注册，不需要重构。
2. 对话日志前端页面（`/conversations`）已存在，V3 接真实数据。
3. 本期不做对话类接口，因此不占用任何对话权限设计。

---

## 十、实现留给工程师的自由度

以下不由 PRD 指定，实现者自行决定：

- `require_permission` 内部实现细节（缓存权限集合、`selectinload` 写法等），行为符合 §5.1 即可
- 前端 `permissionStore` 的具体存储结构（JSON 数组/Set），接口符合 §6.1 即可
- 测试文件划分方式
- 403 在前端 toast 的具体样式

---

## 十一、我（分析员）代为做的决定

供审查时重点核对：

1. **粒度**：接口级 + 菜单/按钮级（已与需求方确认）；数据级隔离推迟 V3。
2. **403 走 BizException（HTTP 200 + code 403）**：沿用项目现有约定，而非 HTTP 403 状态码。若你希望真正的 HTTP 403，需要同时改前端 `handleResponse`，请在审查时表态。
3. **权限清单合并**：`start/stop` 共用 `agent:run`；`enable/disable` 共用 `tool:enable`；版本列表与详情共用读权限类编码——合并原则是"一起使用、从不单独授权的动作合并"。
4. **超管在 `/auth/permissions` 中返回全量权限**：让前端无需特判。
5. **前端权限缓存在 localStorage、重登才刷新**：V2 接受权限变更延迟。
6. **对话日志/数据统计/系统其余页面本期不接权限**：这些模块后端接口本就未实现（Mock 页面），不阻塞本期。
7. **新增 `viewer` 演示角色**：为了验收三档权限差异（需求方未明确要求，我加的，可删）。
8. **禁止删除自己的账号**（§5.3 注）：防呆设计，我加的。

---

## 十二、变更记录

| 日期 | 变更 |
|------|------|
| 2026-12-17 | 创建 PROJECT_SPEC_V2.md 草案：V2 范围=RBAC 授权补全；智能助手推迟 V3 |
