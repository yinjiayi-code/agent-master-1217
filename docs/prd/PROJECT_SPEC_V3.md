# 融创Agent平台 — 全量项目说明书（V3）

> 版本：V3.0
> 日期：2026-12-18
> 整合来源：`docs/PROJECT_SPEC'_V1.md`（V1，平台全貌）+ `docs/prd/PROJECT_SPEC_V2.md`（V2，RBAC 授权迭代 PRD）
> 本文档为**自包含全量基线**：读者无需参考其他文档即可理解平台全貌与当前迭代需求。V1、V2 文档保留作为历史版本。
> 命名说明：文档版本号为 **V3**；文中「**V2 迭代**」指尚未执行的"RBAC 授权补全"迭代（其需求基线来自 `PROJECT_SPEC_V2.md`），在本文档中仍为**待实现**状态。

---

## 一、项目概述

### 1.1 平台定位

融创Agent平台是一个**企业级 AI Agent 管理平台**，提供 Agent 全生命周期管理、知识库（RAG）管理、Prompt 工程、模型与供应商管理、工具编排、系统管理（RBAC）等能力。对话日志分析与数据统计为**规划中能力**（后端未实现，前端为 Mock 页面，见 §1.3）。

### 1.2 架构总览

| 层 | 技术 | 位置 |
|---|---|---|
| 后端 | Python 3.13 + FastAPI（全异步） | 根目录 `src/` |
| 前端 | React 19 + TypeScript 5.9 + Vite 7 | `app/` 目录 |
| 数据库 | 默认 SQLite（本地免 Docker）；`.env` 设 `DB_BACKEND=mysql` 切 MySQL（SQLAlchemy 2.0 异步 ORM） | — |
| 缓存 | 默认 fakeredis（内存实现，接口与 Redis 一致）；真实 Redis 无需改代码 | — |
| 对象存储 | MinIO（知识库文件上传；本地无 MinIO 服务时不影响启动，仅上传功能不可用） | `src/infra/minio_client.py` |
| 数据库迁移 | Alembic（`env.py` 复用 `settings.DATABASE_URL`，异步引擎） | `alembic/` |

### 1.3 当前开发状态

| 层 | 状态 |
|---|---|
| 后端 — RBAC 数据模型与基础 CRUD（用户/角色/权限/认证/验证码） | ✅ 已实现 |
| 后端 — 业务模块（Agent/模型/供应商/Prompt/知识库/工具） | ✅ 已实现（11 个模块、76 条路由，见 §4.2） |
| 后端 — 接口级授权（RBAC **生效**） | 🔲 V2 迭代目标，**尚未实现**（见 §5；已核实：代码中无 `require_permission`，76 条路由中仅 2 处挂 `get_current_user`） |
| 后端 — 对话日志、数据统计、系统管理扩展（API Key/审计/告警/系统配置） | ❌ 未实现（`src/modules/` 下无对应模块，前端为 Mock 页面） |
| 前端 — 全部页面 UI + Mock 数据 | ✅ 已实现 |
| 前端 — 对接真实后端 API | ✅ 已接。`app/.env.local` 当前设 `VITE_USE_MOCK=false`、`VITE_API_BASE=http://localhost:8080/api/v1`（即默认连真实后端；代码内置默认值仍是 mock + `/api`）。登录、系统管理、Agent/模型/Prompt/知识库/工具各页面均经 services 层请求真实后端；对话日志/数据统计/系统扩展页无后端接口，需在 Mock 模式下查看 |
| 前端 — 菜单/按钮级权限控制 | 🔲 V2 迭代目标，尚未实现（见 §6.8） |

状态标记说明：✅ 已实现并验证；🔲 本期（V2 授权迭代）目标，本文档给出完整设计，实现后应将本表更新；❌ 未排期实现。

---

## 二、术语定义

| 术语 | 定义 |
|------|------|
| 认证（Authentication） | 确认"你是谁"。沿用 V1 的验证码 + 密码 + JWT 登录 |
| 授权（Authorization） | 确认"你能不能做这件事"。发生在 API 层，通过 `require_permission` 依赖实现 |
| 权限编码 | 一个字符串，格式 `模块:操作`（如 `agent:create`），代表一种操作许可 |
| 角色 | 权限编码的集合。用户通过角色获得权限 |
| 超级管理员 | `users.is_superuser = True` 的用户，绕过一切权限检查 |
| 权限校验依赖 | `require_permission(code)`，FastAPI 依赖工厂，校验失败抛 `BizException(403)` |
| Mock 模式 | 前端 `VITE_USE_MOCK != 'false'` 时，所有数据服务走内存 Mock，不请求后端 |
| RBAC | 基于角色的访问控制（Role-Based Access Control）：权限编码授予给角色，用户通过角色获得权限 |
| RAG | 检索增强生成（Retrieval-Augmented Generation）：从知识库检索内容注入对话上下文，本文指知识库模块整体能力 |
| JWT | JSON Web Token：登录后签发的无状态凭证（HS256 签名，有效期 30 分钟）。本期无 refresh token 续期、无服务端登出接口（前端 logout 仅清除本地 token） |
| AuthGuard | 前端路由守卫组件（`app/src/components/AuthGuard.tsx`）：本地存在 token 即视为已登录，否则跳转 `/login`。不解析 token 内容/过期时间；token 过期的兜底走接口调用路径（见 §7.2） |
| PageParams | 后端通用分页查询参数依赖（`page`/`page_size`/`keyword`，`src/core/deps.py`），配合 `PageResult<T>` 返回分页数据 |

---

## 三、目录结构

```
rongchuang-agent-platform/
├── .env / .env.example          # 后端环境变量
├── alembic.ini                  # Alembic配置
├── alembic/                     # 数据库迁移脚本
│   ├── env.py                   # 迁移环境（异步引擎，复用 settings.DATABASE_URL）
│   └── versions/
├── requirements.txt             # Python依赖（注意：文件是 UTF-16 LE + BOM 编码）
├── start.bat                    # 一键启动（必须保持 GBK 编码 + CRLF 换行）
├── bootstrap_db.py              # 建库/迁移/损坏时备份重建（幂等）
├── init_data.py                 # 演示数据灌入（幂等）
├── wait_ready.py                # 端口就绪探测（start.bat 调用）
├── src/                         # ===== 后端源码 =====
│   ├── main.py                  # FastAPI入口（create_app 工厂：lifespan、CORS、路由注册、异常处理器）
│   ├── core/                    # 核心基础设施
│   │   ├── config.py            # 配置管理（pydantic-settings，get_settings 为 lru_cache 单例）
│   │   ├── base_model.py        # ORM基类（id + created_at + updated_at）
│   │   ├── base_repository.py   # 通用Repository（CRUD + 分页搜索）
│   │   ├── base_schema.py       # 通用响应Schema（ResponseSchema + PageResult）
│   │   ├── deps.py              # 依赖注入（get_db, get_current_user, PageParams；V2 将新增 require_permission）
│   │   ├── exceptions.py        # BizException + 全局异常处理器
│   │   └── logger.py            # Loguru日志配置
│   ├── infra/                   # 基础设施
│   │   ├── database.py          # SQLAlchemy异步引擎 + 会话工厂
│   │   ├── redis_cache.py       # Redis异步客户端（默认 fakeredis）
│   │   └── minio_client.py      # MinIO客户端（模块顶层 import，包缺失会导致启动失败）
│   ├── middlewares/
│   │   └── logging.py           # 请求日志中间件
│   ├── modules/                 # ===== 业务模块（11个） =====
│   │   ├── auth/                # 认证（login）
│   │   ├── captcha/             # 验证码
│   │   ├── user/                # 用户
│   │   ├── role/                # 角色
│   │   ├── permission/          # 权限
│   │   ├── provider/            # 模型供应商
│   │   ├── model/               # 模型
│   │   ├── prompt/              # Prompt（含版本）
│   │   ├── knowledge/           # 知识库（含文档、分段）
│   │   ├── tool/                # 工具
│   │   └── agent/               # Agent（含版本）
│   └── utils/
│       ├── jwt_utils.py         # JWT编解码
│       └── password_utils.py    # bcrypt密码加密
├── test/                        # 后端pytest测试（test_jwt.py、test_password.py 等）
├── docker/docker-compose.yaml   # 可选真实基础设施（MySQL/Redis/MinIO）
├── app/                         # ===== 前端源码 =====
│   ├── .env.local               # 前端环境变量（当前：VITE_USE_MOCK=false + /api/v1）
│   ├── package.json
│   ├── src/
│   │   ├── main.tsx             # 入口
│   │   ├── App.tsx              # 路由定义（受保护路由包裹 AuthGuard）
│   │   ├── components/
│   │   │   ├── AuthGuard.tsx    # 路由守卫，未登录跳转 /login
│   │   │   ├── Pagination.tsx   # 通用分页组件
│   │   │   └── ui/              # Shadcn UI组件（Radix UI）
│   │   ├── layouts/
│   │   │   └── DashboardLayout.tsx  # 主布局（侧边栏+面包屑+内容区）
│   │   ├── pages/               # 页面组件（按模块分目录）
│   │   ├── services/            # 数据服务层（Mock/API 切换，见 §6.4）
│   │   └── hooks/               # 自定义Hooks
│   └── docs/                    # 前端详细设计文档（见 §13）
└── README.md
```

---

## 四、后端架构详解

### 4.1 启动入口与请求管线（`src/main.py`）

启动命令：`uvicorn src.main:app --port 8080 --reload`

`create_app()` 工厂：
1. 创建 FastAPI 实例
2. 注册 `CORSMiddleware`（允许来源硬编码 `http://localhost:3000`、`http://localhost:5173`）与 `LoggingMiddleware`（请求耗时日志）
3. 注册全局异常处理器：`BizException` → HTTP 200 + 业务错误码；未捕获 `Exception` → HTTP 500
4. 注册全部模块路由（统一 `/api/v1` 前缀）；健康检查 `GET /health`（无 `/api/v1` 前缀）
5. `lifespan` 上下文管理器负责启动/关闭资源（含 MinIO bucket 检查，包在 try/except 中，MinIO 不可用只记日志不阻塞启动）

### 4.2 已注册 API 路由总览（76 条）

| 模块 | 前缀 | 路由数 | 关键接口 |
|------|------|-------|---------|
| 认证 | `/api/v1/auth` | 1 | `POST /login` |
| 验证码 | `/api/v1/captcha` | 2 | `GET /`（获取）、`POST /`（验证） |
| 用户 | `/api/v1/users` | 8 | CRUD、`GET /me`、`GET /search`、`PUT/GET /{id}/roles` |
| 角色 | `/api/v1/roles` | 7 | CRUD、`GET /search`、`PUT /{id}/permissions` |
| 权限 | `/api/v1/permissions` | 6 | CRUD、`GET /search` |
| 供应商 | `/api/v1/providers` | 6 | CRUD、`POST /{id}/test`（连接测试） |
| 模型 | `/api/v1/models` | 5 | CRUD |
| Prompt | `/api/v1/prompts` | 8 | CRUD、`POST /{id}/publish`、`GET /{id}/versions`、`POST /{id}/rollback` |
| 知识库 | `/api/v1/knowledge-bases` | 15 | 知识库 CRUD + 配置、文档上传/列表/删除/重试、分段查询/改/删、检索测试 |
| 工具 | `/api/v1/tools` | 8 | CRUD、启停（enable/disable）、`POST /{id}/test` |
| Agent | `/api/v1/agents` | 10 | CRUD、启停（start/stop）、发布、版本列表、回滚 |

> 计数说明：以代码为准（各模块 `api.py` 路由装饰器计数），共 **76** 条。V2 草案中写"75"系笔误（其角色路由表实际列了 7 条），本表已修正。本迭代落地时新增 `GET /auth/permissions` 一条，路由总数将变为 **77**。

**当前鉴权现状**：76 条路由中仅 2 处挂了 `Depends(get_current_user)`（`src/modules/knowledge/api.py:85`、`src/modules/user/api.py:48`），其余路由无任何鉴权/授权依赖。这是 V2 迭代要解决的核心问题（见 §5）。

### 4.3 分层架构（每个模块统一五件套）

```
src/modules/<module_name>/
├── api.py          # 路由层：接收请求 → 调用Service → 封装ResponseSchema返回
├── service.py      # 业务层：业务逻辑 + 校验 → 调用Repository；负责 ORM → Pydantic 转换
├── repository.py   # 数据层：继承BaseRepository[Model]，定义 SEARCH_FIELDS 与特定查询
├── model.py        # ORM模型：继承BaseModel（自带id/created_at/updated_at）
└── schema.py       # Pydantic模型：请求体(Create/Update) + 响应体(Read)
```

**依赖注入链**：

```
API层 ← Depends(get_xxx_service)
  └── Service ← __init__(db: AsyncSession)
        └── Repository ← __init__(Model, db)
              └── BaseRepository（通用CRUD + 分页搜索）
```

### 4.4 核心基类

**BaseModel**（`src/core/base_model.py`）：所有 ORM 模型继承此类，自带 `id`（BigInteger 自增主键）、`created_at`、`updated_at`（数据库自动维护）。

**BaseRepository[T]**（`src/core/base_repository.py`）：泛型类，T 必须是 BaseModel 子类。提供 `get_by_id`、`get_all`、`create`、`update`、`delete`、`delete_by_id`，以及核心方法 `get_page(offset, limit, keyword, search_fields)` → 通用分页 + 模糊搜索。

**ResponseSchema / PageResult**（`src/core/base_schema.py`）：

```python
class ResponseSchema(BaseModel, Generic[T]):
    code: int = 200
    message: str = "success"
    data: Optional[T] = None

class PageResult(BaseModel, Generic[T]):
    items: list[T] = []
    total: int = 0
    page: int = 1
    page_size: int = 20
```

**BizException**（`src/core/exceptions.py`）：业务异常统一出口。

```python
raise BizException(code=10001, message="验证码不存在或已过期")
# 返回 HTTP 200，body: {"code": 10001, "message": "...", "data": null}
```

### 4.5 认证机制（已实现）

1. **登录**：`POST /api/v1/auth/login`
   - 前端提交 `{username, password, captcha_key, captcha_code}`
   - 后端先验证验证码（缓存存储，5 分钟过期），再校验用户名/密码（bcrypt）
   - 成功返回 JWT（JSON Web Token，HS256 签名，30 分钟有效期）
   - 注：签名密钥目前硬编码于 `src/utils/jwt_utils.py`（`SECRET_KEY`，未走 `.env`）。正式部署前应将其移入配置并更换密钥
2. **接口鉴权**：`Depends(get_current_user)`（`src/core/deps.py`）
   - 从 `Authorization: Bearer <token>` 提取并解码 JWT，得到 `user_id`
   - 查询数据库返回完整 User 对象（角色经 `lazy="selectin"` 立即加载）
3. **验证码**：`GET /api/v1/captcha`
   - 生成 4 位随机字符 + UUID key，存入缓存（`captcha:{uuid}` → code，5 分钟过期）
   - 返回 base64 图片 + key

### 4.6 数据库模型关系

**RBAC 核心**：

```
Users ──M:N──> Roles ──M:N──> Permissions
       (user_roles)     (role_permissions)
```

- `user_roles`：用户-角色关联表（复合主键 user_id + role_id）
- `role_permissions`：角色-权限关联表（复合主键 role_id + permission_id）
- 关联关系使用 `lazy="selectin"` 立即加载

**全部 ORM 表**（15 张）：

| 表名 | 模型类（模块） | 说明 |
|------|--------|------|
| `users` | `User`（user） | username, email, hashed_password, is_active, is_superuser, last_login, roles(M:N) |
| `roles` | `Role`（role） | code, name, description, permissions(M:N) |
| `permissions` | `Permission`（permission） | code, name, description |
| `user_roles` / `role_permissions` | 关联表 | 复合主键 |
| `model_providers` | `ModelProvider`（provider） | 模型供应商 |
| `models` | `Model`（model） | 模型 |
| `prompts` / `prompt_versions` | `Prompt` / `PromptVersion`（prompt） | Prompt 及版本快照 |
| `knowledge_bases` / `documents` / `segments` | （knowledge） | 知识库、文档、分段 |
| `tools` | `Tool`（tool） | 工具 |
| `agents` / `agent_versions` | `Agent` / `AgentVersion`（agent） | Agent 及版本快照 |

**版本控制约定**：Agent/Prompt 用语义化版本字符串（如 `v1.0`）；发布动作创建版本表快照，回滚恢复快照。

### 4.7 配置管理

可配置项清单如下（`.env` 可设置；示例值取自 `.env.example`，`config.py` 内置默认值略有不同，如 `APP_NAME=MyApp`、`DB_PASSWORD` 为空）：

```env
APP_NAME=融创Agent
APP_ENV=dev
APP_DEBUG=true
DB_BACKEND=sqlite            # 默认；设为 mysql 切换 MySQL
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=root
DB_PASSWORD=123456
DB_NAME=rongchuang
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=123456
REDIS_DB=0
MINIO_ENDPOINT=localhost:9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=knowledge-docs
MINIO_SECURE=false
LOG_LEVEL=DEBUG
LOG_DIR=logs
```

数据库连接串由 `Settings.DATABASE_URL` 属性自动拼接：
- `DB_BACKEND=sqlite`（默认）：`sqlite+aiosqlite:///./rongchuang.db`——注意 SQLite URL 本身在 `config.py` 中硬编码，`.env` 只控制"选哪条路"，改库名/路径需改代码
- `DB_BACKEND=mysql`：`mysql+asyncmy://{user}:{password}@{host}:{port}/{db}?charset=utf8mb4`，`DB_*` 各项来自 `.env`

当前**不可配置**（硬编码于代码，正式部署前需外移）：JWT 签名密钥与 30 分钟有效期（`utils/jwt_utils.py`，见 §4.5）、CORS 允许来源（`main.py`）。

### 4.8 数据库迁移（Alembic）

```bash
alembic revision --autogenerate -m "描述本次变更"   # 生成迁移脚本
alembic upgrade head                                 # 执行迁移
alembic downgrade -1                                 # 回滚
```

`alembic/env.py` 已配置异步引擎，复用 `settings.DATABASE_URL`。新增模块需在 `alembic/env.py`（及 `init_data.py`）中 import 其 model。

---

## 五、权限与授权体系（V2 迭代核心需求，尚未实现）

> 本章为**待实现设计基线**。截至本文档撰写日，已核实代码中不存在 `require_permission`，业务路由基本无鉴权。实现完成后，请更新 §1.3 状态表并将本章标记为已落地。

### 5.1 背景与动机

V1 阶段平台只有"认证"，没有"授权"：

- `get_current_user` 只回答"你是谁"，不回答"你能不能做这件事"。
- 76 个路由中仅 2 个接口挂了登录校验，其余接口任何拿到 token 的人都可以任意操作；没有 token 的人也大量可直接调用。
- `init_data.py` 预置的 12 条权限编码是 `agent:*` 这类粗粒度通配码（`user:list`、`agent:*`、`model:*`、`prompt:*`、`knowledge:*`、`tool:*` 等），与实际接口无法一一对应，处于"有编码、无消费"状态。

V2 的目标就是把 RBAC 从"有数据模型"补全为"真正生效的访问控制"。

**反目标（做对了也不算成功的情形）**：

- 授权只做在前端、后端不校验 —— 接口仍可被直接调用，视为失败。
- 权限编码散落各处、无统一清单 —— 无法审计，视为失败。
- 加了权限校验但把现有测试和已联通的用户/角色/权限管理页面弄坏 —— 视为失败。

### 5.2 V2 迭代目标（本期交付）

| # | 目标 | 说明 |
|---|------|------|
| G1 | 后端接口级授权 | 全部 73 条业务路由声明所需权限编码（其中 `users/me` 仅需登录、不挂编码），未授权请求被拒绝 |
| G2 | 统一权限校验机制 | 新增 `require_permission(code)` 依赖工厂，与现有 `Depends` 风格一致 |
| G3 | 权限编码体系重定义 | 废弃 `agent:*` 通配码，统一为 `模块:操作` 细粒度编码（共 56 个，见 §5.5） |
| G4 | 当前用户权限查询接口 | `GET /api/v1/auth/permissions`，返回当前用户的权限编码列表 |
| G5 | 前端菜单级权限过滤 | 侧边栏/系统子菜单按当前用户权限动态显示 |
| G6 | 前端按钮级权限控制 | 无权限的新建/删除等操作按钮隐藏 |
| G7 | 预置角色与权限数据重构 | `init_data.py` 按新权限清单重建角色-权限映射（admin / operator / viewer） |
| G8 | 权限单元测试 | `test/` 下新增权限校验测试用例 |

### 5.3 授权判定流程（用例 B）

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
| 未登录（无 token / token 过期）调业务接口 | 后端返回业务码 `401`；前端跳登录页依赖 §7.2 的补齐方案（现状仅弹错误提示） |

### 5.4 权限校验依赖工厂设计

新增于 `src/core/deps.py`：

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

**配套改造**：`get_current_user` 需确保加载 `user.roles → role.permissions` 两级（当前 `lazy="selectin"` 已覆盖，实现时验证；不足则显式 `selectinload`）。

**路由用法**：

```python
@router.post("/agents", ...)
async def create_agent(
    payload: AgentCreate,
    user: User = Depends(require_permission("agent:create")),
): ...
```

**错误码约定**（含一项待裁定，见 §7.2）：

| 情形 | 响应 |
|------|------|
| 未登录 / token 无效 / 过期 | `BizException(code=401)` → HTTP 200 + `{"code":401,...}`（**现状**）。前端跳登录页需按 §7.2 二选一补齐：方案 B 前端识别业务码 401（保留本约定），或方案 A 后端改抛 HTTP 401（届时本行随之更新）。**最终选型在实现时裁定** |
| 已登录但无权限 | `BizException(code=403)` → HTTP 200 + `{"code":403, "message":"无权限执行该操作", "data":null}` |
| 权限编码在数据库中不存在 | 视为该接口无人可用（除超管），启动期由测试兜底 |

### 5.5 权限编码全清单（56 个）

编码格式：`模块:操作`。操作动词统一为 `read`（查/列表/详情）、`create`、`update`、`delete`，模块特有动作单独命名。

| 模块 | 权限编码 | 名称 |
|------|----------|------|
| Agent（8） | `agent:read` `agent:create` `agent:update` `agent:delete` | 查看 / 创建 / 编辑 / 删除 Agent |
| | `agent:run` | 启动/停止 Agent |
| | `agent:publish` | 发布版本 |
| | `agent:version` | 查看版本历史 |
| | `agent:rollback` | 回滚版本 |
| 模型（4） | `model:read` `model:create` `model:update` `model:delete` | 模型 CRUD |
| 供应商（5） | `provider:read` `provider:create` `provider:update` `provider:delete` | 供应商 CRUD |
| | `provider:test` | 测试连接 |
| Prompt（6） | `prompt:read` `prompt:create` `prompt:update` `prompt:delete` | Prompt CRUD |
| | `prompt:publish` | 发布新版本 |
| | `prompt:rollback` | 回滚版本 |
| 知识库（13） | `knowledge:read` `knowledge:create` `knowledge:update` `knowledge:delete` | 知识库 CRUD |
| | `knowledge:config` | 编辑分段/检索配置 |
| | `knowledge:document:upload` `knowledge:document:read` `knowledge:document:delete` `knowledge:document:retry` | 文档管理 |
| | `knowledge:segment:read` `knowledge:segment:update` `knowledge:segment:delete` | 分段管理 |
| | `knowledge:retrieval-test` | 检索测试 |
| 工具（6） | `tool:read` `tool:create` `tool:update` `tool:delete` | 工具 CRUD |
| | `tool:enable` | 启用/禁用工具 |
| | `tool:test` | 测试工具 |
| 系统-用户（5） | `system:user:list` `system:user:create` `system:user:update` `system:user:delete` | 用户管理 |
| | `system:user:assign-role` | 给用户分配角色 |
| 系统-角色（5） | `system:role:list` `system:role:create` `system:role:update` `system:role:delete` | 角色管理 |
| | `system:role:assign-permission` | 给角色分配权限 |
| 系统-权限（4） | `system:permission:list` `system:permission:create` `system:permission:update` `system:permission:delete` | 权限管理 |

**无需权限编码的接口**（仅需登录或完全公开）：

| 接口 | 要求 |
|------|------|
| `GET /api/v1/captcha`、`POST /api/v1/captcha` | 公开 |
| `POST /api/v1/auth/login` | 公开 |
| `GET /api/v1/auth/permissions`（新增） | 仅需登录 |
| `GET /api/v1/users/me` | 仅需登录（本人信息，任何角色可查自己） |

### 5.6 接口-权限映射总表（73 条业务路由 + 3 条登录/公开）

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

**角色（7）**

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

> 注：`system:user:update` 当前无对应接口消费（用户模块没有"编辑用户资料"路由，用户资料编辑仅有前端个人设置页）——保留它作为权限清单占位，待后续实现用户更新接口时启用。

**认证/验证码（3）**：`POST /auth/login`、`GET /captcha`、`POST /captcha` — 公开；`GET /auth/permissions`（新增）仅需登录。

> 注：删除自己的账号**本期禁止**——本期后端将拒绝 `user_id == current_user.id` 的删除请求（`code=400`，防呆设计）。当前代码尚无此校验。

### 5.7 预置角色与权限映射（`init_data.py` 重构）

**旧编码处置**：V1 的 12 条权限编码**全部废弃**（实测 `init_data.py` 现清单：`user:list`、`user:create`、`user:update`、`user:delete`、`role:list`、`role:assign`、`permission:list`、`agent:*`、`model:*`、`prompt:*`、`knowledge:*`、`tool:*`）。本期不做旧→新逐条映射（演示库性质）：直接清空 `permissions` 表按新 56 条重建，角色-权限映射按 §5.7 重新生成；`init_data.py` 保持幂等。

**预置角色（3）**：

| 角色 | code | 权限范围 |
|------|------|----------|
| 管理员 | `admin` | 全部 56 个权限 |
| 运营人员 | `operator` | 全部业务模块权限**中除 `agent:delete` 外**的 41 个（= §5.5 业务 6 模块 42 个减去 `agent:delete`）+ 系统三件套 `system:user:list`、`system:role:list`、`system:permission:list`（只读系统管理），合计 **44 个**。裁定依据：验收清单明确 operator 不可删除 Agent（V2 原文"全部业务模块权限"与验收矛盾，本文裁定以验收为准，见 §12 第 12 条） |
| 只读访客 | `viewer`（新增） | 共 **12 个**：`agent:read`、`agent:version`、`model:read`、`provider:read`、`prompt:read`、`knowledge:read`、`knowledge:document:read`、`knowledge:segment:read`、`tool:read` + 系统三件套 `system:user:list`、`system:role:list`、`system:permission:list`。其中 `knowledge:document:read` 为本文在 V2 清单基础上的补授（避免 viewer 打开知识库详情文档 Tab 时 403，见 §12 第 11 条） |

> viewer 持系统三件套 `list` 意味着其登录后可见"用户/角色/权限"三个菜单且可枚举用户列表（只读）。这是沿用 V2 的设计裁定，理由与替代方案见 §12 第 11 条，审查时可推翻。

**演示账号**：

| 账号 | 密码 | 角色 | is_superuser |
|------|------|------|--------------|
| admin | 123456 | admin | True |
| operator | 123456 | operator | False |
| viewer | 123456 | viewer | False |

> `admin` 即使用 `is_superuser=True` 绕过校验，也完整授予 admin 角色权限，保证前端菜单逻辑对三类账号一致可测。
> 当前 `init_data.py` 只有 admin 一个演示账号与 2 角色/12 旧权限；operator、viewer 为本期新增。

### 5.8 新增接口：当前用户权限列表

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

### 5.9 数据与迁移

| 项 | 变更 |
|----|------|
| `permissions` 表 | 无 schema 变更；数据重灌为 56 条新编码 |
| `roles` 表 | 无 schema 变更；新增 `viewer` 角色 |
| `role_permissions` / `user_roles` | 无 schema 变更；映射按新清单重建 |
| Alembic | 本期无表结构变更，**不需要**新迁移版本 |
| `init_data.py` | 重写 `PERM_DEFS` / `ROLE_DEFS` / 角色-权限映射逻辑；新增 operator、viewer 演示账号 |
| `bootstrap_db.py` | 若检测到旧权限数据（含 `agent:*` 通配码），提示或自动重建（保持幂等） |

### 5.10 测试与验收标准

**后端测试**（pytest + pytest-asyncio，`test/` 目录，异步测试需 `@pytest.mark.asyncio`）：

1. `require_permission` 单元测试：超管放行、有权限放行、无权限抛 `BizException(403)`。
2. 接口级测试（至少覆盖每模块 1 个代表接口）：viewer 调 `agent:create` → `code=403`；operator 调 `agent:read` → 200。
3. `GET /auth/permissions`：三类账号返回内容与 §5.7 映射一致。
4. 回归：现有 `test_jwt.py`、`test_password.py` 等全部通过；用户/角色/权限管理页面依赖的 CRUD 接口不被权限破坏（admin 全通）。

**验收清单**（人工验证）：

- [ ] admin 登录：全部菜单可见，全部操作可执行
- [ ] operator 登录：系统管理下仅用户/角色/权限三项可见且只读；删除 Agent 按钮不可见；直接调 `DELETE /agents/{id}` 返回 `code=403`
- [ ] viewer 登录：只见各模块列表/详情 + 系统管理三件套（只读）；系统管理其余 Mock 项（API Key/审计/告警/系统设置）按 §6.8 对任意登录用户可见，本期不接权限、不算 bug；全部写操作按钮不可见；直接调创建/删除接口返回 `code=403`
- [ ] 未登录直接访问业务接口：返回 `code=401`，前端跳登录页（需先按 §7.2 对齐 401 路径）
- [ ] Mock 模式（`VITE_USE_MOCK=true`）前端行为与本迭代开始前一致（回归基线是当前代码，不要求参考 V1 文档）
- [ ] `pytest` 全绿

---

## 六、前端架构详解

### 6.1 技术栈

| 类别 | 技术 | 版本 |
|------|------|------|
| 框架 | React + TypeScript | React 19, TS 5.9 |
| 构建 | Vite | 7.x |
| 路由 | React Router | v7 |
| UI组件库 | Shadcn UI (Radix UI) | 最新 |
| 样式 | Tailwind CSS | v4 |
| 图标 | Lucide React | 最新 |
| 状态管理 | React useState（无全局状态库） | - |
| HTTP客户端 | 原生 fetch 封装 | - |

### 6.2 启动方式与环境切换

```bash
cd app
npm install
npm run dev    # 读取 app/.env.local（当前：VITE_USE_MOCK=false，连真实后端）
```

切换 Mock / 真实后端的**推荐做法是直接编辑 `app/.env.local`**（改完重启 dev server）：

- 连真实后端：`VITE_USE_MOCK=false` + `VITE_API_BASE=http://localhost:8080/api/v1`（当前即此状态）
- 切回 Mock：`VITE_USE_MOCK=true`，或直接删除 `.env.local`（代码内置默认是 Mock + `/api`）

两个易踩的坑：

1. 关闭 Mock 的判定是严格字符串比较 `!== 'false'`——写成 `FALSE`、`Flase` 或留空都会**静默回落 Mock**；
2. 只设 `VITE_USE_MOCK=false` 而忘设 `VITE_API_BASE` 时，默认值是 `http://localhost:8080/api`（缺 `/v1`），所有请求将 404。

（本文其余命令示例为 POSIX 写法；Windows 下内联环境变量不可用，请改用 `.env.local` 或 `set`。）

### 6.3 路由结构（`App.tsx`）

所有受保护路由包裹 `AuthGuard`（未登录跳转 `/login`）。

```
/login                          → Login（独立页面，无侧边栏；对接真实验证码+登录接口，Mock 兼容）
/                               → DashboardLayout 包裹（AuthGuard 保护）
  ├── /                         → Dashboard（工作台）
  ├── /profile                  → Profile（个人信息）
  ├── /settings                 → Settings（个人设置：当前登录人的偏好）
  ├── /agents                   → AgentList
  ├── /agents/create            → AgentCreate
  ├── /agents/:id               → AgentDetail
  ├── /agents/:id/edit          → AgentCreate（复用）
  ├── /agents/:id/test          → AgentTest（纯硬编码演示页：无 service 调用、无后端路由，展示对话调试 UI）
  ├── /agents/:id/versions      → AgentVersions
  ├── /agents/:id/monitor       → AgentMonitor（纯硬编码演示页，同上）
  ├── /models                   → ModelList
  ├── /models/create            → ModelCreate
  ├── /models/:id/edit          → ModelCreate（复用）
  ├── /models/:id/test          → ModelTest
  ├── /models/providers         → ModelProviders
  ├── /prompts                  → PromptList
  ├── /prompts/create           → PromptCreate
  ├── /prompts/:id/edit         → PromptCreate（复用）
  ├── /prompts/:id/versions     → PromptVersions
  ├── /knowledge                → KnowledgeList
  ├── /knowledge/create         → KnowledgeCreate
  ├── /knowledge/:id            → KnowledgeDetail
  ├── /knowledge/:id/documents  → KnowledgeDocuments
  ├── /knowledge/:id/segments   → KnowledgeSegments
  ├── /knowledge/:id/test       → KnowledgeTest
  ├── /tools                    → ToolList
  ├── /tools/create             → ToolCreate
  ├── /tools/:id                → ToolDetail
  ├── /conversations            → ConversationList（后端未实现，Mock）
  ├── /conversations/:id        → ConversationDetail（Mock）
  ├── /analytics                → AnalyticsUsage（Mock）
  ├── /analytics/costs          → AnalyticsCosts（Mock）
  ├── /analytics/evaluation     → AnalyticsEvaluation（Mock）
  ├── /system/users             → SystemUsers
  ├── /system/roles             → SystemRoles
  ├── /system/permissions       → SystemPermissions
  ├── /system/api-keys          → SystemApiKeys（后端未实现，Mock）
  ├── /system/audit             → SystemAudit（Mock）
  ├── /system/alerts            → SystemAlerts（Mock）
  └── /system/settings          → SystemSettings（系统级设置，全局配置；Mock。注意与上面的个人 `/settings` 不是一回事）
  └── *                        → 兜底页"页面开发中..."（未匹配路由）
```

### 6.4 数据服务层（核心设计：Mock/API 无缝切换）

```
app/src/services/
├── config.ts              # USE_MOCK 开关 + API_BASE
├── agent.ts               # 对外暴露：export const agentService = USE_MOCK ? mock : api
├── auth.ts                # 认证服务（Mock/API 切换，见 §6.6）
├── model.ts / prompt.ts / knowledge.ts / tool.ts
├── conversation.ts / analytics.ts / dashboard.ts / system.ts
├── types/                 # TypeScript类型定义（Mock 时代接口；新页面已改用 API 服务导出类型）
├── mock/                  # Mock实现（带模拟延迟，内存数据操作；mock/data/ 存中文演示数据）
└── api/                   # 真实API实现（调用 apiClient）
    ├── client.ts          # fetch封装（见 §6.5）
    ├── auth.ts            # 对接 /captcha、/auth/login
    └── agent.ts / model.ts / ... 
```

**切换原理**：

```typescript
// services/config.ts
export const USE_MOCK = import.meta.env.VITE_USE_MOCK !== 'false'
export const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8080/api'

// services/agent.ts（每个模块都是这个模式）
export const agentService = USE_MOCK ? mockAgentService : apiAgentService
```

**页面调用方式**（所有页面统一）：

```typescript
import { agentService } from '@/services/agent'
const data = await agentService.getAgentList({ page: 1, pageSize: 20 })
```

### 6.5 API客户端（`services/api/client.ts`）

基于原生 `fetch` 封装的 `ApiClient` 类：

- 支持 `get`、`post`、`put`、`delete`；GET 自动拼接 query params
- 自动解析响应中的 `data` 字段（后端返回 `{"code":200,"message":"success","data":{...}}`，前端拿到的就是 `data` 部分）
- 统一 `Content-Type: application/json`
- **自动注入 `Authorization: Bearer <token>`**（从 localStorage 读取）
- **HTTP 状态 401 自动跳转 `/login`**（注意：后端当前认证失败走 HTTP 200 + 业务码 401，并不会触发此逻辑，见 §7.2）
- 业务错误码（`code !== 200`）自动抛出 `Error`

Token 管理通过 `tokenStorage` 统一操作（localStorage 键：`access_token`；V2 落地后另增权限缓存键 `user_permissions`）：

```typescript
import { tokenStorage } from '@/services/api/client'
tokenStorage.set(token)   // 登录后存储
tokenStorage.get()        // 读取
tokenStorage.remove()     // 退出时清除
```

### 6.6 认证服务（`services/auth.ts`）

统一管理登录/登出/验证码：

```typescript
import { authService } from '@/services/auth'

const captcha = await authService.getCaptcha()   // { key, image }
await authService.login({ username, password, captcha_key, captcha_code })  // 成功自动存 token
authService.logout()                             // 清除 token
authService.isLoggedIn()
```

Mock 模式下：验证码前端自生成（4 位随机字符），登录不校验密码，直接生成 mock token。

### 6.7 主布局与页面模式

**DashboardLayout**（`layouts/DashboardLayout.tsx`）：左侧固定侧边栏（导航菜单 + 系统管理子菜单）、顶部面包屑（按路由自动生成）、右上角用户头像下拉菜单（个人信息/设置/退出，退出调用 `authService.logout()`）、内容区经 `<Outlet />` 渲染子路由。

**页面组件**：位于 `app/src/pages/<module>/`，经 `index.ts` 统一导出。通用模式：`useState` 管理本地状态 → `useEffect` 调 service 加载数据 → Shadcn UI 组件构建界面 → 列表页支持搜索/筛选/分页（通用 `Pagination` 组件）→ 详情页支持编辑、删除确认对话框。

### 6.8 权限控制设计（V2 迭代目标，尚未实现）

**权限拉取与缓存**：

- 登录成功后（`authService.login` 内部或紧随其后）调用 `GET /api/v1/auth/permissions`，结果存入 localStorage（键：`user_permissions`）。
- 新增前端工具模块 `app/src/services/permission.ts`：

```typescript
export const permissionStore = {
  get(): string[]            // 读取缓存的权限编码
  has(code: string): boolean // 是否拥有权限（超管恒为 true）
  set(perms: string[]): void
  clear(): void              // 退出登录时清除
}
```

- 刷新页面不重新拉取（沿用 localStorage 缓存）；退出登录清除；管理员改动权限后，用户重新登录即生效（本期接受此延迟）。

**菜单级过滤（DashboardLayout）**——侧边栏导航项增加 `permission` 字段，渲染时过滤：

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

**按钮级控制**：各列表/详情页的"新建 / 编辑 / 删除 / 发布 / 回滚 / 启停 / 测试"按钮，用 `permissionStore.has('xxx')` 决定渲染与否（**隐藏而非禁用**，保持现有视觉风格）。涉及页面：Agent（List/Create/Detail/Versions）、Knowledge（List/Create/Detail/Documents/Segments/Test）、Prompt（List/Create/Versions）、Tool（List/Create/Detail）、Model、Provider、System Users/Roles/Permissions。

**Mock 模式**（`VITE_USE_MOCK=true`）下 `permissionStore` 返回全部权限，行为与现状一致。

**错误处理**：`apiClient.handleResponse` 识别业务码 `403`：抛出 `Error('无权限执行该操作')`，页面沿用现有 toast/提示展示。注意：后端 403 走 HTTP 200 + 业务码（BizException 约定），**不会**触发前端现有的 HTTP-401 跳登录逻辑；两条路径互不干扰。

前端不做路由守卫级别的 403 页面（直接 URL 访问仍由后端拒绝兜底）。

**安全边界说明**：`permissionStore` 缓存在浏览器 localStorage，可被人为篡改，它只用于界面体验（少展示无权限入口）；**真正的安全边界始终在接口的 `require_permission` 校验**。同理，AuthGuard 仅检查本地 token 是否存在，不校验其有效性。

### 6.9 前端类型定义速查（两套并存）

前端类型分两层，**新页面一律用 api 层类型**，Mock 层类型只服务 Mock 与旧页面：

**① 真实 API 类型**（`services/api/<module>.ts` 导出，字段 snake_case，镜像后端 Pydantic `Read` Schema）：

| 模块 | 主要类型 | 关键字段 |
|------|---------|---------|
| Agent | `AgentRead`、`AgentVersionRead`、`PageResult<T>` | id, name, type, status, `model_id`, config, `success_rate`, `call_count_7d`, version, `created_by`；版本：`agent_id`, changelog, `is_current`, `published_by` |
| 知识库 | `KnowledgeBaseRead`、`DocumentRead`、`SegmentRead`、`KnowledgeBaseConfig`、`RetrievalTestResult` | 含分段策略/检索策略字段；文档含 `minio_path` |
| 工具 | `ToolRead` | id, name, type, status, `call_count_7d`, `success_rate`, `avg_latency` |
| 系统 | `services/system.ts` 导出真实后端 User/Role/Permission | 对应用户/角色/权限 CRUD |

**② Mock 时代类型**（`services/types/<module>.ts`，字段 camelCase；`common.ts` 定义 `ApiResponse<T>`、`PaginatedResponse<T>`、`PaginationParams` 等）：

| 文件 | 主要类型 |
|------|---------|
| `types/agent.ts` | `Agent`、`AgentConfig`（model/prompt/rag/tools/advanced）、`AgentVersion`、`AgentStats` |
| `types/model.ts` | `Model`、`ModelProvider`、`ModelCapability` |
| `types/prompt.ts` | `Prompt`、`PromptVariable`、`PromptVersion` |
| `types/knowledge.ts` | `KnowledgeBase`、`Document`、`Segment`、`RetrievalResult` |
| `types/tool.ts` | `Tool`、`ToolDetail`、`HttpApiConfig`、`FunctionDefinition` |
| `types/conversation.ts` | `Conversation`、`ConversationTurn`、`TurnTrace`（对应 UI 设计，后端无实现） |
| `types/analytics.ts` | `AnalyticsOverview`、`DailyStats`、`CostAnalysis`、`Evaluation`（后端无实现） |
| `types/dashboard.ts` | `DashboardStats`、`TrendData`、`AgentRanking`、`Alert` |
| `types/system.ts` | `User`、`Role`、`Permission`、`ApiKey`、`AuditLog`、`AlertRule`、`ActiveAlert`、`SystemAlert`、`SystemSettings`（ApiKey/审计/告警/设置对应后端未实现部分） |

> `AgentConfig` 的四个子块（model 模型参数 / prompt 系统提示词 / rag 检索配置 / tools 工具列表 / advanced 欢迎语·建议问题·超时）是 Agent 创建页表单的数据结构，后端以 JSON 存于 `agents.config`，版本发布时整体快照进 `agent_versions.config`。
> 对话类、统计类、ApiKey/审计/告警/系统设置这些类型是**前端 UI 设计的既定结构**，后端尚无对应实现（§1.3），智能助手与系统扩展迭代时作为后端建模参考。

---

## 七、前后端接口契约

### 7.1 统一响应格式

```json
{ "code": 200, "message": "success", "data": { ... } }
```

分页响应：

```json
{
  "code": 200,
  "message": "success",
  "data": { "items": [...], "total": 100, "page": 1, "page_size": 10 }
}
```

分页参数由 `PageParams`（`src/core/deps.py`）解析：`page`（默认 1）、`page_size`（默认 **10**，上限 100）、`keyword`。`PageResult` 的字段默认值 20 仅是 Pydantic 模型默认，实际响应中的 `page_size` 等于请求传入值（默认 10）。

前端 `apiClient` 自动提取 `response.data`，页面拿到的即 `data` 部分。

> 注：真实后端分页契约为本节约定（`data` 内含 `items/total/page/page_size`），前端各模块 `api/*.ts` 类型与之一致。Mock 层的 `PaginatedResponse<T>`（`{data, total, page, pageSize}`）是简化版，由各 Mock 服务自行适配页面预期形状。页面代码统一从各 service 模块导入类型与数据，不直接依赖两套形状的差异。

### 7.2 业务码约定

| 场景 | HTTP | 业务码 |
|------|------|--------|
| 成功 | 200 | 200 |
| 一般业务错误（如验证码过期） | 200 | 自定义（如 10001） |
| 未登录 / token 无效 / 过期 | 200 | 401（`BizException`） |
| 已登录无权限（V2 新增） | 200 | 403 → 前端弹提示，不跳登录 |

**登录失效路径（现状缺口，V2 实现时必须处理）**：后端 `get_current_user` 校验失败抛 `BizException(401)`，经全局异常处理器返回 **HTTP 200 + 业务码 401**；而前端 `apiClient` 目前只在 **HTTP 状态 401** 时清 token 并跳转 `/login`，业务码 401 只会作为普通错误抛出（弹提示，不跳登录）。两条路径需要对齐，实现时二选一（或都做）：

- 方案 A：后端认证失败改抛 HTTP 401（`HTTPException`），复用前端现有的 HTTP-401 跳登录逻辑；
- 方案 B：前端 `handleResponse` 识别业务码 401，同样清 token 跳 `/login`。

V2 草案写的"code=401 → 前端清 token 跳登录页"在现状下并不成立，需在实现时按上述任一方案补齐。

（V1 的 `ApiResponse` 类型中 `code: 0` 表示成功的写法为 Mock 时代遗留，前端 `handleResponse` 同时接受 `code` 为 0 或 200；真实后端统一 `code: 200`。）

### 7.3 已联通的前端 ↔ 后端接口对应（登录 + 系统管理）

| 功能 | 前端调用 | 后端接口 |
|------|---------|---------|
| 获取验证码 | `authService.getCaptcha()` | `GET /api/v1/captcha` |
| 用户登录 | `authService.login(...)` | `POST /api/v1/auth/login` |
| 用户列表（分页搜索） | `apiSystemService.getUsers(...)` | `GET /api/v1/users/search` |
| 创建/删除用户 | `apiSystemService.createUser / deleteUser` | `POST /api/v1/users`、`DELETE /api/v1/users/{id}` |
| 分配用户角色 | `apiSystemService.assignUserRoles(...)` | `PUT /api/v1/users/{id}/roles` |
| 角色 CRUD | `apiSystemService.getRoles / createRole / updateRole / deleteRole` | `GET /api/v1/roles/`、`POST/PUT/DELETE /api/v1/roles...` |
| 分配角色权限 | `apiSystemService.assignRolePermissions(...)` | `PUT /api/v1/roles/{id}/permissions` |
| 权限 CRUD | `apiSystemService.getPermissions / createPermission / updatePermission / deletePermission` | `GET /api/v1/permissions/` 等 |

业务模块（Agent/模型/Prompt/知识库/工具）接口对应见 §5.6 映射表。

---

## 八、开发约定与规范

### 8.1 后端：新增业务模块标准步骤

1. 在 `src/modules/` 下创建模块目录
2. `model.py`（继承 `BaseModel`）
3. `schema.py`（Pydantic: XxxCreate, XxxUpdate, XxxRead）
4. `repository.py`（继承 `BaseRepository[Model]`，定义 `SEARCH_FIELDS`）
5. `service.py`（注入 Repository，实现业务逻辑）
6. `api.py`（定义路由，`Depends` 注入 Service；业务路由挂 `Depends(require_permission("模块:操作"))`）
7. `src/main.py` 注册路由：`app.include_router(router, prefix="/api/v1")`
8. `alembic/env.py`（及 `init_data.py`）导入新模型
9. `alembic revision --autogenerate -m "xxx"` + `alembic upgrade head`

**代码风格**：PEP 8 / PEP 257；必须使用类型提示（Pydantic v2、SQLAlchemy 2.0 类型化）；依赖注入经 `Depends`；业务异常统一 `BizException(code, message)`。

### 8.2 前端：新增页面 / 新增服务标准步骤

新增页面：`pages/<module>/` 建组件 → `index.ts` 导出 → `App.tsx` 加路由 → `DashboardLayout.tsx` 加菜单项（如需要，带 `permission` 字段）。

新增服务：`services/types/<module>.ts` 定义类型 → `services/mock/<module>.ts` Mock 实现 → `services/api/<module>.ts` API 实现 → `services/<module>.ts` 做 Mock/API 切换导出。

**命名**：页面组件 PascalCase（单文件一组件）；服务/类型文件 camelCase。路径别名 `@/` → `app/src/`。

**Lint/类型**：ESLint 扁平配置（`eslint.config.js`：js.configs.recommended + teslint recommended + react-hooks + react-refresh）；TS 严格模式（`strict`、`noUnusedLocals`、`noUnusedParameters`）。

### 8.3 提交与 PR 规范

- 提交为单行中文摘要（如"知识库文件上传完成"）；分支命名 `Feat_xxx`。
- 产物入库统一走项目级命令 `rongchuang-review-commit-push`（双子智能体并行审核 → 本地提交 → 推送 GitHub）。

---

## 九、环境搭建与常用命令

### 9.1 后端

```bash
# 1. Python 环境（任选其一）
#    a) conda：
conda create -n rongchuang python=3.13
conda activate rongchuang
#    b) Windows 原生 venv（start.bat 采用此方式，Python 3.10+ 均可）：
python -m venv .venv && .venv\Scripts\activate

# 2. 安装依赖
pip install -r requirements.txt

# 3. 配置环境变量
cp .env.example .env
# 本地默认 SQLite + fakeredis，无需任何外部服务

# 4. 初始化数据库
python bootstrap_db.py     # 建库 + 灌演示数据（幂等，损坏时备份重建）
python init_data.py        # 仅灌演示数据

# 5. 启动
uvicorn src.main:app --port 8080 --reload
```

### 9.2 前端

```bash
cd app
npm install
npm run dev    # 读取 .env.local；本机执行策略禁 npm.ps1 时用 npm.cmd run dev
```

### 9.3 `start.bat` 实际做了什么

`start.bat` 是面向 Windows 的一键脚本，不依赖 conda，流程为：

1. 探测系统 Python（`python` 或 `py -3`），基于它创建（或验活、损坏时重建）项目本地 `.venv`
2. 检查后端依赖是否可导入，缺失时自动 `pip install -r requirements.txt`（失败时提示可切国内镜像源）
3. 运行 `python bootstrap_db.py`（建库 + 迁移 + 演示数据，幂等）
4. 若 `app/node_modules` 不存在则自动 `npm.cmd install`
5. 分别在独立命令行窗口启动后端（`uvicorn src.main:app --host 127.0.0.1 --port 8080`）与前端（`npm.cmd run dev`），端口已占用则跳过该项；随后用 `wait_ready.py` 探测就绪并打开浏览器

**为什么必须 GBK 编码 + CRLF**：脚本内含中文提示文本，CMD 按系统代码页（中文 Windows 为 GBK/936）解析批处理文件；若按 UTF-8 保存，中文会乱码并可能破坏解析。修改它须用能保留编码的方式（如 Python 以 `encoding='gbk', newline=''` 读写）。

### 9.4 常用命令

| 任务 | 命令 |
|------|------|
| 一键启动（前后端+数据库） | `start.bat`（保持 GBK+CRLF 编码） |
| 运行后端测试 | `pytest` |
| 运行单个测试 | `pytest test/test_jwt.py::test_encode_jwt` |
| 前端构建 / 检查 | `cd app && npm run build` / `npm run lint` |
| 生成 / 应用迁移 | `alembic revision --autogenerate -m "msg"` / `alembic upgrade head` |
| 启动可选基础设施（MySQL/Redis/MinIO） | `docker compose -f docker/docker-compose.yaml up -d` |

### 9.5 健康检查

- 后端：`GET http://localhost:8080/health`
- 前端：浏览器访问 `http://localhost:5173`

### 9.6 演示账号

| 账号 | 密码 | 角色 | 状态 |
|------|------|------|------|
| admin | 123456 | admin（is_superuser=True） | **当前唯一可用**账号（init_data 已创建） |
| operator | 123456 | operator | 本期 G7 才创建；当前库中登录会失败 |
| viewer | 123456 | viewer | 本期 G7 才创建；当前库中登录会失败 |

---

## 十、关键依赖清单

### 后端（Python）

| 包 | 用途 |
|---|---|
| fastapi / uvicorn | Web框架 / ASGI服务器 |
| sqlalchemy / aiosqlite / asyncmy | 异步ORM / SQLite驱动 / MySQL驱动 |
| alembic | 数据库迁移 |
| pydantic / pydantic-settings | 数据校验 / 配置管理 |
| redis / fakeredis | 缓存客户端（本地默认 fakeredis） |
| minio | 对象存储客户端（知识库文件上传） |
| PyJWT | JWT编解码 |
| bcrypt | 密码加密 |
| captcha + pillow | 图片验证码生成 |
| python-multipart | 表单/文件上传解析（知识库文档 `UploadFile` 必需） |
| loguru | 日志 |
| pytest + pytest-asyncio | 测试 |

### 前端（Node.js）

| 包 | 用途 |
|---|---|
| react / react-dom / react-router-dom | UI框架 / 路由 |
| @radix-ui/* | 无样式UI原语（Shadcn底层） |
| tailwindcss | 原子CSS |
| lucide-react | 图标库 |
| class-variance-authority + clsx + tailwind-merge | 样式工具 |
| vite / typescript | 构建工具 / 类型系统 |
| eslint + typescript-eslint + react-hooks/react-refresh | 代码检查 |

---

## 十一、本期非目标与迭代预留

### 11.1 本期不做（V2 非目标）

| # | 非目标 | 说明 |
|---|--------|------|
| N1 | 智能助手模块 | 对话式 Agent 使用能力，后续迭代实现（见 §11.2） |
| N2 | 数据级权限隔离 | "只能操作自己创建的 Agent"这类按资源归属的过滤 |
| N3 | 临时授权 / 审批流 | 权限申请、限时授权等 |
| N4 | 权限变更实时推送 | 管理员改权限后强制在线用户重新拉取（重登生效） |
| N5 | 前端路由级硬拦截 | 前端仅做菜单/按钮过滤，不做路由守卫级 403 页面 |

对话日志、数据统计、系统管理扩展（API Key/审计/告警/系统配置）后端接口本就未实现（前端 Mock 页面），本期不接权限、不排期实现。

### 11.2 后续迭代预留：智能助手模块（仅立项说明）

**一句话定义**：智能助手是平台的对话式 Agent 使用入口——用户与已发布 Agent 直接对话，运行时完成 Prompt 组装、工具调用、RAG 检索注入与流式应答。

**届时拟覆盖**：Agent 运行时/对话执行引擎（LLM 调用编排）；对话 API（会话、消息、流式 SSE）与对话日志、链路 Trace；工具调用编排、知识库检索注入；智能助手自身权限点（预留命名空间 `assistant:*`，如 `assistant:chat`、`assistant:manage`）。

**本期已就绪的锚点**：权限体系落地后 `assistant:*` 编码直接增量注册，不需重构；对话日志前端页面（`/conversations`）已存在，届时接真实数据；本期不做对话类接口，不占用对话权限设计。

---

## 十二、设计决策与审查要点

以下决定由分析/整合阶段代为做出，供审查时重点核对：

1. **粒度**：接口级 + 菜单/按钮级；数据级隔离推迟后续迭代。
2. **403 走 BizException（HTTP 200 + code 403）**：沿用项目现有约定，而非 HTTP 403 状态码。代价是偏离 REST 惯例（HTTP 客户端/网关无法按状态码识别业务失败），换来前端统一处理路径；若要真正的 HTTP 403，需同时改前端 `handleResponse`，审查时表态。
3. **权限编码合并**：`start/stop` 共用 `agent:run`；`enable/disable` 共用 `tool:enable`；**例外**：Agent 版本历史单列 `agent:version`（ viewer 可读版本但不能读 Agent 详情之外的场景需要独立授予，与 Prompt 的"版本共用 `prompt:read`"不同）。合并原则："一起使用、从不单独授权的动作合并；存在'只给读版本不给其余'需求的，单列"。
4. **超管在 `/auth/permissions` 中返回全量权限**：让前端无需特判。
5. **前端权限缓存在 localStorage、重登才刷新**：接受权限变更延迟（对应 N4）。前端缓存仅为体验层，安全边界在后端接口校验（§6.8）。
6. **对话日志/数据统计/系统其余页面本期不接权限**：这些模块后端接口本就未实现（Mock 页面）。
7. **新增 `viewer` 演示角色**：为验收三档权限差异（原需求未明确要求，可删）。
8. **禁止删除自己的账号**：防呆设计（§5.6 注）。**当前代码未实现**，属本期新增约束。
9. **路由计数修正**：V2 草案写"75 个路由"，按代码实测为 **76** 条（角色模块 7 条），本文档已统一为 76；本期新增 `/auth/permissions` 后将达 77。
10. **401 路径缺口如实记录**（§7.2）：V2 草案假设"code=401 → 前端跳登录页"，实测前后端该路径未对齐（后端 HTTP 200 + 业务码 401，前端只响应 HTTP 401）。本文档给出两个补齐方案供实现时选定，而非沿用错误假设。
11. **viewer 可见系统三件套（只读）**：沿用 V2 清单，viewer 可枚举全站用户列表。理由：演示角色、只读无破坏面。**替代方案**（审查可选）：从 viewer 移除 `system:user:list`，只留角色/权限列表，使"只读访客"不暴露用户名单。另：`knowledge:document:read` 为本文补授（V2 清单没有它，viewer 打开知识库详情的文档 Tab 会 403），撤销补授则 viewer 看不到文档列表。
12. **operator 权限裁定**：V2 原文"全部业务模块权限"与其验收清单"operator 删除 Agent 返回 403"矛盾。本文裁定**不含 `agent:delete`**（以验收为准）；若希望 operator 可删 Agent，需同步改 §5.7 与 §5.10。
13. **演示账号现状**：今天 `init_data.py` 只创建 **admin** 一个账号（2 角色、12 条旧权限）；operator/viewer 账号与新角色是本期 G7 的交付内容。§9.6 表已按"当前/本期"区分，照表现登录 operator/viewer 在实现前会失败。

### 12.1 实现留给工程师的自由度

以下不由本文档指定，实现者自行决定（只要行为符合对应章节）：

- `require_permission` 内部实现细节（是否缓存权限集合、`selectinload` 写法等）——符合 §5.4 行为即可
- 前端 `permissionStore` 的具体存储结构（JSON 数组 / Set）——符合 §6.8 接口即可
- 测试文件划分方式（§5.10 只约定覆盖点）
- 403 在前端 toast 的具体样式
- `init_data.py` 重建旧权限数据的具体手段（清空重灌 / 检测到通配码即提示 / 自动迁移）——保持幂等即可（§5.9）

---

## 十三、仓库文档索引

本文档是全量基线；下表列出仓库中其余文档，供需要细节时下钻（**本文档自身可独立阅读，不依赖它们**）。

### 13.1 需求与说明书（`docs/`）

| 文件 | 内容 |
|------|------|
| `docs/prd/PROJECT_SPEC_V3.md` | **本文档**：全量说明书 + V2 授权迭代需求 |
| `docs/prd/PROJECT_SPEC_V2.md` | V2 增量 PRD（历史，已被本文档吸收） |
| `docs/PROJECT_SPEC'_V1.md` | V1 全量说明书（历史，2026-03 状态；文件名含撇号，命令行引用需加引号） |

### 13.2 前端详细设计（`app/docs/`）

| 文件 | 内容 |
|------|------|
| `00-架构总览.md` | 系统架构、路由、技术栈、数据服务层设计、开发约定 |
| `01-工作台.md` | Dashboard 数据大盘设计 |
| `02-Agent管理.md` | Agent 全生命周期管理设计 |
| `03-模型管理.md` | 模型和供应商管理设计 |
| `04-Prompt管理.md` | Prompt 工程化管理设计 |
| `05-知识库管理.md` | RAG 知识库全流程设计 |
| `06-工具管理.md` | 工具注册和编排设计 |
| `07-对话日志.md` | 对话记录和链路追踪设计（前端 Mock 设计，后端未实现） |
| `08-数据统计.md` | 用量、费用、效果评估设计（前端 Mock 设计，后端未实现） |
| `09-系统管理.md` | 用户、角色、安全、审计设计 |
| `10-API接口规范.md` | 完整接口定义、Mock 层设计、切换方案 |
| `知识库文档管理使用指南.md`、`布局设计说明.md`、`账户功能说明.md`、`删除确认对话框更新说明.md` | 专题补充 |

### 13.3 实施计划书（`docs/design/plans/`）

V2 授权迭代已拆为可执行的工程计划书（实现时按此顺序推进）：

| 文件 | 内容 |
|------|------|
| `README-plan.md` | 计划书总览与执行顺序 |
| `overview-plan.md` | 迭代总体方案、跨模块约定 |
| `permission-core-plan.md` | `require_permission` 依赖工厂与核心校验 |
| `permission-data-plan.md` | 权限编码数据重建、角色映射、演示账号 |
| `api-permission-wiring-plan.md` | 73 条业务路由逐条挂权限依赖 |
| `frontend-permission-foundation-plan.md` | 前端 `permissionStore` 与权限拉取 |
| `frontend-menu-guard-plan.md` | 侧边栏菜单过滤 |
| `frontend-button-controls-plan.md` | 按钮级隐藏 |

> 计划书与本文档若有冲突，以本文档的需求裁定（§12）为准，并回头修订计划书。

### 13.4 UI 原型与接口描述

| 文件 | 内容 |
|------|------|
| `docs/ui/v1_dashboard.html` … `v9_system.html` | 静态 UI 原型（9 页，视觉体系：侧边栏 240px、原色 `#2C3E50`、强调 `#EFA47F`） |
| `docs/ui/RongchuangAgentPrototype.json` | 原型结构化描述 |
| `docs/openapi.json` | 后端 OpenAPI 接口描述快照 |
| `docs/全模块更新后crud.json` | CRUD 接口清单快照 |

> 视觉分歧提示：上述原型用 `#2C3E50` 深蓝灰侧边栏 + `#EFA47F` 暖金强调；**已实现的 React 前端**用白底 `w-64` 侧边栏 + `blue-500` 强调。本期不统一这套分歧（不在迭代范围内）。

---

## 十四、变更记录

| 日期 | 版本 | 变更 |
|------|------|------|
| 2026-12-18 | **V3.0（本文档）** | 整合 V1（全量说明书）与 V2（RBAC 授权 PRD）为自包含全量基线；核实并修正事实：路由总数 76（V2 写 75）、当前仅 2 处挂登录校验、init_data 现状 2 角色/12 旧权限/仅 admin 账号、前端 `.env.local` 已默认连真实后端（`/api/v1`）；补全 V1 缺失的 15 张 ORM 表清单、MinIO/测试目录等结构信息；V2 的授权设计（§5、§6.8）作为待实现需求保留并明确标注状态；新增 §7.2 记录 401 前后端路径缺口及两个补齐方案；经读者测试与双路审核修订：补术语（RBAC/RAG/JWT/AuthGuard/PageParams）、§9.3 start.bat 行为与编码原因、§4.7 完整配置项与硬编码清单、operator/viewer 权限精确清单与矛盾裁定（§12 第 11/12 条）、Mock 开关大小写与 API_BASE 缺 `/v1` 两个陷阱、Agent Test/Monitor 页数据来源、修正前端路由清单（`/prompts/:id/edit`、`/models/*` 四页、`*` 兜底）、§7.1 分页默认 `page_size=10`、§10 补 `python-multipart`、§6.9 恢复 V1 前端类型清单并区分 api/mock 两套、§13 扩为全仓库文档索引（含 `docs/design/plans/` 8 份计划书）、§12.1 保留 V2"实现自由度"一节 |
| 2026-12-17 | V2.0-draft | 创建 PROJECT_SPEC_V2.md：V2 范围 = RBAC 授权补全；智能助手推迟 |
| 2026-03-20 | V1 | 业务模块页面全面对接新 API 类型（snake_case、版本回滚、工具测试）；知识库管理完整功能（MinIO + 配置 + 分段预览） |
| 2026-03-19 | V1 | 前端对接真实后端（认证 + 系统管理：client 重写、AuthGuard、登录/用户/角色/权限页面）；用户/角色/权限分页 + 权限管理完整页面 |
| 更早 | V1 | 后端 RBAC 模块、业务模块五件套与 76 条路由、前端全部页面 UI + Mock |
