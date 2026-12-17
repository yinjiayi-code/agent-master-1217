# V2 RBAC 授权补全 概要设计计划书

> **For agentic workers:** 本文件是概要设计（只读文档，不直接产生代码），是其余 6 份模块计划书的输入。执行任何模块计划书时，必须同时携带本文件与 `docs/prd/PROJECT_SPEC_V2.md`。步骤使用 `- [ ]` 复选框语法。

**Goal：** 把平台的 RBAC 从"数据表齐全但无人消费"升级为"真正生效的访问控制"——后端对全部 73 个业务路由强制权限校验，前端按当前用户权限渲染菜单与按钮，越权一律返回业务码 403。

**Architecture：** 沿用既有前后端分离架构（不是单体）。后端 FastAPI 在每个业务路由上挂 `Depends(require_permission(code))`，依赖链 `require_permission → get_current_user → get_db`，权限集合每请求实时从数据库聚合，不写进 JWT、不做登录快照。前端在既有登录门 `AuthGuard` 之后新增权限数据层：登录成功即拉取 `GET /api/v1/auth/permissions` 并缓存到 localStorage，菜单与按钮通过同一个 `permissionStore` 判定可见性；前端不做路由级硬拦截（PRD N5），直达 URL 由后端 403 兜底。三表模型 `User —user_roles— Role —role_permissions— Permission` 不变，无 schema 迁移、无新 alembic 版本。

**Tech Stack：** 后端 Python 3.13 / FastAPI 0.135.1 / SQLAlchemy 2.0.48 async（aiosqlite 2.2.1）/ Pydantic 2.12.5 / PyJWT 2.12.1 / fakeredis 2.39.0 / pytest 9.0.2 + pytest-asyncio 1.3.0 + httpx 0.28.1；前端 React 19.2 + TypeScript 5.9（strict）+ Vite 7.2.4 + react-router-dom 7.13 + Tailwind 4.1 + shadcn/Radix。

**Spec：** `docs/prd/PROJECT_SPEC_V2.md`（V2.0-draft）。

---

## 1. 概要设计

### 1.1 架构总览

```mermaid
graph TB
    subgraph FE["前端 React SPA（PC, app/）"]
        LOGIN["Login 页"] --> AUTHSVC["authService.login()<br/>token 存储现状保持"]
        AUTHSVC --> PERMFETCH["GET /auth/permissions<br/>登录成功后一次拉取"]
        PERMFETCH --> STORE["permissionStore<br/>localStorage: user_permissions"]
        STORE --> MENU["DashboardLayout 菜单<br/>无权限整项不渲染"]
        STORE --> BTN["Authorized / usePermission<br/>无权限按钮不渲染"]
        CLIENT["apiClient.handleResponse<br/>业务码401→清token跳登录<br/>业务码403→toast 停留本页"]
    end
    subgraph BE["后端 FastAPI（src/, /api/v1）"]
        RP["require_permission(code)<br/>src/core/deps.py 新增"] --> CU["get_current_user<br/>登录态 现状保持"]
        RP --> AGG["get_user_permission_codes(db, user_id)<br/>每请求显式 join 聚合"]
        CU --> DB[("users / user_roles /<br/>roles / role_permissions /<br/>permissions 五表不变")]
        AGG --> DB
        RP -->|缺权限| BIZ["BizException(code=403)<br/>HTTP 200 + {code:403}"]
        ROUTES["11 个模块 api.py<br/>73 个业务路由挂接"] --> RP
        AUTHAPI["GET /auth/permissions<br/>src/modules/auth/api.py 新增"] --> AGG
    end
    MENU -.->|Bearer| ROUTES
    BTN -.->|Bearer| ROUTES
    CLIENT -.->|Bearer| ROUTES
```

### 1.2 强制点（双层防线）

| 层 | 位置 | 行为 | 性质 |
|----|------|------|------|
| 后端接口 | `require_permissions` 挂到每个业务路由的 `dependencies`（需要当前用户的接口用返回值注入） | 未登录 → 业务码 401；越权 → 业务码 403；`is_superuser` 绕过 | **唯一安全边界** |
| 前端菜单 | `DashboardLayout` 两个菜单数组的 `permission` 字段 + 渲染前过滤 | 所需编码缺失 → 整项不渲染；系统子项全隐则连分组标题一起隐 | 体验优化 |
| 前端按钮 | `<Authorized code=...>` 包裹写操作按钮 | 编码缺失 → 不渲染（**不是置灰**） | 体验优化 |
| 前端登录门 | `AuthGuard`（现状保持）+ token `exp` 校验 | token 缺失或过期 → `<Navigate to="/login" />` | 体验优化 |

本期**不做**前端路由级 403 页面（PRD N5）：viewer 直接输入 `/agents/create` 仍能打开外壳，但保存动作会被后端 403 拒绝并 toast。这条边界在 UI 设计 §3.4 里落成具体表现。

### 1.3 模块划分（计划书地图）

| 模块 | 计划书 | 交付物 | 明确不做 |
|------|--------|--------|----------|
| 权限内核 | permission-core-plan.md | 权限目录常量 `PERMISSION_CATALOG`、`get_user_permission_codes`、`require_permission`、`GET /auth/permissions`、`test/conftest.py` 测试基建、既有 3 个红灯测试修复 | 不挂任何业务路由 |
| 权限数据 | permission-data-plan.md | `init_data.py` 的 `PERM_DEFS`(56)/`ROLE_DEFS`(3)/角色权限映射重写、3 个演示账号、`--force-auth` 重建入口、`bootstrap_db.py` 陈旧种子检测与提示 | 不改业务演示数据（providers/models/prompts/knowledge/tools/agents 的 seed 逻辑） |
| 接口挂接 | api-permission-wiring-plan.md | 72 个业务路由按其「权限映射总表」挂权限、`DELETE /users/{user_id}` 禁止自删、6 个模块的三账号矩阵测试 + 1 个路由全覆盖守护测试 | 不改 service/repository 的业务逻辑（`UserService.delete_user` 签名除外） |
| 前端基础 | frontend-permission-foundation-plan.md | `permissions-catalog.ts`、`permissionStore`、`usePermission`/`Authorized`、登录拉取与登出清理、apiClient 业务码 401/403 | 不改菜单、不改按钮 |
| 前端菜单 | frontend-menu-guard-plan.md | 菜单权限字段与渲染过滤、面包屑同步、系统分组自动展开/全隐时隐藏、挂载时补拉权限 | 不改按钮（`isLoggedIn` 的过期感知在 foundation Task 6） |
| 前端按钮 | frontend-button-controls-plan.md | 24 个页面共 41 处写操作按钮的权限挂接（逐页逐按钮清单见其「挂接点总清单」） | 不改菜单、不改路由 |

**执行顺序**：`1 permission-core → (2 permission-data ∥ 3 api-permission-wiring) → 4 frontend-permission-foundation → (5 frontend-menu-guard ∥ 6 frontend-button-controls)`，依赖图与总验收见 [README-plan.md](README-plan.md) §二。跨计划书只共享本文 §7 的契约，无其它耦合。

### 1.4 为什么是这个形状（关键取舍）

| 选择 | 理由 | 被否掉的替代 |
|------|------|---------------|
| 授权发生在 API 层的 `Depends`，逐路由声明 | 与项目既有 `Depends` 风格一致（`get_current_user`/`PageParams`/`get_x_service` 已是这个模式），权限与路由同处一地、可审计 | 全局 `Middleware` 解析 URL→权限：需要维护 URL 与权限的第二套映射，且与 FastAPI 依赖图脱节（PRD G2 明确要求依赖工厂） |
| 权限每请求实时聚合 | 无缓存失效问题；改权限后下一次请求即生效；与"JWT 30 分钟、无 refresh token"的现状匹配 | 把权限塞进 JWT：token 里已有 `sub/username/email`（`src/modules/auth/service.py:46`），塞权限会让 token 膨胀且改权限必须等 token 过期才生效 |
| Redis 权限缓存不做 | 72 个业务接口都是管理后台低频操作，每次多 1 个 SELECT 可接受；缓存会引入 N4（变更推送）类问题 | `fakeredis` 缓存 + 失效钩子：本期无收益，且 `src/infra/redis_cache.py` 目前没有任何消费方 |
| 权限编码字符串单一来源 = `permissions.code` | 不加 `module`/`parent_id` 列：模块归属从前缀解析即可（`code.split(':')[0]`），避免新迁移 | 权限树 / `Permission.module` 列：需要 alembic 新版本，PRD §7 明确本期无迁移 |
| 403 走 `BizException` → HTTP 200 + `code:403` | 项目既有约定（`src/core/exceptions.py:27-32` 的 handler 恒返回 `status_code=200`）；改 HTTP 状态会连带前端 `res.ok` 判定链与 `LoggingMiddleware` 日志口径 | 真 HTTP 403：需同时改 `exceptions.py` 与 `apiClient.handleResponse`，属跨栈破坏性改动（PRD §11.2 已把表态权交给人，见 D-02） |

---

## 2. 架构设计（前后端分离的边界）

### 2.1 部署与进程边界（本期不变）

| 项 | 事实 |
|----|------|
| 前端 | `app/` React 19 SPA，Vite dev server `:5173`；`app/.env.local`：`VITE_USE_MOCK=false`、`VITE_API_BASE=http://localhost:8080/api/v1`。无移动端、无小程序（用户已确认） |
| 后端 | `src/` FastAPI，uvicorn `:8080`，全部路由前缀 `/api/v1`（`src/main.py:74-85`）；`GET /health` 在前缀外 |
| 通信 | 唯一通道 = HTTP JSON（`Authorization: Bearer <JWT>`）。前端不直连数据库、不 import 后端代码 |
| CORS | `allow_origins=["http://localhost:3000","http://localhost:5173"]`（`src/main.py:63`），本期不改 |
| 数据 | `DATABASE_URL` 在 `src/core/config.py:33-36` 硬编码 `sqlite+aiosqlite:///./rongchuang.db`；缓存为 fakeredis（本期不消费） |

### 2.2 一次受保护请求的完整管线

```mermaid
sequenceDiagram
    participant B as 浏览器
    participant MW as LoggingMiddleware / CORS
    participant RT as FastAPI 路由 (dependencies)
    participant RP as require_permission(code)
    participant CU as get_current_user
    participant AG as get_user_permission_codes
    participant SV as Service / Repository
    participant DB as SQLite
    B->>MW: GET /api/v1/agents (Bearer)
    MW->>RT: 记录 --> GET /api/v1/agents
    RT->>RP: 解析 dependencies
    RP->>CU: Depends
    CU->>CU: verify_jwt(token) → payload.sub
    CU->>DB: db.get(User, sub)  (不存在/is_active=False → BizException 401)
    CU-->>RP: User
    RP->>RP: user.is_superuser ? 直接放行
    RP->>AG: 非超管
    AG->>DB: SELECT permissions.code JOIN role_permissions JOIN user_roles WHERE user_id=:id
    AG-->>RP: set[str]
    RP->>RT: 含 code → 放行（返回 User）；不含 → BizException 403
    RT->>SV: 执行业务
    SV->>DB: SELECT/INSERT/UPDATE/DELETE
    SV-->>B: ResponseSchema{code:200, data}
```

拒绝分支的响应恒为 HTTP 200 + `{"code":403,"message":"无权限执行该操作","data":null}`，`LoggingMiddleware` 会记成 `status=200`（用日志验证 403 时要看 body，不是看状态码）。

### 2.3 与既有代码的接缝（不重写、只插入）

| 既有件 | 本期动它的方式 |
|--------|----------------|
| `src/core/deps.py` | 追加 `get_user_permission_codes`、`require_permission`；`get_current_user`、`PageParams` 不动 |
| `src/core/exceptions.py` | 追加 4 个常量（`ERROR_CODE_401/403` 与对应 message）；`BizException` 与两个 handler 不动 |
| 11 个 `src/modules/*/api.py` | 每个路由加 `dependencies=[Depends(require_permission("..."))]`；需要当前用户的 3 个路由改用返回值注入 |
| `src/modules/auth/api.py` | 新增 `GET /permissions`（新 prefix 下无路由遮蔽风险） |
| `src/modules/user/api.py` | 只改 `DELETE /{user_id}`：注入当前用户并传给 `svc.delete_user(user_id, current_user_id)`。**注意**该模块第 47 行的端点函数名就叫 `get_current_user`，已遮蔽从 `deps` import 的同名符号，本期不得在该文件 47 行之后再写 `Depends(get_current_user)`（用 `require_permission(...)` 的返回值，或给 import 起别名） |
| `init_data.py` / `bootstrap_db.py` | 权限种子重写 + 陈旧检测（见 permission-data-plan.md） |
| `app/src/services/api/client.ts` | `handleResponse` 增加业务码 401/403 分支 |
| `app/src/layouts/DashboardLayout.tsx` | 菜单数组加 `permission` 字段 + 过滤 |
| `app/src/App.tsx`、`AuthGuard.tsx` | 不改结构（PRD N5） |

---

## 3. UI 设计（页面与权限可见性）

### 3.1 页面清单与本期改动性质

前端共 38 个页面组件 + `DashboardLayout` + `AuthGuard`，路由 38 叶节点（`app/src/App.tsx`）。本期**不新增页面、不改布局**，只在既有页面做两件事：菜单项加权限字段、写操作按钮包 `Authorized`。

| 模块 | 页面（`app/src/pages/`） | 本期改动 |
|------|--------------------------|----------|
| 根 | Dashboard / Profile / Settings | 无（Dashboard 只受菜单可见性影响） |
| 登录 | Login | 登录成功后追加权限拉取（在 `apiAuthService.login` 内，不在页面内） |
| Agent | List / Create / Detail / Test / Versions / Monitor | List: 新建、启停、删除按钮；Detail: 编辑、启停、删除；Versions: 回滚；Create: 保存 |
| 模型 | List / Create / Test / Providers | List: 添加模型、编辑、删除；Providers: 新增、编辑、删除、测试连接 |
| Prompt | List / Create / Versions | List: 新建、编辑、删除；Create: 保存、发布；Versions: 回滚 |
| 知识库 | List / Create / Detail / Documents / Segments / Test | List: 新建、删除；Create: 保存；Detail: 编辑、配置；Documents: 上传、删除、重试；Segments: 编辑、删除；Test: 执行检索测试 |
| 工具 | List / Create / Detail | List: 新建、启用/禁用、删除、测试；Detail: 编辑、启用/禁用、测试 |
| 对话 | List / Detail | 无（本期未接权限，PRD §6.2） |
| 分析 | Usage / Costs / Evaluation | 无（本期未接权限） |
| 系统 | Users / Roles / Permissions / ApiKeys / Audit / Alerts / Settings | Users: 添加、编辑、分配角色、删除；Roles: 新增、编辑、分配权限、删除；Permissions: 新增、编辑、删除；其余 4 页无 |

### 3.2 菜单级可见性矩阵（PRD §6.2 落地）

| 菜单 | 路径 | 所需权限（admin / operator / viewer 是否可见） |
|------|------|-----------------------------------------------|
| 工作台 | `/` | 任意登录用户（三账号皆可见） |
| Agent管理 | `/agents` | `agent:read`（✔ / ✔ / ✔） |
| 模型管理 | `/models` | `model:read`（✔ / ✔ / ✔） |
| Prompt管理 | `/prompts` | `prompt:read`（✔ / ✔ / ✔） |
| 知识库 | `/knowledge` | `knowledge:read`（✔ / ✔ / ✔） |
| 工具管理 | `/tools` | `tool:read`（✔ / ✔ / ✔） |
| 对话日志 | `/conversations` | 任意登录用户（本期未接权限；真实模式下后端无该模块，页面自身报错） |
| 数据统计 | `/analytics` | 任意登录用户（同上） |
| 系统管理 › 用户管理 | `/system/users` | `system:user:list`（✔ / ✔ / ✔） |
| 系统管理 › 角色管理 | `/system/roles` | `system:role:list`（✔ / ✔ / ✔） |
| 系统管理 › 权限管理 | `/system/permissions` | `system:permission:list`（✔ / ✔ / ✔） |
| 系统管理 › API密钥 / 审计日志 / 告警规则 / 系统配置 | `/system/{api-keys,audit,alerts,settings}` | 任意登录用户（本期未接权限，保持可见） |

三个演示账号的可见菜单数：admin 12、operator 12、viewer 12 —— 本期菜单差异体现在**未来接权限的项**与按钮差异上；为了让菜单过滤本身可被验证，frontend-menu-guard-plan.md 的 Task 2 用"临时撤掉 viewer 的 `knowledge:read` 与 `system:role:list` → 重登 → 对应菜单项消失"这条手工步骤来钉住它。

### 3.3 按钮级可见性

规则：**无权限 → 不渲染**（`return null`），不置灰、不改成禁用样式，保持现有视觉（`Button variant="ghost" size="sm"` + lucide 图标 + `AlertDialog` 确认删除）。代表样式（现状代码，`app/src/pages/model/List.tsx:76-78`）：

```tsx
// 现状：无条件渲染
<Button onClick={() => navigate('/models/create')}><Plus className="mr-2 h-4 w-4" />添加模型</Button>
// V2：包裹一层，编码缺失即不渲染
<Authorized code="model:create"><Button …>添加模型</Button></Authorized>
```

逐页逐按钮的编码清单见 frontend-button-controls-plan.md §4（共 24 个页面、约 40 处挂接点）。

### 3.4 三种越权与失败状态的表现

| 情形 | 用户看到什么 | 由谁保证 |
|------|-------------|----------|
| 未登录访问 `/agents` | `AuthGuard` → `<Navigate to="/login" />`（现状） | AuthGuard（本期加 token 过期判定） |
| token 过期后点"删除" | 后端业务码 401 → apiClient 清 token + `location.href='/login'` | apiClient（foundation Task 5） |
| 已登录但无权限（UI 内点击） | toast/内联提示"无权限执行该操作"，**停留当前页**，菜单与按钮不变 | apiClient（不跳登录） + 该按钮本就应被隐藏 |
| 已登录、直接输入无权限的 URL（如 viewer 输 `/agents/create`） | 页面外壳照常渲染（本期不做 403 页），表单提交后 toast"无权限执行该操作" | 后端 403 兜底（PRD N5） |
| 权限刚被管理员改动 | 当前会话不变；**重新登录**后生效（PRD N4 接受此延迟） | localStorage 缓存语义（foundation Task 3） |

### 3.5 与既有 UI 原型/设计文档的关系

`docs/design/ui/RongchuangAgentDesign.md` 定义的是视觉体系（侧边栏 240px、原色 `#2C3E50`、强调 `#EFA47F`），`docs/ui/v1–v9.html` 是同族的静态原型；而**已实现的前端用的是白底 `w-64` 侧边栏 + `blue-500` 强调**。本期不统一这套视觉分歧（不在 V2 范围），但权限相关的 UI 约定沿用原型文档的两条既有原则：删除按钮红色文本无背景以降低误触；操作按钮在行 hover 时出现——这意味着**隐藏按钮时行宽不得跳动**（button-controls 计划书 Review Focus）。原型文件本身没有权限矩阵页，V2 不新增权限矩阵 UI。

---

## 4. 数据库设计

### 4.1 概念模型（类图，与权限相关的域）

```mermaid
classDiagram
    class User {
        +BigInteger id
        +String username «unique»
        +String email «unique»
        +String hashed_password
        +Boolean is_active
        +Boolean is_superuser «绕过权限检查»
        +DateTime last_login
        +DateTime created_at
        +DateTime updated_at
        +roles() Set~Role~
    }
    class Role {
        +BigInteger id
        +String code «unique»
        +String name
        +String description
        +permissions() Set~Permission~
    }
    class Permission {
        +BigInteger id
        +String code «unique, 模块:操作»
        +String name
        +String description
        +module() String «前缀解析，不落库»
    }
    class UserRole {
        +BigInteger user_id
        +BigInteger role_id
    }
    class RolePermission {
        +BigInteger role_id
        +BigInteger permission_id
    }
    User "1" -- "0..*" UserRole : 分配
    Role "1" -- "0..*" UserRole : 被分配
    Role "1" -- "0..*" RolePermission : 授予
    Permission "1" -- "0..*" RolePermission : 被授予
    User ..> Permission : 有效权限 = 各角色权限并集去重
```

域规则（概念层）：

1. 用户的**有效权限** = 其所有角色的权限编码并集去重；无角色用户权限集为空（除超管）。
2. `Permission.code` 是权限的唯一标识（业务主键），格式固定 `模块:操作`，**禁止通配符**（`agent:*` 一类在 V2 全部废弃）。
3. `is_superuser = True` 的用户绕过全部权限判定，且在 `GET /auth/permissions` 中返回**全量目录**，让前端无需特判。
4. 权限与路由的关系不在库里建模：路由→编码的映射是**代码内常量**（`require_permission("agent:create")` 调用点）+ 文档表（api-permission-wiring §3），数据库不存 URL。
5. 本期不引入：资源归属（"只能改自己创建的 Agent"）、权限有效期、权限申请审批、角色继承、用户直接权限（只经角色）。

### 4.2 物理模型（ER 图）

```mermaid
erDiagram
    users {
        bigint id PK "BigInteger with_variant(Integer, sqlite)"
        varchar_50 username UK "unique index"
        varchar_100 email UK "unique index"
        varchar_255 hashed_password "bcrypt"
        boolean is_active "default True"
        boolean is_superuser "default False"
        datetime last_login "nullable"
        datetime created_at "server_default now"
        datetime updated_at "onupdate now"
    }
    roles {
        bigint id PK
        varchar_100 code UK
        varchar_100 name
        varchar_200 description "nullable"
        datetime created_at
        datetime updated_at
    }
    permissions {
        bigint id PK
        varchar_100 code UK "模块:操作, 最长26字符"
        varchar_100 name
        varchar_200 description "nullable"
        datetime created_at
        datetime updated_at
    }
    user_roles {
        bigint user_id FK "PK, →users.id ON DELETE CASCADE"
        bigint role_id FK "PK, →roles.id ON DELETE CASCADE"
    }
    role_permissions {
        bigint role_id FK "PK, →roles.id ON DELETE CASCADE"
        bigint permission_id FK "PK, →permissions.id ON DELETE CASCADE"
    }
    users ||--o{ user_roles : "拥有角色"
    roles ||--o{ user_roles : "被分配给用户"
    roles ||--o{ role_permissions : "授予权限"
    permissions ||--o{ role_permissions : "被授予"
```

表与迁移现状（实测）：

| 表 | 建立它的迁移 | 本期变更 |
|----|-------------|----------|
| `permissions` | `4b88a7dc3af1 rbac完整模型` | **无 schema 变更**；数据重灌 12 → 56 条 |
| `roles` | 同上 | 无 schema 变更；新增 `viewer` 行 |
| `role_permissions` | 同上 | 无 schema 变更；映射重建（现状 15 行 → admin 56 + operator 37 + viewer 13 = 106 行） |
| `user_roles` | 同上 | 无 schema 变更；现状 3 行 → 3 行（admin/operator/viewer 各一条） |
| `users` | `a634a40121c4` 起，`is_superuser` 由 `b2e3349a95a9` 加入 | 无 schema 变更；演示账号 1 → 3（现库另有 `zhangsan`/`lisi` 手工账号） |
| alembic head | `d858feccac09` | **不新增版本** |

V2 需要新增的只有**数据**，因此 permission-data 计划书的验收点是"种子幂等 + 陈旧可检测"，而不是迁移脚本。

### 4.3 索引与查询形态（为 §2.2 的聚合查询而设）

| 查询 | 现状 | V2 结论 |
|------|------|---------|
| `user_roles WHERE user_id=?` | `user_id` 是复合 PK 首列 → SQLite 可用 | 够用，不加索引 |
| `role_permissions WHERE role_id=?` | 同上 | 够用 |
| 聚合：`permissions JOIN role_permissions JOIN user_roles WHERE user_id=?` | 全走 PK | 每请求 1 次 SELECT（超管 0 次），无需新索引，无需新迁移 |
| `Permission.code` 唯一 | `UniqueConstraint('code')` | 保持；种子重建依赖它做 upsert 判定 |

不加的东西（本期明确排除）：`permissions.module` 列、`permissions.parent_id`、`role_permissions.granted_at/expires_at`、`user_permissions` 直授表、`audit_log` 表。理由见 §1.4 与 PRD §2.2（N2/N3）。

---

## 5. 权限编码全清单（56 条，唯一权威）

格式 `模块:操作`；`name` 是权限管理页面显示用。逐条即 `PERMISSION_CATALOG` 的内容（后端）与 `PERMISSION_CATALOG`（前端镜像），两边必须逐字一致。

| # | code | name |
|---|------|------|
| 1 | `agent:read` | 查看Agent |
| 2 | `agent:create` | 创建Agent |
| 3 | `agent:update` | 编辑Agent |
| 4 | `agent:delete` | 删除Agent |
| 5 | `agent:run` | 启动/停止Agent |
| 6 | `agent:publish` | 发布Agent版本 |
| 7 | `agent:version` | 查看Agent版本历史 |
| 8 | `agent:rollback` | 回滚Agent版本 |
| 9 | `model:read` | 查看模型 |
| 10 | `model:create` | 创建模型 |
| 11 | `model:update` | 编辑模型 |
| 12 | `model:delete` | 删除模型 |
| 13 | `provider:read` | 查看供应商 |
| 14 | `provider:create` | 创建供应商 |
| 15 | `provider:update` | 编辑供应商 |
| 16 | `provider:delete` | 删除供应商 |
| 17 | `provider:test` | 测试供应商连接 |
| 18 | `prompt:read` | 查看Prompt |
| 19 | `prompt:create` | 创建Prompt |
| 20 | `prompt:update` | 编辑Prompt |
| 21 | `prompt:delete` | 删除Prompt |
| 22 | `prompt:publish` | 发布Prompt版本 |
| 23 | `prompt:rollback` | 回滚Prompt版本 |
| 24 | `knowledge:read` | 查看知识库 |
| 25 | `knowledge:create` | 创建知识库 |
| 26 | `knowledge:update` | 编辑知识库 |
| 27 | `knowledge:delete` | 删除知识库 |
| 28 | `knowledge:config` | 编辑分段与检索配置 |
| 29 | `knowledge:document:upload` | 上传知识库文档 |
| 30 | `knowledge:document:read` | 查看知识库文档 |
| 31 | `knowledge:document:delete` | 删除知识库文档 |
| 32 | `knowledge:document:retry` | 重试文档处理 |
| 33 | `knowledge:segment:read` | 查看知识库分段 |
| 34 | `knowledge:segment:update` | 编辑知识库分段 |
| 35 | `knowledge:segment:delete` | 删除知识库分段 |
| 36 | `knowledge:retrieval-test` | 知识库检索测试 |
| 37 | `tool:read` | 查看工具 |
| 38 | `tool:create` | 创建工具 |
| 39 | `tool:update` | 编辑工具 |
| 40 | `tool:delete` | 删除工具 |
| 41 | `tool:enable` | 启用/禁用工具 |
| 42 | `tool:test` | 测试工具 |
| 43 | `system:user:list` | 查看用户 |
| 44 | `system:user:create` | 创建用户 |
| 45 | `system:user:update` | 编辑用户 |
| 46 | `system:user:delete` | 删除用户 |
| 47 | `system:user:assign-role` | 给用户分配角色 |
| 48 | `system:role:list` | 查看角色 |
| 49 | `system:role:create` | 创建角色 |
| 50 | `system:role:update` | 编辑角色 |
| 51 | `system:role:delete` | 删除角色 |
| 52 | `system:role:assign-permission` | 给角色分配权限 |
| 53 | `system:permission:list` | 查看权限 |
| 54 | `system:permission:create` | 创建权限 |
| 55 | `system:permission:update` | 编辑权限 |
| 56 | `system:permission:delete` | 删除权限 |

**无需权限编码的接口**（仅需登录或完全公开）：`GET /captcha`、`POST /captcha`、`POST /auth/login`、`GET /auth/permissions`（仅需登录，本期新增）、`GET /users/me`（仅需登录）、`GET /health`（前缀外，健康检查）。

---

## 6. 预置角色与权限集（3 个角色，逐条）

| 角色 | code | 权限数 | 演示账号 | is_superuser |
|------|------|--------|----------|--------------|
| 管理员 | `admin` | 56（全目录） | `admin` / `123456` | True |
| 运营人员 | `operator` | 37 | `operator` / `123456` | False |
| 只读访客 | `viewer` | 13 | `viewer` / `123456` | False |

**admin（56）** = 上面全表 1–56。

**operator（37）** = 业务模块的全部非删除权限 + 系统三件套只读：

```
agent:read, agent:create, agent:update, agent:run, agent:publish, agent:version, agent:rollback        (7)
model:read, model:create, model:update                                                                (3)
provider:read, provider:create, provider:update, provider:test                                        (4)
prompt:read, prompt:create, prompt:update, prompt:publish, prompt:rollback                            (5)
knowledge:read, knowledge:create, knowledge:update, knowledge:config,                                 (4)
knowledge:document:upload, knowledge:document:read, knowledge:document:retry,                         (3)
knowledge:segment:read, knowledge:segment:update, knowledge:retrieval-test                            (3)
tool:read, tool:create, tool:update, tool:enable, tool:test                                           (5)
system:user:list, system:role:list, system:permission:list                                            (3)
```

operator **不含任何 `:delete` 编码**（含 `knowledge:document:delete`、`knowledge:segment:delete`），也不含系统管理写权限（`system:*:create/update/delete/assign-*`）。这条统一规则的理由见 D-05。

**viewer（13）**：

```
agent:read, agent:version
model:read
provider:read
prompt:read
knowledge:read, knowledge:document:read, knowledge:segment:read
tool:read
system:user:list, system:role:list, system:permission:list
```

性质：viewer ⊂ operator ⊂ admin，三档差异只由"是否有写/删/管理类编码"决定，便于验收时一眼看穿。

**旧编码处置**：`init_data.py` 现有 12 条（`user:list` `user:create` `user:update` `user:delete` `role:list` `role:assign` `permission:list` `agent:*` `model:*` `prompt:*` `knowledge:*` `tool:*`）全部废弃，其中 4 条是通配码。`--force-auth` 重建语义见 permission-data-plan.md §3。

---

## 7. 跨模块接口契约（唯一权威，各计划书必须一致）

### 7.1 后端

| 契约 | 位置 | 签名 |
|------|------|------|
| 权限目录 | `src/core/permissions_catalog.py`（新） | `PERMISSION_CATALOG: tuple[tuple[str, str, str], ...]`（56 条 `(code, name, description)`，逐字照 §5）；`ALL_PERMISSION_CODES: frozenset[str]` |
| 聚合函数 | `src/core/deps.py` | `async def get_user_permission_codes(db: AsyncSession, user_id: int) -> set[str]`（显式 join：`permissions.code` ← `role_permissions` ← `user_roles`；**不得**迭代 `user.roles[i].permissions` 懒加载属性） |
| 校验工厂 | `src/core/deps.py` | `def require_permission(code: str) -> Callable[..., Awaitable[User]]`；内部 `async def checker(current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)) -> User`；超管直接返回 user；缺权限 `raise BizException(code=ERROR_CODE_403, message=ERR_FORBIDDEN_MSG)`；checker 函数对象上设属性 `_required_permission: str = code`（供守护测试识别） |
| 错误码常量 | `src/core/exceptions.py` | `ERROR_CODE_401 = 401`、`ERR_UNAUTHORIZED_MSG = "未登录或 token 已过期"`、`ERROR_CODE_403 = 403`、`ERR_FORBIDDEN_MSG = "无权限执行该操作"` |
| 权限下发接口 | `src/modules/auth/api.py` | `GET /auth/permissions` → `ResponseSchema[UserPermissionsRead]`；`current_user: User = Depends(get_current_user)` |
| 下发 Schema | `src/modules/auth/schema.py` | `class RoleBrief(BaseModel): code: str; name: str`；`class UserPermissionsRead(BaseModel): is_superuser: bool; roles: list[RoleBrief]; permissions: list[str]` |
| 自删防护 | `src/modules/user/service.py` | `async def delete_user(self, user_id: int, current_user_id: int) -> None`；当 `user_id == current_user_id` 时 `raise BizException(code=400, message="不能删除自己的账号")`；`src/modules/user/api.py` 的 `DELETE /{user_id}` 改用 `current_user: User = Depends(require_permission("system:user:delete"))` 并传 `current_user.id` |
| 种子常量 | `init_data.py` | `ROLE_DEFS`（3 条）、`PERM_DEFS`（56 条，从 `src.core.permissions_catalog.PERMISSION_CATALOG` 导入而非重复字面量）、`DEMO_ACCOUNTS: list[tuple[str, str, str, str, bool]]` = `(username, password, email, role_code, is_superuser)` |
| 种子入口 | `init_data.py` | `async def seed_auth(db: AsyncSession, *, force: bool = False) -> None`；`async def main(argv: list[str] \| None = None) -> None`（`--force-auth` → `seed_auth(db, force=True)`；无参数时行为与 V1 一致，`bootstrap_db.py build_fresh()` 仍可直接 `run("init_data.py")`） |
| 陈旧检测 | `bootstrap_db.py`（根目录，保持标准库 only） | `def stale_auth_seed_reason(conn: sqlite3.Connection) -> str \| None`（命中条件：`permissions` 存在 `code LIKE '%:*'`，或 `roles` 缺 `viewer`；两条件都用 SQL 判定，**不 import src**，也不硬编码权限条数以免第 4 处漂移）；`main()` 在每个正常分支 return 前调用它并打印提示，**只提示不自动重建**（D-10） |

挂接形态（两种，PRD §5.1）：

```python
# A. 不需要当前用户 → dependencies（不改变端点签名，改动最小）
@router.delete("/{agent_id}", response_model=ResponseSchema[bool], summary="删除Agent",
               dependencies=[Depends(require_permission("agent:delete"))])

# B. 需要当前用户（上传文档记 created_by、删除用户防自删）→ 返回值注入
@router.post("/{kb_id}/documents", ..., )
async def upload_document(kb_id: int, file: UploadFile,
                          current_user: User = Depends(require_permission("knowledge:document:upload"))): ...
```

### 7.2 前端

| 契约 | 位置 | 签名 |
|------|------|------|
| 目录镜像 | `src/config/permissions-catalog.ts`（新） | `export interface PermissionDef { code: string; name: string; description: string }`；`export const PERMISSION_CATALOG: PermissionDef[]`（56 条，与后端逐字一致）；`export const ALL_PERMISSION_CODES: string[]` |
| 权限缓存 | `src/services/permission-store.ts`（新） | `export interface PermissionsPayload { is_superuser: boolean; roles: Array<{ code: string; name: string }>; permissions: string[] }`；`export const permissionStore = { set(p: PermissionsPayload): void, get(): string[], has(code: string): boolean, isSuperuser(): boolean, clear(): void }`；localStorage 键 **`user_permissions`**（存整个 payload JSON） |
| 登录拉取 | `src/services/api/auth.ts` | `login()` 在 `tokenStorage.set(access_token)` 之后 `const p = await apiClient.get<PermissionsPayload>('/auth/permissions'); permissionStore.set(p)`；`logout()` 追加 `permissionStore.clear()` |
| Mock 拉取 | `src/services/mock/auth.ts` | `login()` 追加 `permissionStore.set({ is_superuser: true, roles: [{ code: 'admin', name: '管理员' }], permissions: ALL_PERMISSION_CODES })` |
| 权限 hook | `src/hooks/usePermission.ts`（新） | `export function usePermission(code: string): boolean`（读 `permissionStore.has(code)`；无状态、每次渲染即时判定） |
| 按钮门 | `src/components/Authorized.tsx`（新） | `export function Authorized({ code, children }: { code: string; children: React.ReactNode }): React.ReactNode | null`；`usePermission(code)` 为 false 返回 `null` |
| token 有效期 | `src/services/api/client.ts` 的 `tokenStorage` | `isValid(): boolean`（解码 JWT `exp` 与当前时间比较；非 JWT 的 mock token 视为有效） |
| 登录门 | `src/services/auth.ts` 及其 api/mock 实现的 `isLoggedIn()` | 由 `!!tokenStorage.get()` 改为 `tokenStorage.isValid()`（`AuthGuard.tsx` 本身不改） |
| 401/403 处理 | `src/services/api/client.ts` `handleResponse` | `json.code === 401` → `tokenStorage.remove(); permissionStore.clear(); window.location.href = '/login'; throw new Error(json.message ?? '未登录')`；`json.code === 403` → `throw new Error(json.message ?? '无权限执行该操作')`（**不跳转**）；HTTP 401 分支保持现状 |
| 菜单权限字段 | `src/layouts/DashboardLayout.tsx` | `menuItems: Array<{ path: string; icon: LucideIcon; label: string; permission?: string }>`、`systemMenuItems: Array<{ path: string; label: string; permission?: string }>`；`permission` 缺省 = 任意登录用户可见；渲染前 `.filter(m => !m.permission || permissionStore.has(m.permission))` |

Mock 模式（`VITE_USE_MOCK !== 'false'`）：`permissionStore` 在 mock 登录时被灌入全部 56 条，行为与 V1 完全一致（PRD §6.3）。

---

## 8. 全局用例目录与序列图

| 用例 | 名称 | 序列图/交互规格位置 |
|------|------|--------------------|
| UC-G01 | 登录并拉取权限 | 本文 §8.1 |
| UC-G02 | 授权业务请求（放行管线） | 本文 §2.2 |
| UC-G03 | 越权直连接口 → 业务码 403 | 本文 §8.2 |
| UC-G04 | 未登录 / token 过期 → 业务码 401 | 本文 §8.3 |
| UC-G05 | 三账号权限差异（菜单/按钮可见性） | frontend-menu-guard Task 2（撤权验证）、frontend-button-controls Task 1–8 各任务的浏览器验收表 |
| UC-G06 | 权限目录重建（旧通配码 → 新 56 条） | 本文 §8.4 序列图、permission-data Task 2 |
| UC-G07 | 管理员给角色改权限 | 本文 §8.4 |
| UC-B01–B09 | 各模块查看/新建/编辑/删除/启停/发布回滚/文档处理/测试/分配角色 | api-permission-wiring §3–§4（逐接口表） |

### 8.1 UC-G01 登录并拉取权限

```mermaid
sequenceDiagram
    actor U as 用户(viewer)
    participant B as 浏览器
    participant API as FastAPI
    participant R as Redis(fakeredis)
    participant D as SQLite
    U->>B: 打开 /login
    B->>API: GET /api/v1/captcha
    API->>R: SET captcha:{key} EX 300
    API-->>B: {code:200, data:{key, image}}
    U->>B: 输入 viewer / 123456 / 验证码
    B->>API: POST /api/v1/auth/login {username,password,captcha_key,captcha_code}
    API->>R: 校验并删除 captcha
    API->>D: SELECT users WHERE username='viewer'
    API->>API: bcrypt 校验 / is_active 判定
    API->>API: encode_jwt({sub,username,email}, exp=+30min)
    API-->>B: {code:200, data:{access_token, token_type:"bearer"}}
    B->>B: tokenStorage.set(access_token)
    B->>API: GET /api/v1/auth/permissions (Bearer)
    API->>D: SELECT user + roles；非超管 → join 聚合权限
    API-->>B: {code:200, data:{is_superuser:false, roles:[{code:"viewer",name:"只读访客"}], permissions:[13 条]}}
    B->>B: permissionStore.set(payload) → navigate('/')
    Note over B: AuthGuard 放行；菜单/按钮按 13 条权限渲染
```

失败分支（现状保持，本期不改）：验证码不存在/过期 `10001`、验证码错误 `10002`、用户不存在 `10002`（与前者冲突，见 D-09）、密码错误 `10003`、账号禁用 `10004`——均 HTTP 200 + 业务码，Login 页内联红字提示并重取验证码。

### 8.2 UC-G03 越权直连接口

```mermaid
sequenceDiagram
    actor C as 调用方（curl / Postman / 绕过前端的请求）
    participant RT as DELETE /api/v1/agents/{id}
    participant RP as require_permission("agent:delete")
    participant AG as get_user_permission_codes
    participant H as BizException handler
    C->>RT: DELETE /api/v1/agents/7 (Bearer operator)
    RT->>RP: 解析 dependencies
    RP->>AG: operator 非超管 → 聚合 37 条
    AG-->>RP: 不含 agent:delete
    RP->>H: raise BizException(403, "无权限执行该操作")
    H-->>C: HTTP 200 {"code":403,"message":"无权限执行该操作","data":null}
    Note over RT: 校验发生在 service 之前 → 记录未被删除
```

同一 403 若来自 UI 内请求：`apiClient` 抛 `Error("无权限执行该操作")`，页面按各自现有 catch 展示提示，停留当前页。

### 8.3 UC-G04 未登录 / token 过期

```mermaid
sequenceDiagram
    participant B as 浏览器（token 已过期 31 分钟）
    participant CU as get_current_user
    participant H as BizException handler
    participant CL as apiClient.handleResponse
    B->>CU: GET /api/v1/agents (Bearer 过期 token)
    CU->>CU: verify_jwt → ExpiredSignatureError → Exception
    CU->>H: BizException(401, "未登录或 token 已过期")
    H-->>B: HTTP 200 {"code":401, ...}
    B->>CL: 解析 body.code === 401
    CL->>B: tokenStorage.remove(); permissionStore.clear(); location.href='/login'
    Note over B: 现状缺陷：只认 HTTP 401，业务码 401 会变成普通 Error，token 不清、不跳转 → foundation Task 5 修复
```

### 8.4 UC-G06 权限目录重建

```mermaid
sequenceDiagram
    actor O as 开发者
    participant BS as bootstrap_db.py
    participant IN as init_data.py --force-auth
    participant D as SQLite
    O->>BS: python bootstrap_db.py（start.bat 第[3/5]步）
    BS->>D: alembic upgrade head
    BS->>D: SELECT code FROM permissions WHERE code LIKE '%:*' / COUNT(*) / roles
    D-->>BS: 命中陈旧（12 条含 agent:*）
    BS-->>O: 打印"权限种子为 V1 旧目录，执行 python init_data.py --force-auth 重建"（不自动执行）
    O->>IN: python init_data.py --force-auth
    IN->>D: DELETE role_permissions; DELETE user_roles; DELETE permissions; DELETE roles
    IN->>D: INSERT 56 permissions / 3 roles / 106 role_permissions
    IN->>D: 演示账号 admin、operator、viewer 不存在则创建，存在则补角色与 is_superuser
    IN-->>O: 计数报告（permissions 56 / roles 3 / demo users 3）
    Note over D: 非演示用户（zhangsan、lisi）保留在 users 表但角色绑定被清空 → 需 admin 重新分配
```

### 8.5 UC-G07 管理员给角色改权限

```mermaid
sequenceDiagram
    actor A as admin
    participant API as FastAPI
    participant D as SQLite
    actor V as viewer（在线）
    A->>API: PUT /api/v1/roles/{viewer_role_id}/permissions (system:role:assign-permission)
    API->>D: 重写该角色的 role_permissions
    Note over API: 无缓存 → 后端侧立即生效（下一次请求即新权限集）
    V->>API: 下一次任意请求 → 聚合读到新权限集
    V->>API: 前端菜单/按钮仍按 localStorage 旧快照渲染（PRD N4 接受的延迟）
    Note over V: 退出登录 → 重新登录 → permissionStore 刷新 → UI 与新权限一致
```

---

## 9. Global Constraints（全局约束，每个任务隐含遵守）

- 权限编码 56 条以本文 §5 逐字为准；格式 `模块:操作`，小写，允许冒号分层，**禁止通配符 `*`**。
- 无权限响应：`BizException(code=403, message="无权限执行该操作")` → **HTTP 200** + `{"code":403,"message":"无权限执行该操作","data":null}`（沿用 `src/core/exceptions.py:27-32` handler，本期不改 handler）。
- 未登录 / token 无效 / 过期：`BizException(code=401, message="未登录或 token 已过期")` → HTTP 200（现状保持）；前端识别**业务码 401**（不只 HTTP 401）→ 清 token 与权限缓存并跳 `/login`；业务码 403 **不得**跳登录。
- 超管 `users.is_superuser=True` 绕过全部权限校验；`GET /auth/permissions` 对超管返回全量 56 条。
- 权限**每请求实时聚合**：不写进 JWT、不做登录快照、不做 Redis 缓存。
- 无数据库 schema 变更、无新 alembic 版本；`init_data.py` 幂等（重复执行不重复插入）。
- 前端权限缓存落 localStorage（键 `user_permissions`），退出登录清除；权限变更需重新登录才反映到 UI（PRD N4）。
- 前端无权限 → **不渲染**（按钮、菜单项），不是置灰。
- Mock 模式（`VITE_USE_MOCK !== 'false'`）灌入全部 56 条，前端行为与 V1 一致。
- 本期不做前端路由级 403 页面（PRD N5）；`App.tsx`、`AuthGuard.tsx` 结构不改。
- 后端必须类型提示（PEP 8 / PEP 257）；异步测试必须带 `@pytest.mark.asyncio`（**不新增** pytest 配置文件）。
- 前端 TS strict（`noUnusedLocals`/`noUnusedParameters`）——多余的 import 或未使用的参数会让 `npm run build` 失败。
- `requirements.txt` 是 **UTF-16 LE + BOM**；本期不新增依赖（httpx 0.28.1 已在其中）。
- `start.bat` 必须保持 **GBK 编码 + CRLF**；若某任务需要动它，用 Python 以 `encoding='gbk', newline=''` 读写。
- 提交：本地 git，单行中文摘要，消息**由用户指定**；结尾 `Co-Authored-By: Claude Opus 5 <noreply@anthropic.com>`。
- 本期不新增：数据行级权限（N2）、临时授权/审批流（N3）、权限变更实时推送（N4）、前端路由守卫 403 页（N5）、智能助手模块（N1）、`assistant:*` 编码注册。

## 10. Review Focus（全局——单任务测试不完全覆盖、但最可能咬人的输入/行为）

| # | 风险 | 期望行为 | 落点（测试所在） |
|---|------|---------|------------------|
| R-1 | 401/403 走 HTTP 200 + 业务码，而前端 `handleResponse` 现状只按 **HTTP 状态** 判 401（`app/src/services/api/client.ts:25`） | 业务码 401 → 清 token+权限缓存跳 `/login`；业务码 403 → 停留当前页提示"无权限执行该操作"，**绝不**跳登录 | wiring Task 1 匿名/越权断言 401、403；foundation Task 5 代码 + 浏览器验收 |
| R-2 | 聚合函数若写成迭代 `user.roles[i].permissions`，依赖 `lazy="selectin"` 已被加载；一旦有人把 lazy 改回默认或换成 `select(...)` 投影就会 `MissingGreenlet` 500 | 聚合一律显式 join，与 lazy 配置解耦 | core Task 3 `test_get_user_permission_codes_does_not_depend_on_loaded_relationships`（用 `select(User.id, User.username)` 投影后再聚合） |
| R-3 | `src/modules/user/api.py:47` 的端点函数名 `get_current_user` 遮蔽了模块 import 的同名依赖；该文件 47 行后再写 `Depends(get_current_user)` 会拿到端点函数 | 该模块只用 `require_permission(...)` 的返回值取当前用户 | wiring Task 6 Step 3 显式禁令 + Task 7 守护测试 |
| R-4 | 72 个路由逐个挂权限时漏挂（`""` 空路径路由、`PUT /{id}/config` 这类复合路径最易漏） | 每个业务路由都带 `_required_permission` 或在白名单内；漏挂即测试失败 | wiring Task 7 路由全覆盖守护测试（遍历 `app.routes` 与映射表做集合相等判定，含反向自检） |
| R-5 | `init_data.py` 的 `seed_auth` 现状以"users 表非空"为幂等门槛（`init_data.py:458-459`）：库里已有 admin 就完全不再灌角色/权限，`viewer` 角色永远建不出来 | 幂等门槛改为按 `permissions`/`roles` 差量补齐；`--force-auth` 提供可控重建 | data Task 1 `test_seed_auth_backfills_viewer_role_when_db_already_has_users` |
| R-6 | `bootstrap_db.py` 每天必经（`start.bat` 第[3/5]步），若自动重建会静默清空 `user_roles`（现库 `zhangsan`/`lisi` 的角色绑定丢失） | 只检测 + 打印指令，绝不自动删数据 | data Task 4 `test_detects_wildcard_codes` + `test_function_does_not_modify_database` |
| R-7 | 权限目录在"后端常量 / 前端常量 / mock 数据"三处各写一遍，容易漂移 | 前后端 56 条逐字一致，且 mock 目录 = 56 条；漂移即测试失败 | core Task 1 目录断言（56 条、无 `*`、code 唯一）+ foundation Task 1 前端目录断言 + data Task 3 mock 对齐 |
| R-8 | 现有 `pytest` 有 3 个红灯（故意失败断言、过期硬编码 token、缺 MinIO 与不存在的文件），"pytest 全绿"这条验收无法达成 | 三个测试改为可判定：删除故意失败用例、`test_my_token` 用现场 encode 的 token、`test_file_uploader` 加 `pytest.mark.skipif` | core Task 6 修改步骤与 `pytest -v` 全绿验收 |
| R-9 | 前端权限来自 localStorage 而 token 来自另一处：过期 token + 完整权限缓存 = 菜单按钮全可见、每个动作都 401 | 页面加载即判定 token 过期 → 跳登录，不给用户看到全套菜单 | foundation Task 5（`tokenStorage.isValid()`）+ Task 6（`isLoggedIn()` 过期感知）+ menu-guard Task 4（挂载时补拉权限，无闪烁） |
| R-10 | 按钮隐藏后行的宽度/对齐跳动；`model/Test.tsx:100` 读 `localStorage['token']`（从未写入）导致真实模式带空 Bearer | 隐藏按钮不改变行布局（尾部操作用固定宽度容器或沿用既有列宽）；`Test.tsx` 改用 `tokenStorage.get()` | buttons 计划书「统一写法 3」+ Task 7（`Test.tsx` 红→绿复验） |

## 11. 验收追溯矩阵（PRD §8 → 计划书任务）

| PRD 验收 | 由哪些任务保证 |
|----------|----------------|
| §8.1(1) `require_permission` 单测：超管放行 / 有权限放行 / 无权限 403 | core Task 4（三个用例 + "403 早于业务体"） |
| §8.1(2) 接口级：viewer 调 `agent:create` → 403；operator 调 `agent:read` → 200 | wiring Task 1（Agent 10 路由三账号矩阵，含 `test_operator_agent_list_returns_200`）；Task 2–6 覆盖其余模块 |
| §8.1(3) `GET /auth/permissions` 三账号与 §5.4 映射一致 | core Task 5（56/37/13 + 超管全量）+ data Task 1（灌数据） |
| §8.1(4) 现有测试通过、用户/角色/权限 CRUD 不被破坏（admin 全通） | core Task 6（修 3 个红灯）+ wiring Task 6（admin 三件套矩阵）+ Task 8 Step 1（`pytest -v`） |
| §8.2 admin 全可见全可执行 | data Task 1 + core Task 4（超管绕过）/ Task 5（全量下发）+ wiring Task 7 + buttons Task 8 Step 2 |
| §8.2 operator：系统三项可见且只读、删除按钮不可见、直连 `DELETE /agents/{id}` → 403 | data Task 1（37 条）+ menu-guard Task 1–2 + buttons Task 1–6 + wiring Task 1/6 |
| §8.2 viewer：只见列表/详情、新建按钮全不可见、直连创建接口 → 403 | data Task 1（13 条）+ wiring Task 1–6 矩阵 + menu-guard Task 2 + buttons Task 1–6 |
| §8.2 未登录直连业务接口 → 401 且前端跳登录 | wiring Task 1–6 矩阵匿名断言 + Task 7 守护；foundation Task 5 |
| §8.2 Mock 模式行为与 V1 一致 | foundation Task 2 + Task 4 Step 6；menu-guard Task 5 Step 1；buttons Task 6 Step 5 + Task 8 Step 3 |
| §8.2 `pytest` 全绿 | core Task 6 + 各后端任务测试步骤 + wiring Task 8 Step 1 |
| G1–G8 范围 | G1/G2 → core Task 4 + wiring Task 1–7；G3 → overview §5 + data Task 1/3；G4 → core Task 5；G5 → menu-guard Task 1–4；G6 → buttons Task 1–6；G7 → data Task 1–4；G8 → core Task 1–5 + wiring Task 1–7 |

## 12. 决定登记表（分析员代为决定的事项，终审逐条核对）

| # | 决定 | 与 PRD 的关系 | 若不同意的改法 |
|---|------|---------------|----------------|
| D-01 | 业务接口总数按 **73** 计（非 PRD 的 75），路由映射表与守护测试以此为准 | 修正 PRD §2.1/§5.3 计数 | 若你认为应有 75，缺的 2 个路由要先补出来再挂权限 |
| D-02 | 403 沿用 **HTTP 200 + 业务码 403**；同时把前端**业务码 401** 接上跳登录（现状只认 HTTP 401，是真缺陷） | PRD §11.2 请求表态 → 选了"沿用" | 改真 HTTP 403 需同时动 `src/core/exceptions.py` 与 `client.ts` 判定链，另立任务 |
| D-03 | 只占用 `401`/`403` 两个既有语义码，**不重排**其他模块的业务码带（10001–10004、30001 冲突等留给 V3） | PRD 未提 | 若你想顺手清理 10002 冲突与 `30001` 复用，加一个"业务码规范化"任务 |
| D-04 | `Permission` 不加 `module`/`parent_id` 列；模块归属由 `code.split(':')[0]` 解析 | PRD §5.2 未要求列 | 若要做权限矩阵 UI，V3 再加列 + 迁移 |
| D-05 | **operator 不含任何 `:delete` 编码**（37 条），以 PRD §8.2 验收清单为准而不是 §5.4 的"全部业务模块权限" | 解决 PRD 内部矛盾 | 若你要 operator 能删：把它改为 45 条（业务 42 + 3 list），同时 §8.2 第 2 条验收要改 |
| D-06 | viewer 追加 `knowledge:document:read`（13 条，PRD 只点名了 `segment:read`） | 小幅扩展 PRD §5.4 | 不同意则删掉这 1 条，viewer = 12 条 |
| D-07 | 聚合用**显式 join**，不依赖 `lazy="selectin"`（实测懒加载确实已覆盖，但不作为契约） | PRD §5.1 留的实现自由度 | 想省事可直接读 `user.roles[*].permissions`，代价是与 lazy 配置耦合 |
| D-08 | 权限缓存落 localStorage（PRD §6.1 指定），但**每次受保护页面加载都校验 token 的 `exp`**；过期即跳登录 | 补 PRD 未写的一环（见 R-9） | 不校验则过期 token 下菜单按钮全可见，只能靠请求 401 补救 |
| D-09 | 登录错误码（10001–10004，含 10002 冲突）**本期不动** | PRD 未提；避免连带改 Login 页 | 见 D-03 |
| D-10 | `bootstrap_db.py` 陈旧种子**只提示不自动重建**；重建入口是 `init_data.py --force-auth` | 在 PRD §7 给的"提示或自动"里选提示 | 要自动化则必须接受 `user_roles` 被清空（现库手工账号受影响） |
| D-11 | `app/src/pages/model/Test.tsx` 的 `localStorage.getItem('token')` 改为 `tokenStorage.get()` | PRD 未提，顺手修 | 不修则该页真实模式带空 Bearer（现状即是） |
| D-12 | 前端 `permissionStore` 存整个 payload（`is_superuser`/`roles`/`permissions`），超管不需特判但 `is_superuser` 保留给 UI 展示角色名 | PRD §10 留给工程师的自由度 | 只存 `permissions` 数组也可，前端行为一致 |
