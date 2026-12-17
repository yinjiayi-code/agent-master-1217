# 权限内核 实现计划书（permission-core）

> **For agentic workers:** REQUIRED SUB-SKILL: 用 superpowers:subagent-driven-development 或 superpowers:executing-plans 逐任务执行本计划。步骤用 `- [ ]` 复选框语法。**必须同时携带** `docs/design/plans/overview-plan.md`（跨模块接口契约 §7 是权威）与 `docs/prd/PROJECT_SPEC_V2.md`。

**Goal：** 建立后端授权内核——权限目录常量、权限集合聚合函数、`require_permission(code)` 依赖工厂、`GET /api/v1/auth/permissions` 权限下发接口，以及支撑后续两个后端计划书的测试基建；同时把仓库现存 3 个红灯测试修成可判定状态。

**Architecture：** 全部落在既有 FastAPI 依赖体系内：`require_permission(code)` 是产生依赖函数的工厂，内部复用 `get_current_user`（登录态，现状不动）与新增的 `get_user_permission_codes`（显式 join 聚合，不读懒加载关系属性）。拒绝路径复用 `BizException(code=403)`，由 `src/core/exceptions.py` 既有 handler 转成 HTTP 200 + `{"code":403,...}`。本期不挂任何业务路由（那是 api-permission-wiring 的活）。

**Tech Stack：** Python 3.13 / FastAPI 0.135.1 / SQLAlchemy 2.0.48 async（aiosqlite 内存库用于测试）/ Pydantic 2.12.5 / pytest 9.0.2 + pytest-asyncio 1.3.0 + httpx 0.28.1（`ASGITransport`，已在 `requirements.txt`，不新增依赖）。

**Spec：** `docs/prd/PROJECT_SPEC_V2.md` §5.1、§5.5、§8.1(1)(3)。

## Global Constraints

见 overview-plan.md §9 全文。本模块额外强调：

- 权限目录 56 条以 overview-plan.md §5 逐字为准，`PERMISSION_CATALOG` 是本仓库该清单的**唯一后端来源**（`init_data.py` 从它 import，不重复字面量）。
- 403 走 `BizException(code=403, message="无权限执行该操作")` → HTTP 200；**不改** `exceptions.py` 里两个 handler 的 `status_code`。
- 异步测试必须写 `@pytest.mark.asyncio`；**不新增** `pytest.ini` / `pyproject.toml` / `setup.cfg`。
- 聚合函数签名固定为 `get_user_permission_codes(db, user_id)`（传 id 而非 User 对象），避免与 ORM 加载状态耦合。
- 每个 Commit 步骤的消息由用户指定，本计划只列 `git add` 目标。

## Review Focus（本模块承担 overview §10 的哪几条）

| overview 编号 | 本模块怎么兜住 |
|---------------|----------------|
| R-2 聚合依赖懒加载 → `MissingGreenlet` | Task 3 断言"用 `select(...)` 投影出的 User（没有加载 roles）也能拿到正确权限集" |
| R-5 `seed_auth` 幂等门槛 | Task 2 的 fixture 显式建"库中已有用户但没有权限行"的场景，Task 5 在其上断言可判定（真正的种子修复在 permission-data） |
| R-7 权限目录三处漂移 | Task 1 断言 56 条、无 `*`、code 唯一、`module` 前缀集合与 §5 一致 |
| R-8 现存 3 个红灯测试 | Task 6 |
| 新增风险：`get_current_user` 的 `except Exception` 会把任何异常（含聚合函数报错）转成 401，掩盖真实 500 | Task 4 断言"聚合函数抛错时不产生 401"（见 Task 4 Step 5） |

## 模块设计

### 用例交互（本模块负责的接口）

| 接口 | 方法/路径 | 依赖 | 成功响应 | 失败响应 |
|------|-----------|------|----------|----------|
| 权限下发 | `GET /api/v1/auth/permissions` | `get_current_user`（仅需登录，无权限要求） | `{code:200, data:{is_superuser, roles:[{code,name}], permissions:[...]}}` | 未登录/过期 → `{code:401,...}` |
| （内部）权限校验 | `require_permission(code)` | `get_current_user` + `get_db` | 放行并返回 `User` | `{code:403, message:"无权限执行该操作", data:null}` |
| （内部）权限聚合 | `get_user_permission_codes(db, user_id)` | `AsyncSession` | `set[str]`（无角色 → 空集合） | 不抛业务异常 |

### 权限集合语义

| 用户状态 | 有效权限集合 |
|----------|-------------|
| `is_superuser=True` | 全 56 条（`/auth/permissions` 返回全目录；`require_permission` 直接绕过聚合） |
| 有角色，角色有权限 | 各角色权限编码并集去重 |
| 有角色，角色无权限 | `set()`（除超管外任何受保护接口都 403） |
| 无角色 | `set()` |
| 编码写在路由上但库里不存在 | 除超管外该接口无人可用（PRD §5.1 末行）——Task 1 的目录断言 + wiring Task 12 的守护测试共同兜住 |

### 文件结构

| 文件 | 类型 | 职责 |
|------|------|------|
| `test/conftest.py` | 新建 | 事件循环、内存 SQLite engine、建表、`db` / `seed_user` / `seed_rbac` / `client` / `auth_headers` fixtures |
| `test/test_permissions_catalog.py` | 新建 | 目录清单断言（Task 1） |
| `test/test_permission_fixtures.py` | 新建 | 测试基建自检（Task 2） |
| `test/test_permission_core.py` | 新建 | 聚合函数 + `require_permission` 单测（Task 3、4） |
| `test/test_auth_permissions_api.py` | 新建 | `GET /auth/permissions` 接口测试（Task 5） |
| `src/core/permissions_catalog.py` | 新建 | `PERMISSION_CATALOG`（56 条）+ `ALL_PERMISSION_CODES` |
| `src/core/deps.py` | 修改 | 追加 `get_user_permission_codes`、`require_permission` |
| `src/core/exceptions.py` | 修改 | 追加 `ERROR_CODE_401` / `ERR_UNAUTHORIZED_MSG` / `ERROR_CODE_403` / `ERR_FORBIDDEN_MSG` 四个常量 |
| `src/modules/auth/schema.py` | 修改 | 追加 `RoleBrief`、`UserPermissionsRead` |
| `src/modules/auth/api.py` | 修改 | 追加 `GET /permissions`（完整路径 `/api/v1/auth/permissions`） |
| `test/test_sample.py` | 修改 | 删除 `test_add_fail`（故意失败用例） |
| `test/test_jwt.py` | 修改 | `test_my_token` 改为现场编码 token；`test_encode_jwt` 断言 `sub == "2"` |
| `test/test_file_uploader.py` | 修改 | 加 `pytest.mark.skipif`（缺 MinIO 时跳过） |

**不动的文件**：`src/modules/user/**`、`src/modules/role/**`、`src/modules/permission/**`、11 个业务 `api.py`（wiring 的事）、`init_data.py`（data 的事）、alembic（无迁移）。

---

### Task 1: 权限目录常量 `PERMISSION_CATALOG`

**Files:**
- Create: `src/core/permissions_catalog.py`
- Test: `test/test_permissions_catalog.py`

**Interfaces:**
- Consumes: 无（纯数据模块）
- Produces: `PERMISSION_CATALOG: tuple[tuple[str, str, str], ...]`（56 条 `(code, name, description)`，逐字照 overview-plan.md §5；`description` 取 §5 的 name 同值即可，无额外文案）；`ALL_PERMISSION_CODES: frozenset[str]`；`PERMISSION_MODULES: frozenset[str]`（由 `code.split(":")[0]` 得到）

- [ ] **Step 1: 写失败测试 `test/test_permissions_catalog.py`**

```python
from src.core.permissions_catalog import ALL_PERMISSION_CODES, PERMISSION_CATALOG, PERMISSION_MODULES

def test_catalog_has_exactly_56_codes():
    assert len(PERMISSION_CATALOG) == 56
    assert len(ALL_PERMISSION_CODES) == 56          # 无重复 code

def test_catalog_contains_no_wildcard_codes():
    assert not any("*" in code for code, _, _ in PERMISSION_CATALOG)

def test_catalog_modules_match_spec():
    assert PERMISSION_MODULES == {"agent", "model", "provider", "prompt",
                                  "knowledge", "tool", "system"}

def test_catalog_contains_the_three_wildcard_replacements():
    # PRD §5.4 废弃 agent:* / model:* / tool:*，必须换成细粒度码
    assert {"agent:read", "agent:create", "agent:update", "agent:delete",
            "agent:run", "agent:publish", "agent:version", "agent:rollback"} <= ALL_PERMISSION_CODES
    assert {"knowledge:document:upload", "knowledge:document:read",
            "knowledge:document:delete", "knowledge:document:retry",
            "knowledge:segment:read", "knowledge:segment:update", "knowledge:segment:delete",
            "knowledge:retrieval-test", "knowledge:config"} <= ALL_PERMISSION_CODES
    assert {"system:user:assign-role", "system:role:assign-permission"} <= ALL_PERMISSION_CODES
```

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_permissions_catalog.py -v`
Expected: FAIL —`ModuleNotFoundError: No module named 'src.core.permissions_catalog'`

- [ ] **Step 3: 新建 `src/core/permissions_catalog.py`**

按 overview-plan.md §5 表格逐字填 56 条三元组，模块级常量：

```python
PERMISSION_CATALOG: tuple[tuple[str, str, str], ...] = (...)
ALL_PERMISSION_CODES: frozenset[str] = frozenset(code for code, _, _ in PERMISSION_CATALOG)
PERMISSION_MODULES: frozenset[str] = frozenset(code.split(":")[0] for code in ALL_PERMISSION_CODES)
```

- [ ] **Step 4: 跑到通过**

Run: `pytest test/test_permissions_catalog.py -v`
Expected: 4 passed

- [ ] **Step 5: 提交**

```bash
git add src/core/permissions_catalog.py test/test_permissions_catalog.py
git commit   # 消息由用户指定（单行中文摘要）
```

---

### Task 2: 测试基建 `test/conftest.py`

**Files:**
- Create: `test/conftest.py`
- Test: `test/test_permission_fixtures.py`

**Interfaces:**
- Consumes: Task 1 的 `PERMISSION_CATALOG`
- Produces（后续两个后端计划书全部依赖，签名不得变）:
  - fixture `db_engine`：一个持有 `.engine`（`create_async_engine("sqlite+aiosqlite:///:memory:", poolclass=StaticPool)`）与 `.sessionmaker`（`async_sessionmaker(..., expire_on_commit=False)`）的小对象；已建好全部表
  - `async def db(db_engine) -> AsyncIterator[AsyncSession]`（function scope，由 `db_engine.sessionmaker` 派生）
  - `async def seed_rbac() -> dict[str, dict]`：灌入 56 权限 + 3 角色（admin/operator/viewer，权限集见 overview-plan.md §6）+ 3 演示用户，返回 `{"admin": {"user": User, "role": Role}, "operator": {...}, "viewer": {...}}`
  - `async def client(request: pytest.FixtureRequest, seed_rbac: dict) -> AsyncClient`：`httpx.AsyncClient(transport=ASGITransport(app=create_app()), base_url="http://test")`，其中 `create_app()` 来自 `src.main`；`get_db` 已被 `db` fixture 覆盖
  - `async def auth_headers(client: AsyncClient, seed_rbac: dict, username: str) -> dict[str, str]`：`username` 取 `"admin" | "operator" | "viewer"`（即 `seed_rbac` 的键），用 `src.utils.jwt_utils.encode_jwt({"sub": str(user.id), "username": user.username})` 直接签发，返回 `{"Authorization": "Bearer <token>"}`（不走 `/auth/login`，避免每次测试都要造验证码）。测试里若需要 `seed_rbac` 之外的用户，就地用 `encode_jwt` 造头，见 Task 5 Step 1 的最后一个用例。

- [ ] **Step 1: 写失败测试 `test/test_permission_fixtures.py`**

```python
import pytest

@pytest.mark.asyncio
async def test_seed_rbac_creates_56_permissions_and_3_roles(db, seed_rbac):
    from src.modules.permission.model import Permission
    from src.modules.role.model import Role
    from sqlalchemy import func, select
    assert (await db.scalar(select(func.count(Permission.id)))) == 56
    codes = {r.code for r in (await db.scalars(select(Role)))}
    assert codes == {"admin", "operator", "viewer"}

@pytest.mark.asyncio
async def test_seed_rbac_permission_counts_match_spec(db, seed_rbac):
    from src.modules.role.model import Role
    from sqlalchemy import select
    for name, expected in (("admin", 56), ("operator", 37), ("viewer", 13)):
        role = await db.scalar(select(Role).where(Role.code == name))
        assert len(role.permissions) == expected

@pytest.mark.asyncio
async def test_seed_rbac_marks_only_admin_as_superuser(seed_rbac):
    assert seed_rbac["admin"]["user"].is_superuser is True
    assert seed_rbac["operator"]["user"].is_superuser is False
    assert seed_rbac["viewer"]["user"].is_superuser is False

@pytest.mark.asyncio
async def test_client_gets_401_without_token(client):
    resp = await client.get("/api/v1/users/me")
    assert resp.status_code == 200
    assert resp.json()["code"] == 401

@pytest.mark.asyncio
async def test_client_gets_me_with_token(client, seed_rbac, auth_headers):
    headers = await auth_headers(client, seed_rbac, "operator")
    resp = await client.get("/api/v1/users/me", headers=headers)
    assert resp.json()["data"]["username"] == "operator"
```

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_permission_fixtures.py -v`
Expected: FAIL — fixture 'db' / 'client' / 'auth_headers' not found

- [ ] **Step 3: 写 `test/conftest.py`**

要点（实现自由，约束如下）：
- engine：`create_async_engine("sqlite+aiosqlite:///:memory:", poolclass=StaticPool)`；建表用 `async with engine.begin() as conn: await conn.run_sync(Base.metadata.create_all)`。**必须在 import `Base` 之前 import 全部 model 模块**（照抄 `alembic/env.py:33-41` 的 9 个 import 列表），否则 SQLAlchemy mapper 解析失败。
- `StaticPool` 是 `:memory:` SQLite 在多连接下共享同一库的前提（否则每个连接拿到各自的空库），必须带上。
- 每个测试独立库：function scope 建表、结束 dispose；这样 Task 5 与后续计划书测试互不污染。
- `app.dependency_overrides[get_db] = lambda: db_session` 并在 fixture 结束时 `app.dependency_overrides.clear()`；`get_db` 从 `src.infra.database` import（`src/core/deps.py` 用的就是它）。
- `seed_rbac` 灌权限/角色/用户用 `sqlalchemy.insert` 批量写入（照 `init_data.py:473-481` 的 `sa_insert(role_permissions)` 写法），角色权限集直接引用 overview-plan.md §6 的字面量；用户密码用 `hash_password("123456")`。
- 不要覆盖 `src/main.py` 的 lifespan（`ASGITransport` 默认不跑 lifespan，MinIO/fakeredis 因此不需要真实服务）。

- [ ] **Step 4: 跑到通过**

Run: `pytest test/test_permission_fixtures.py -v`
Expected: 5 passed

- [ ] **Step 5: 提交**

```bash
git add test/conftest.py test/test_permission_fixtures.py
git commit   # 消息由用户指定
```

---

### Task 3: 权限聚合函数 `get_user_permission_codes`

**Files:**
- Modify: `src/core/deps.py`
- Test: `test/test_permission_core.py`

**Interfaces:**
- Consumes: Task 2 的 `db` / `seed_rbac` fixtures；既有 `User`、`user_roles`（`src/modules/role/model.py`）、`Permission`
- Produces: `async def get_user_permission_codes(db: AsyncSession, user_id: int) -> set[str]`

- [ ] **Step 1: 写失败测试（追加到 `test/test_permission_core.py`）**

```python
import pytest
from src.core.deps import get_user_permission_codes

@pytest.mark.asyncio
async def test_get_user_permission_codes_union(db, seed_rbac):
    codes = await get_user_permission_codes(db, seed_rbac["viewer"]["user"].id)
    assert codes == {"agent:read", "agent:version", "model:read", "provider:read",
                     "prompt:read", "knowledge:read", "knowledge:document:read",
                     "knowledge:segment:read", "tool:read", "system:user:list",
                     "system:role:list", "system:permission:list"}   # 13 条, overview §6

@pytest.mark.asyncio
async def test_get_user_permission_codes_operator_has_no_delete_codes(db, seed_rbac):
    codes = await get_user_permission_codes(db, seed_rbac["operator"]["user"].id)
    assert len(codes) == 37
    assert not any(c.endswith(":delete") for c in codes)   # 决定 D-05

@pytest.mark.asyncio
async def test_get_user_permission_codes_empty_for_roleless_user(db, seed_rbac):
    from src.modules.user.model import User
    from src.utils.password_utils import hash_password
    lonely = User(username="lonely", email="lonely@example.com",
                  hashed_password=hash_password("123456"))
    db.add(lonely); await db.commit()
    assert await get_user_permission_codes(db, lonely.id) == set()

@pytest.mark.asyncio
async def test_get_user_permission_codes_does_not_depend_on_loaded_relationships(db, seed_rbac):
    # 关键：即使 User 对象没有加载 roles（select 投影 / expire 后），聚合仍正确
    from sqlalchemy import select
    from src.modules.user.model import User
    row = (await db.execute(select(User.id, User.username)
                            .where(User.id == seed_rbac["viewer"]["user"].id))).one()
    codes = await get_user_permission_codes(db, row.id)
    assert "agent:read" in codes and "agent:delete" not in codes
```

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_permission_core.py -v`
Expected: FAIL —`ImportError: cannot import name 'get_user_permission_codes'`

- [ ] **Step 3: 在 `src/core/deps.py` 追加实现**

签名固定；实现要点：一次 `select(Permission.code).join(role_permissions).join(user_roles).where(user_roles.c.user_id == user_id)` 取 distinct；`role_permissions` / `user_roles` 从 `src.modules.role.model` import。**不要**写 `for role in user.roles: for p in role.permissions`（overview-plan.md D-07 / R-2）。

- [ ] **Step 4: 跑到通过**

Run: `pytest test/test_permission_core.py -v`
Expected: 4 passed

- [ ] **Step 5: 提交**

```bash
git add src/core/deps.py test/test_permission_core.py
git commit   # 消息由用户指定
```

---

### Task 4: `require_permission(code)` 依赖工厂 + 401/403 常量

**Files:**
- Modify: `src/core/exceptions.py`（追加 4 个常量）
- Modify: `src/core/deps.py`（追加 `require_permission`）
- Test: `test/test_permission_core.py`

**Interfaces:**
- Consumes: Task 3 的 `get_user_permission_codes`；既有 `get_current_user`、`get_db`、`BizException`
- Produces: `def require_permission(code: str) -> Callable[..., Awaitable[User]]`；返回的内部 `checker` 带属性 `_required_permission: str`；常量 `ERROR_CODE_401 = 401`、`ERR_UNAUTHORIZED_MSG = "未登录或 token 已过期"`、`ERROR_CODE_403 = 403`、`ERR_FORBIDDEN_MSG = "无权限执行该操作"`

- [ ] **Step 1: 写失败测试（追加到 `test/test_permission_core.py`）**

探针 app 与三个身份用例：探针要求 `agent:create`（operator 有、viewer 没有、admin 绕过）。

```python
import pytest
from fastapi import Depends, FastAPI
from src.core.deps import require_permission
from src.core.exceptions import ERR_FORBIDDEN_MSG, register_exception_handlers

PROBE_REQUIRED = "agent:create"
_probe_state: dict[str, bool] = {}

def build_probe_app() -> FastAPI:
    app = FastAPI()

    @app.delete("/probe", dependencies=[Depends(require_permission(PROBE_REQUIRED))])
    async def probe():                       # 业务体：一旦被执行就置位
        _probe_state["executed"] = True
        return {"code": 200, "message": "success", "data": "ok"}

    register_exception_handlers(app)
    return app

@pytest.fixture
async def probe_client(db):
    """探针 app 接到 conftest 的 db 上。本 Task 早于 api-permission-wiring，
       业务路由尚未挂权限，所以三态判定用自己的探针路由 `/probe`。"""
    from httpx import ASGITransport, AsyncClient
    from src.infra.database import get_db

    async def _override_db():
        yield db

    app = build_probe_app()
    app.dependency_overrides[get_db] = _override_db
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as probe:
        yield probe
    app.dependency_overrides.clear()

@pytest.mark.asyncio
async def test_require_permission_superuser_bypasses(probe_client, seed_rbac, auth_headers):
    headers = await auth_headers(probe_client, seed_rbac, "admin")   # admin 无 agent:create 映射？见下注
    resp = await probe_client.delete("/probe", headers=headers)
    assert resp.json()["data"] == "ok"

@pytest.mark.asyncio
async def test_require_permission_grants_when_code_present(probe_client, seed_rbac, auth_headers):
    headers = await auth_headers(probe_client, seed_rbac, "operator")
    assert (await probe_client.delete("/probe", headers=headers)).json()["data"] == "ok"

@pytest.mark.asyncio
async def test_require_permission_denies_with_business_code_403(probe_client, seed_rbac, auth_headers):
    headers = await auth_headers(probe_client, seed_rbac, "viewer")
    resp = await probe_client.delete("/probe", headers=headers)
    assert resp.status_code == 200
    body = resp.json()
    assert body["code"] == 403 and body["message"] == ERR_FORBIDDEN_MSG and body["data"] is None

@pytest.mark.asyncio
async def test_require_permission_denies_before_business_body_runs(probe_client, seed_rbac, auth_headers):
    _probe_state.clear()
    headers = await auth_headers(probe_client, seed_rbac, "viewer")
    await probe_client.delete("/probe", headers=headers)
    assert _probe_state.get("executed") is not True        # 403 发生在业务体之前

@pytest.mark.asyncio
async def test_require_permission_records_required_code_for_guard_tests():
    checker = require_permission("agent:delete")
    assert checker._required_permission == "agent:delete"
```

注：`seed_rbac` 里的 admin 既是超管也拥有全部 56 条权限（overview §6），所以"超管放行"这条即使探针编码换成任何一个都在其权限集内也成立——为了让这条测试真正验证的是**绕过**而不是"恰好有权限"，`build_probe_app()` 额外挂一个探针 `GET /probe-unknown`，要求 `require_permission("not_in_catalog:xyz")`（不在 56 条目录内）：admin 必须放行（200），operator 与 viewer 必须 403。这条同时钉住 PRD §5.1 末行"权限编码在数据库中不存在 → 除超管外无人可用"。

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_permission_core.py -v`
Expected: FAIL —`ImportError: cannot import name 'require_permission'`

- [ ] **Step 3: 在 `src/core/exceptions.py` 追加常量**

放在既有常量区（`ERROR_CODE_400` 附近），值与 message 照 Interfaces 块。**不要**改动 `BizException` 与两个 `exception_handler`。

- [ ] **Step 4: 在 `src/core/deps.py` 实现 `require_permission`**

```python
def require_permission(code: str):
    async def checker(current_user: User = Depends(get_current_user),
                      db: AsyncSession = Depends(get_db)) -> User:
        ...
    checker._required_permission = code
    return checker
```

判定顺序固定：`current_user.is_superuser` → 直接 return；否则 `codes = await get_user_permission_codes(db, current_user.id)`；`code in codes` → return `current_user`；否则 `raise BizException(code=ERROR_CODE_403, message=ERR_FORBIDDEN_MSG)`。

- [ ] **Step 5: 补一条"异常不被掩盖"的断言**

`get_current_user` 用 `except Exception` 把一切转成 401（`deps.py:25-27`）。在 `test_permission_core.py` 追加：把 `get_user_permission_codes` 临时替换成抛 `RuntimeError("boom")` 的桩，断言探针响应 **不是** `code=401`（应为 HTTP 500 或 `code=500`），以固定"授权失败不等于登录失败"这条边界。若实现选择让聚合异常冒泡到全局 handler，此断言即通过；不得为此改 `get_current_user`。

Run: `pytest test/test_permission_core.py -v`
Expected: 全部 passed

- [ ] **Step 6: 提交**

```bash
git add src/core/exceptions.py src/core/deps.py test/test_permission_core.py
git commit   # 消息由用户指定
```

---

### Task 5: `GET /api/v1/auth/permissions` 权限下发接口

**Files:**
- Modify: `src/modules/auth/schema.py`
- Modify: `src/modules/auth/api.py`
- Test: `test/test_auth_permissions_api.py`

**Interfaces:**
- Consumes: Task 1 `ALL_PERMISSION_CODES`、Task 3 `get_user_permission_codes`、Task 2 fixtures
- Produces: `RoleBrief(code: str, name: str)`、`UserPermissionsRead(is_superuser: bool, roles: list[RoleBrief], permissions: list[str])`；路由 `GET /api/v1/auth/permissions` → `ResponseSchema[UserPermissionsRead]`

- [ ] **Step 1: 写失败测试 `test/test_auth_permissions_api.py`**

```python
import pytest

@pytest.mark.asyncio
async def test_auth_permissions_requires_login(client):
    resp = await client.get("/api/v1/auth/permissions")
    assert resp.json()["code"] == 401

@pytest.mark.asyncio
async def test_auth_permissions_returns_viewer_payload(client, seed_rbac, auth_headers):
    headers = await auth_headers(client, seed_rbac, "viewer")
    data = (await client.get("/api/v1/auth/permissions", headers=headers)).json()["data"]
    assert data["is_superuser"] is False
    assert data["roles"] == [{"code": "viewer", "name": "只读访客"}]
    assert len(data["permissions"]) == 13
    assert "agent:read" in data["permissions"] and "agent:create" not in data["permissions"]

@pytest.mark.asyncio
async def test_auth_permissions_returns_operator_payload(client, seed_rbac, auth_headers):
    data = (await client.get("/api/v1/auth/permissions",
            headers=await auth_headers(client, seed_rbac, "operator"))).json()["data"]
    assert data["is_superuser"] is False
    assert len(data["permissions"]) == 37

@pytest.mark.asyncio
async def test_auth_permissions_returns_full_catalog_for_superuser(client, seed_rbac, auth_headers):
    from src.core.permissions_catalog import ALL_PERMISSION_CODES
    data = (await client.get("/api/v1/auth/permissions",
            headers=await auth_headers(client, seed_rbac, "admin"))).json()["data"]
    assert data["is_superuser"] is True
    assert set(data["permissions"]) == set(ALL_PERMISSION_CODES)   # 决定：超管返回全量，前端无需特判

@pytest.mark.asyncio
async def test_auth_permissions_returns_empty_for_roleless_user(client, seed_rbac, db):
    # seed_rbac 之外的用户：就地用 encode_jwt 造 Authorization 头（契约见 Task 2 Interfaces）
    from src.modules.user.model import User
    from src.utils.jwt_utils import encode_jwt
    from src.utils.password_utils import hash_password
    lonely = User(username="lonely", email="lonely@example.com", hashed_password=hash_password("123456"))
    db.add(lonely); await db.commit()
    headers = {"Authorization": f"Bearer {encode_jwt({'sub': str(lonely.id), 'username': lonely.username})}"}
    data = (await client.get("/api/v1/auth/permissions", headers=headers)).json()["data"]
    assert data["is_superuser"] is False and data["roles"] == [] and data["permissions"] == []
```

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_auth_permissions_api.py -v`
Expected: FAIL — 404（路由不存在）或 405

- [ ] **Step 3: 在 `src/modules/auth/schema.py` 追加两个 Pydantic 模型**

字段照 Interfaces 块。注意 `src/modules/auth/` 现有 `LoginRequest`/`TokenResponse` 的写法风格（Pydantic v2，`BaseModel`）。

- [ ] **Step 4: 在 `src/modules/auth/api.py` 追加路由**

```python
@router.get("/permissions", response_model=ResponseSchema[UserPermissionsRead],
            summary="获取当前用户权限编码列表")
async def get_my_permissions(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    ...
```

组装规则：超管 → `permissions = sorted(ALL_PERMISSION_CODES)`；非超管 → `sorted(await get_user_permission_codes(db, current_user.id))`；`roles = [RoleBrief(code=r.code, name=r.name) for r in current_user.roles]`（此处读关系属性是安全的，因为 `current_user` 来自 `db.get`，`lazy="selectin"` 已加载；这是本项目**唯一**允许直接读 `current_user.roles` 的位置）。排序是为了让前端与测试断言稳定。

- [ ] **Step 5: 跑到通过**

Run: `pytest test/test_auth_permissions_api.py -v`
Expected: 5 passed

- [ ] **Step 6: 提交**

```bash
git add src/modules/auth/schema.py src/modules/auth/api.py test/test_auth_permissions_api.py
git commit   # 消息由用户指定
```

---

### Task 6: 修复现存 3 个红灯测试（为 PRD §8.2 "pytest 全绿"清障）

**Files:**
- Modify: `test/test_sample.py`
- Modify: `test/test_jwt.py`
- Modify: `test/test_file_uploader.py`

**Interfaces:**
- Consumes: 无
- Produces: `pytest` 在**不指定 `-k`** 的情况下 0 failed；后续所有计划书的"全绿"验收以此为前提

- [ ] **Step 1: 记录当前红灯基线**

Run: `pytest -v 2>&1 | tail -20`
Expected: 恰好 3 个 failed：`test_sample.py::test_add_fail`、`test_jwt.py::test_my_token`（`Exception: token已经过期`，硬编码 `exp≈2026-03-17`）、`test_file_uploader.py::test_upload`（连不上 `localhost:9000` 且 `C:\Users\53409\Desktop\aaa.png` 不存在）

- [ ] **Step 2: 处理 `test_sample.py`**

删除 `test_add_fail`（该文件注释自陈"故意写错的断言"，属教学残留，不是需求）。保留 `test_add`。

- [ ] **Step 3: 改 `test_jwt.py::test_my_token`**

把硬编码 token 换成现场签发：`token = encode_jwt({"sub": "2", "username": "leifengyang"})` → `verify_jwt(token)` → `assert payload["sub"] == "2"`；并把 `test_encode_jwt` 里对 `sub` 的断言从 `== 2` 改为 `== "2"`（`encode_jwt` 不改 payload 类型，`sub` 是字符串——与 `src/modules/auth/service.py:45-46` 的 `str(user.id)` 一致）。

- [ ] **Step 4: 给 `test_file_uploader.py::test_upload` 加条件跳过**

```python
import os, pytest
pytestmark = pytest.mark.skipif(
    not os.path.exists(r"C:\Users\53409\Desktop\aaa.png"),
    reason="样例文件不在本机（该用例来自另一台机器），跳过 MinIO 上传测试",
)
```

不要删文件（它是 V1 MinIO 联调的唯一记录），也不要把 MinIO 凭据从文件里挪到别处（本期不动安全项，见 overview-plan.md D-03 的"本期不重排"原则；但**不得**在新增文件里复制这份凭据）。

- [ ] **Step 5: 验证全绿**

Run: `pytest -v`
Expected: 0 failed；`test_file_uploader` 为 skipped（若无样例文件）

- [ ] **Step 6: 提交**

```bash
git add test/test_sample.py test/test_jwt.py test/test_file_uploader.py
git commit   # 消息由用户指定
```

---

## 完成标准（本计划书自查）

- [ ] `pytest -v` 全绿（0 failed）
- [ ] `src/core/permissions_catalog.py` 有 56 条且无通配码
- [ ] `require_permission` 三态（超管/有权限/无权限）+ "403 早于业务体" + "聚合异常不被转成 401" 均有测试
- [ ] `GET /api/v1/auth/permissions` 对 admin/operator/viewer/无角色用户四态可判定
- [ ] `test/conftest.py` 提供 `db` / `seed_rbac` / `client` / `auth_headers` 四个 fixture 且被至少 2 个测试文件使用
- [ ] 未新增依赖、未新增 alembic 版本、未改 `exceptions.py` 的 handler
