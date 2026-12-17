# 权限数据层 实现计划书（permission-data）

> **For agentic workers:** REQUIRED SUB-SKILL: 用 superpowers:subagent-driven-development 或 superpowers:executing-plans 逐任务执行本计划。步骤用 `- [ ]` 复选框语法。**必须同时携带** `docs/design/plans/overview-plan.md`（权限清单 §5、角色权限集 §6、契约 §7 是权威）与 `docs/prd/PROJECT_SPEC_V2.md`。依赖 permission-core 已完成（需要 `src/core/permissions_catalog.py` 与 `test/conftest.py` 的 fixtures）。

**Goal：** 把数据库里的权限目录从 V1 的 12 条（含 4 条 `agent:*` 通配码）重建为 V2 的 56 条，建立 admin/operator/viewer 三个角色及其权限映射（56/37/13），补齐 operator 与 viewer 两个演示账号，并让"旧库升级"这件事可控：脚本能检测到陈旧种子，重建入口由人决定。

**Architecture：** 全部发生在种子脚本层，不碰 schema、不产生 alembic 版本。`init_data.py` 的 `PERM_DEFS` 从 `src.core.permissions_catalog.PERMISSION_CATALOG` 导入（消除第二份字面量），`ROLE_DEFS` 扩为 3 条，角色→权限映射由"硬编码 viewer_perms 三条码"改为"每个角色一份编码集合常量"。`seed_auth` 的幂等门槛从"users 表非空"（现状缺陷：库里已有 admin 就永不灌权限）改为按权限/角色差量补齐，并提供 `--force-auth` 全量重建。`bootstrap_db.py` 加一个纯查询函数做陈旧检测，只打印提示。

**Tech Stack：** Python 3.13 / SQLAlchemy 2.0.48 async（`sa_insert`、`delete`）/ bcrypt（`hash_password`）/ pytest 9.0.2 + pytest-asyncio 1.3.0；`bootstrap_db.py` 保持**只依赖标准库**（`sqlite3`），因为它在 venv 建好之前就可能被 `start.bat` 调用。

**Spec：** `docs/prd/PROJECT_SPEC_V2.md` §5.2、§5.4、§7。

## Global Constraints

见 overview-plan.md §9。本模块额外强调：

- 权限清单 56 条与角色权限集（56/37/13）以 overview-plan.md §5、§6 逐字为准；**本计划书不重复列举**，测试里出现的编码集合必须与之一致。
- 不新增 alembic 版本、不改任何表结构（PRD §7）。
- `init_data.py` 必须幂等：正常重复执行不产生重复行、不报错。
- `bootstrap_db.py` 不得自动删除任何数据（overview-plan.md D-10 / R-6）；它必须继续只用标准库。
- 不改 `seed_providers_and_models` / `seed_prompts` / `seed_knowledge` / `seed_tools` / `seed_agents` 的逻辑（业务演示数据不在本期范围）。
- 密码沿用 `hash_password`（bcrypt）；演示账号密码 `123456`（PRD §5.4）。
- 每个 Commit 步骤的消息由用户指定。

## Review Focus（本模块承担 overview §10 的哪几条）

| overview 编号 | 本模块怎么兜住 |
|---------------|----------------|
| R-5 `seed_auth` 以"users 表非空"为门槛，导致 `viewer` 角色永远建不出来 | Task 1 Step 5（"库里已有 admin、无权限行"的场景下仍能补齐 56 权限 + 3 角色） |
| R-6 `bootstrap_db.py` 每天必经，自动重建会静默清空 `user_roles` | Task 4（纯函数检测 + 只打印；测试断言函数不修改数据） |
| R-7 权限目录多处漂移 | Task 1（`PERM_DEFS is PERMISSION_CATALOG` 同一对象引用）、Task 2（映射数量断言）、Task 3（mock 目录对齐） |
| 新增风险：`--force-auth` 若删错顺序会撞 FK 或静默扩大删除范围 | Task 2 的 force 测试断言"非演示用户仍在 users 表、其角色绑定为空" |
| 新增风险：现库 `rongchuang.db` 已有 12 条权限与 2 个角色，`init_data.py` 直接跑会得到"半新半旧"的目录 | Task 1 的差量补齐逻辑 + Task 4 的检测提示 |

## 模块设计

### 种子语义（本模块的唯一职责）

| 场景 | `init_data.py` 行为 |
|------|--------------------|
| 全新库（无表无数据） | 建表 → 灌 56 权限 / 3 角色 / 106 映射 / 3 演示账号（与 V1 相同入口，`bootstrap_db.py build_fresh()` 不需要改调用方式） |
| 已有库、权限目录是旧的 12 条 | 正常执行：**不覆盖**，只打印陈旧提示（Task 1 Step 6）；真正重建需 `--force-auth` |
| 已有库、目录已是 56 条、缺 `viewer` 角色 | 差量补齐：插入缺失角色与其映射，已存在的行跳过 |
| 已有库、目录完整、账号齐全 | 什么都不做（幂等） |
| `--force-auth` | 按 `role_permissions → user_roles → permissions → roles` 顺序清空这四张表，再全量灌入；`users` 表只增不改不删 |

### 与既有代码的接缝

| 既有件 | 本期动它的方式 |
|--------|----------------|
| `init_data.py:26-29 ROLE_DEFS` | 2 条 → 3 条（加 `viewer`） |
| `init_data.py:31-44 PERM_DEFS` | 12 条字面量 → 从 `src.core.permissions_catalog.PERMISSION_CATALOG` 导入 |
| `init_data.py:46 ADMIN_CREDENTIALS` | → `DEMO_ACCOUNTS`（3 条，含角色与 is_superuser） |
| `init_data.py:458-493 seed_auth` | 重写：差量补齐 + `force` 参数 + 角色权限映射改为按角色编码集合 |
| `init_data.py:597-630 main` | 加 `argv` 解析（`--force-auth`），其余不变 |
| `bootstrap_db.py:33-56` | 追加 `stale_auth_seed_reason(conn)`（标准库 sqlite3） |
| `bootstrap_db.py:80-105 main` | 每个正常分支 return 前打印陈旧提示 |
| `app/src/services/mock/data/system.ts:358-384 mockPermissions` | 25 条 → 56 条（对齐 §5） |

### 文件结构

| 文件 | 类型 | 职责 |
|------|------|------|
| `test/test_seed_auth.py` | 新建 | 种子语义测试（Task 1、2） |
| `init_data.py` | 修改 | `PERM_DEFS` 导入、`ROLE_DEFS`、`DEMO_ACCOUNTS`、`ROLE_PERMISSION_CODES`、`seed_auth(force=)`、`main(argv)` |
| `test/test_bootstrap_stale_check.py` | 新建 | 陈旧检测纯函数测试（Task 4） |
| `bootstrap_db.py` | 修改 | `stale_auth_seed_reason` + 提示输出 |
| `app/src/services/mock/data/system.ts` | 修改 | mock 权限目录对齐 56 条（Task 3） |

---

### Task 1: `init_data.py` 权限目录与角色重写（差量补齐）

**Files:**
- Modify: `init_data.py`
- Test: `test/test_seed_auth.py`

**Interfaces:**
- Consumes: permission-core Task 1 的 `src.core.permissions_catalog.PERMISSION_CATALOG` / `ALL_PERMISSION_CODES`；`test/conftest.py` 的 `db` fixture（注意：本 Task 的测试**不用** `seed_rbac`，因为要测的就是种子本身）
- Produces（供 Task 2 与 permission-core Task 5 依赖）:
  - `ROLE_DEFS: list[tuple[str, str, str]]` = 3 条：`("admin","管理员","系统管理员,拥有全部权限")`、`("operator","运营人员","日常业务操作人员")`、`("viewer","只读访客","只读访问各模块与系统列表")`
  - `PERM_DEFS` = `list(PERMISSION_CATALOG)`（同一来源，不再自写字面量）
  - `ROLE_PERMISSION_CODES: dict[str, frozenset[str]]`，三键 `admin`/`operator`/`viewer`，值分别取自 overview-plan.md §6（admin 56、operator 37、viewer 13）
  - `DEMO_ACCOUNTS: list[tuple[str, str, str, str, bool]]` = `(username, password, email, role_code, is_superuser)`：`("admin","123456","admin@example.com","admin",True)`、`("operator","123456","operator@example.com","operator",False)`、`("viewer","123456","viewer@example.com","viewer",False)`
  - `async def seed_auth(db: AsyncSession, *, force: bool = False) -> None`

- [ ] **Step 1: 写失败测试 `test/test_seed_auth.py`**

```python
import pytest
from sqlalchemy import func, select

@pytest.mark.asyncio
async def test_seed_auth_creates_56_permissions_from_catalog(db):
    from init_data import seed_auth
    from src.core.permissions_catalog import ALL_PERMISSION_CODES
    from src.modules.permission.model import Permission
    await seed_auth(db); await db.commit()
    codes = set(await db.scalars(select(Permission.code)))
    assert codes == set(ALL_PERMISSION_CODES)
    assert not any(c.endswith(":*") for c in codes)      # 通配码已废弃

@pytest.mark.asyncio
async def test_seed_auth_creates_three_roles(db):
    from init_data import seed_auth
    from src.modules.role.model import Role
    await seed_auth(db); await db.commit()
    assert {r.code for r in await db.scalars(select(Role))} == {"admin", "operator", "viewer"}

@pytest.mark.asyncio
async def test_seed_auth_role_permission_counts(db):
    from init_data import seed_auth
    from src.modules.role.model import Role
    await seed_auth(db); await db.commit()
    for code, expected in (("admin", 56), ("operator", 37), ("viewer", 13)):
        role = await db.scalar(select(Role).where(Role.code == code))
        assert len(role.permissions) == expected, code

@pytest.mark.asyncio
async def test_seed_auth_creates_three_demo_accounts_with_correct_roles(db):
    from init_data import seed_auth
    from src.modules.user.model import User
    await seed_auth(db); await db.commit()
    for username, expected_role, expected_superuser in (
        ("admin", "admin", True), ("operator", "operator", False), ("viewer", "viewer", False)):
        user = await db.scalar(select(User).where(User.username == username))
        assert user is not None, username
        assert user.is_superuser is expected_superuser
        assert {r.code for r in user.roles} == {expected_role}

@pytest.mark.asyncio
async def test_seed_auth_is_idempotent(db):
    from init_data import seed_auth
    from src.modules.permission.model import Permission
    from src.modules.user.model import User
    await seed_auth(db); await db.commit()
    first = (await db.scalar(select(func.count(Permission.id))),
             await db.scalar(select(func.count(User.id))))
    await seed_auth(db); await db.commit()          # 第二次不得报错、不得重复
    second = (await db.scalar(select(func.count(Permission.id))),
              await db.scalar(select(func.count(User.id))))
    assert first == second == (56, 3)

@pytest.mark.asyncio
async def test_seed_auth_backfills_viewer_role_when_db_already_has_users(db):
    """R-5：现状 seed_auth 以 users 非空为门槛直接 return，导致 viewer 角色永远建不出来。
       新语义：库里已有用户也必须补齐权限与角色。"""
    from init_data import seed_auth
    from src.modules.user.model import User
    from src.modules.role.model import Role
    from src.modules.permission.model import Permission
    from src.utils.password_utils import hash_password
    legacy = User(username="zhangsan", email="zs@example.com", hashed_password=hash_password("123456"))
    db.add(legacy); await db.commit()                 # 模拟现库：有用户、无权限无角色
    await seed_auth(db); await db.commit()
    assert (await db.scalar(select(func.count(Permission.id)))) == 56
    assert {r.code for r in await db.scalars(select(Role))} == {"admin", "operator", "viewer"}
    assert legacy.id is not None                      # 既有用户不被删
```

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_seed_auth.py -v`
Expected: FAIL —现有 `seed_auth` 灌的是 12 条权限、2 个角色、1 个用户（`Role.code` 集合断言先失败）；或 `ImportError`

- [ ] **Step 3: 改 `init_data.py` 顶部常量**

替换 `PERM_DEFS` 12 条字面量为 `PERM_DEFS: list[tuple[str, str, str]] = list(PERMISSION_CATALOG)`（并 import 之）；`ROLE_DEFS` 加 `viewer`；新增 `ROLE_PERMISSION_CODES`（照 overview-plan.md §6 三个编码块）与 `DEMO_ACCOUNTS`（替换 `ADMIN_CREDENTIALS`）。

- [ ] **Step 4: 重写 `seed_auth(db)`（非 force 分支）**

差量语义（实现自由，行为固定）：
1. 权限：读现有 `Permission.code` 集合，只为缺失的编码插入新行。
2. 角色：读现有 `Role.code` 集合，只为缺失的角色插入新行。
3. 映射：对每个 `ROLE_PERMISSION_CODES` 条目，只插入该角色当前缺失的 `(role_id, permission_id)`（用 `sa_insert(role_permissions)`，与 `init_data.py:481` 同写法）。
4. 账号：对 `DEMO_ACCOUNTS` 逐个按 username 查询，不存在则创建（`hash_password`、`is_superuser` 按表），存在则补 `is_superuser` 与角色绑定（不覆盖已存在用户的其他字段）。

- [ ] **Step 5: 跑到通过**

Run: `pytest test/test_seed_auth.py -v`
Expected: 6 passed

- [ ] **Step 6: 追加"陈旧目录提示"步骤**

`seed_auth` 非 force 分支中，若发现库内权限集合包含以 `:*` 结尾的编码，在补齐后打印一行（不抛异常、不删数据）：

```
[auth] 检测到 V1 旧权限编码（如 agent:*）仍在库中，执行 `python init_data.py --force-auth` 可重建权限目录
```

在 `test_seed_auth.py` 追加断言：先手工灌一条 `Permission(code="agent:*", name="旧")`，调用 `seed_auth`，断言该旧行**仍存在**（不自动删），且权限总数 = 57。

Run: `pytest test/test_seed_auth.py -v`
Expected: 7 passed

- [ ] **Step 7: 提交**

```bash
git add init_data.py test/test_seed_auth.py
git commit   # 消息由用户指定
```

---

### Task 2: `--force-auth` 全量重建入口

**Files:**
- Modify: `init_data.py`
- Test: `test/test_seed_auth.py`

**Interfaces:**
- Consumes: Task 1 的 `seed_auth(db, force=...)`
- Produces: `async def seed_auth(db: AsyncSession, *, force: bool = False) -> None` 的 force 语义；`async def main(argv: list[str] | None = None) -> None`（`--force-auth` 传入 `force=True`；`if __name__ == "__main__": asyncio.run(main())` 保持不变，argv 用 `sys.argv[1:]` 在 `main` 内部取默认值）

- [ ] **Step 1: 写失败测试（追加到 `test/test_seed_auth.py`）**

```python
@pytest.mark.asyncio
async def test_force_auth_rebuilds_catalog_from_legacy_state(db):
    """现库形态：12 条旧编码 + 2 角色 + 手工用户 zhangsan 绑定 operator。
       --force-auth 后：目录换成 56 条、旧编码消失、3 角色齐、手工用户保留但角色绑定清空。"""
    from init_data import seed_auth
    from src.modules.permission.model import Permission
    from src.modules.role.model import Role
    from src.modules.user.model import User
    from sqlalchemy import func, select
    await seed_auth(db); await db.commit()                       # 先灌旧语义等价物：手工造旧目录
    # （实现者用 insert 造出 12 条含 agent:* 的权限与 admin/operator 两角色，再给用户绑 operator）
    await seed_auth(db, force=True); await db.commit()
    codes = set(await db.scalars(select(Permission.code)))
    assert not any(c.endswith(":*") for c in codes)
    assert (await db.scalar(select(func.count(Permission.id)))) == 56
    assert {r.code for r in await db.scalars(select(Role))} == {"admin", "operator", "viewer"}
    zs = await db.scalar(select(User).where(User.username == "zhangsan"))
    assert zs is not None and zs.roles == []                     # 用户保留、角色绑定清空

@pytest.mark.asyncio
async def test_force_auth_is_repeatable(db):
    from init_data import seed_auth
    from src.modules.permission.model import Permission
    from sqlalchemy import func, select
    await seed_auth(db, force=True); await db.commit()
    first = await db.scalar(select(func.count(Permission.id)))
    await seed_auth(db, force=True); await db.commit()
    assert (await db.scalar(select(func.count(Permission.id)))) == first == 56

@pytest.mark.asyncio
async def test_main_accepts_force_auth_flag(monkeypatch, db_engine):
    import init_data
    called = {}
    async def fake_seed_auth(db, *, force=False):
        called["force"] = force
    monkeypatch.setattr(init_data, "seed_auth", fake_seed_auth)
    for name in ("seed_providers_and_models", "seed_prompts", "seed_knowledge",
                 "seed_tools", "seed_agents"):
        async def noop(db): return None
        monkeypatch.setattr(init_data, name, noop)
    # 关键：init_data 在模块顶层建了指向 rongchuang.db 的 engine/sessionmaker，
    # 这个测试必须把它们换成内存库，否则跑测试会动开发库。db_engine 是 conftest 暴露的内存 engine+sessionmaker。
    monkeypatch.setattr(init_data, "engine", db_engine.engine)
    monkeypatch.setattr(init_data, "AsyncSessionLocal", db_engine.sessionmaker)
    await init_data.main(["--force-auth"])
    assert called["force"] is True
```

（`db_engine` fixture 在 Task 1 Step 3 一并加到 `test/conftest.py`：返回一个持有 `engine`（`sqlite+aiosqlite:///:memory:`，`poolclass=StaticPool`）与 `sessionmaker` 的小对象，`db` fixture 由它派生——这样 `db` 与 `main()` 用同一份内存库。）

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_seed_auth.py -v`
Expected: FAIL —`seed_auth() got an unexpected keyword argument 'force'` / `main() takes 0 positional arguments`

- [ ] **Step 3: 实现 force 分支**

删除顺序固定（避免 FK 违规、避免误删范围扩大）：`role_permissions` → `user_roles` → `permissions` → `roles`。**只删这四张表**，不碰 `users` 与业务演示表。删完接 Task 1 的全量灌入路径。

- [ ] **Step 4: `main` 加 argv 解析**

`force = "--force-auth" in (argv if argv is not None else sys.argv[1:])`；其余流程（`create_all` → 六个 seeder → commit → 统计打印）不变；统计段追加"权限: N 条 / 角色: N 个"两行以便人工确认。

- [ ] **Step 5: 跑到通过**

Run: `pytest test/test_seed_auth.py -v`
Expected: Task1 的 7 个 + 本 Task 3 个 = 10 passed

- [ ] **Step 6: 在真实演示库上验证一次（人工，可回退）**

```bash
python -c "import shutil; shutil.copy('rongchuang.db','rongchuang.db.testbak')"
python init_data.py --force-auth
python -c "import sqlite3; c=sqlite3.connect('rongchuang.db'); print(c.execute('SELECT COUNT(*) FROM permissions').fetchone(), c.execute('SELECT code FROM permissions WHERE code LIKE '%:*'').fetchall(), c.execute('SELECT code FROM roles').fetchall())"
```
Expected: `(56,)`、`[]`、`[('admin',),('operator',),('viewer',)]`；且 `SELECT username FROM users` 仍包含 `admin`、`zhangsan`、`lisi`
（确认无误后可保留 `rongchuang.db.testbak` 供回退，但**不得**把它提交进 git）

- [ ] **Step 7: 提交**

```bash
git add init_data.py test/test_seed_auth.py
git commit   # 消息由用户指定
```

---

### Task 3: 前端 mock 权限目录对齐 56 条

**Files:**
- Modify: `app/src/services/mock/data/system.ts`
- Test: 无（前端无测试运行器）→ 以 `npm run build` + `npm run lint` + 权限管理页浏览器验收代替

**Interfaces:**
- Consumes: overview-plan.md §5（权威清单）
- Produces: `mockPermissions` 56 条，`code` 与后端逐字一致，`id` 保持 `perm-001…perm-056` 形态，`name`/`description` 取 §5 的 name

- [ ] **Step 1: 替换 `mockPermissions`**

现状 25 条（含 `agent:*` 之外的旧命名如 `system:user`、`conversation:read`、`analytics:read`）。整块替换为 56 条；`Role.permissions` 字段（`role-001…role-004` 内）改为引用 overview §6 的编码，且 `role-001` 的 `['*']` 通配必须换成 56 条实码——因为 §5.4 已废弃通配码，留着它会让权限管理页显示一个不存在的编码。

- [ ] **Step 2: 检查消费方不被破坏**

`app/src/pages/system/Roles.tsx`、`Permissions.tsx`、`Users.tsx` 在 mock 分支读取 `mockPermissions`/`mockRoles`。确认没有代码依赖被删除的旧编码（grep `conversation:read`、`analytics:read`、`system:user'`、`system:settings` 在 `app/src` 的引用；若有页面按钮硬编码这些编码，改为 §5 中语义对应的编码或去掉该门）。

- [ ] **Step 3: 构建与静态检查**

Run: `cd app && npm run build && npm run lint`
Expected: 构建成功（`tsc -b` 无错），lint 0 error

- [ ] **Step 4: 浏览器验收（mock 模式）**

```bash
cd app && (npx vite --mode development &)   # 或临时把 .env.local 的 VITE_USE_MOCK 置为 true
```
打开 `http://localhost:5173` → 系统管理 › 权限管理：Expected 表格显示 56 条、无 `*`；系统管理 › 角色管理：admin 行权限数为 56。验收完把 `.env.local` 改回 `VITE_USE_MOCK=false`（不得提交该改动）。

- [ ] **Step 5: 提交**

```bash
git add app/src/services/mock/data/system.ts
git commit   # 消息由用户指定
```

---

### Task 4: `bootstrap_db.py` 陈旧种子检测（只提示，不自动重建）

**Files:**
- Modify: `bootstrap_db.py`
- Test: `test/test_bootstrap_stale_check.py`

**Interfaces:**
- Consumes: 无（不 import `src`，保持标准库 only）
- Produces: `def stale_auth_seed_reason(conn: sqlite3.Connection) -> str | None`——返回非空中文原因字符串表示陈旧，`None` 表示目录健康；判定条件：① `permissions` 表中存在 `code LIKE '%:*'`；② `roles` 表中没有 `code='viewer'`。表不存在时返回 `None`（全新库无需提示）

- [ ] **Step 1: 写失败测试 `test/test_bootstrap_stale_check.py`**

```python
import sqlite3
from bootstrap_db import stale_auth_seed_reason

def _conn_with(perm_rows, role_rows):
    conn = sqlite3.connect(":memory:")
    conn.execute("CREATE TABLE permissions (id INTEGER PRIMARY KEY, code TEXT)")
    conn.execute("CREATE TABLE roles (id INTEGER PRIMARY KEY, code TEXT)")
    conn.executemany("INSERT INTO permissions (code) VALUES (?)", [(c,) for c in perm_rows])
    conn.executemany("INSERT INTO roles (code) VALUES (?)", [(c,) for c in role_rows])
    return conn

def test_detects_wildcard_codes():
    conn = _conn_with(["agent:*", "model:*", "agent:read"], ["admin", "operator", "viewer"])
    assert stale_auth_seed_reason(conn) is not None and "*" in stale_auth_seed_reason(conn)

def test_detects_missing_viewer_role():
    conn = _conn_with(["agent:read"], ["admin", "operator"])
    assert stale_auth_seed_reason(conn) is not None

def test_healthy_catalog_returns_none():
    conn = _conn_with(["agent:read", "system:role:list"], ["admin", "operator", "viewer"])
    assert stale_auth_seed_reason(conn) is None

def test_missing_tables_return_none():
    conn = sqlite3.connect(":memory:")
    assert stale_auth_seed_reason(conn) is None

def test_function_does_not_modify_database():
    conn = _conn_with(["agent:*"], ["admin"])
    before = conn.execute("SELECT COUNT(*) FROM permissions").fetchone()
    stale_auth_seed_reason(conn)
    assert conn.execute("SELECT COUNT(*) FROM permissions").fetchone() == before
```

- [ ] **Step 2: 跑到失败**

Run: `pytest test/test_bootstrap_stale_check.py -v`
Expected: FAIL —`ImportError: cannot import name 'stale_auth_seed_reason'`

- [ ] **Step 3: 在 `bootstrap_db.py` 实现该函数**

要点：先查 `sqlite_master` 判断 `permissions`/`roles` 两张表是否存在（复用既有 `table_exists` 思路，但函数接收 `conn` 以便测试）；命中条件即返回原因字符串（把命中的样例编码写进提示，方便人判断）；文件顶部 docstring 的四种情况列表追加第 5 条说明"5. 权限种子为 V1 旧目录 -> 打印重建提示（不自动执行）"。

- [ ] **Step 4: 在 `main()` 接线**

在情况 1（`build_fresh()` 之后）、情况 2、情况 3（`log("数据库已是最新版本")` 之后）三处 return 前调用：用 `sqlite3.connect(DB_FILE)` 取 conn，`try/finally` 关闭；若返回原因非 None，则 `log(f"权限种子为旧目录（{原因}），如需重建请执行: python init_data.py --force-auth")`。情况 4（重建）之后不必调用（刚建的是新库）。**不得**在任何分支调用 `init_data.py --force-auth`。

- [ ] **Step 5: 跑到通过**

Run: `pytest test/test_bootstrap_stale_check.py -v`
Expected: 5 passed

- [ ] **Step 6: 真实运行验证**

Run: `python bootstrap_db.py`
Expected: 若当前 `rongchuang.db` 尚未执行 Task 2 的 `--force-auth`，日志中出现旧编码提示与 `python init_data.py --force-auth` 指令；若已重建，则无该提示、且库未被改动（`python -c "import sqlite3;print(sqlite3.connect('rongchuang.db').execute('SELECT COUNT(*) FROM user_roles').fetchone())"` 数值前后一致）

- [ ] **Step 7: 提交**

```bash
git add bootstrap_db.py test/test_bootstrap_stale_check.py
git commit   # 消息由用户指定
```

---

## 完成标准（本模块自查）

- [ ] `init_data.py` 无字面量权限清单（从 `permissions_catalog` 导入），`ROLE_DEFS` 3 条，`DEMO_ACCOUNTS` 3 条
- [ ] 全新库、已有库、含旧目录的库三种场景下 `python init_data.py` 都不报错且不产生重复行
- [ ] `python init_data.py --force-auth` 把目录换成 56 条且旧通配码消失，`users` 表的非演示用户保留
- [ ] `python bootstrap_db.py` 能对旧目录给出明确指令，且不修改任何数据
- [ ] `app/src/services/mock/data/system.ts` 权限目录 56 条、无 `*`；`npm run build && npm run lint` 通过
- [ ] 未新增 alembic 版本、未改表结构
- [ ] `pytest test/test_seed_auth.py test/test_bootstrap_stale_check.py -v` 全绿
