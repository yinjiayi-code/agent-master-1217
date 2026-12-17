# 前端菜单权限过滤 实现计划书（frontend-menu-guard）

> **For agentic workers:** REQUIRED SUB-SKILL: 用 superpowers:subagent-driven-development 或 superpowers:executing-plans 逐任务执行本计划。步骤用 `- [ ]` 复选框语法。**必须同时携带** `docs/design/plans/overview-plan.md`（§3.2 菜单矩阵、§7.2 契约是权威）与 `docs/prd/PROJECT_SPEC_V2.md` §6.2。依赖 frontend-permission-foundation 已完成（`permissionStore`、`ensurePermissionsLoaded`、`tokenStorage.isValid`）。

**Goal：** 侧边栏主菜单与"系统管理"子菜单按当前用户权限动态显示——无权限的菜单项整项不渲染；系统子项全部隐藏时连"系统管理"分组标题也隐藏；面包屑与菜单显示一致；已登录但权限缓存缺失时补拉一次再渲染。

**Architecture：** 只改 `app/src/layouts/DashboardLayout.tsx` 一个文件（外加一个测试用的临时角色改动）。给两个既有菜单数组（`DashboardLayout.tsx:34-43` 主菜单、`:45-53` 系统子菜单）各加一个可选 `permission` 字段，渲染前用 `permissionStore.has` 过滤成 `visibleMenuItems` / `visibleSystemMenuItems`。面包屑保持读取**完整**数组做 label 查找（用户直达 URL 时仍应看到"系统管理 › 用户管理"而不是裸路径段 `users`）。本期不做路由级 403 页（PRD N5），`App.tsx` 与 `AuthGuard.tsx` 不改。

**Tech Stack：** React 19.2 + TypeScript 5.9 strict + Vite 7.2.4；无新依赖、无测试运行器（关卡是 `npm run build` + `npm run lint` + 浏览器验收）。

**Spec：** `docs/prd/PROJECT_SPEC_V2.md` §6.2。

## Global Constraints

见 overview-plan.md §9。本模块额外强调：

- 菜单权限映射以 overview-plan.md §3.2 为准；`permission` 字段缺省即"任意登录用户可见"，本期"对话日志 / 数据统计 / API密钥 / 审计日志 / 告警规则 / 系统配置"六项都是缺省。
- 隐藏 = 不渲染该 `<NavLink>`（不是 `display:none`、不是置灰）。
- 主菜单项隐藏后，其它菜单项的顺序与位置不变（数组过滤，不占位）。
- 面包屑 label 来源仍是完整数组；只有菜单渲染受权限过滤（决策与理由见 §"设计决策" D-M2）。
- Mock 模式下全部菜单可见（`permissionStore` 已被灌入全部 56 条）。
- 不改 `App.tsx` 路由结构、不改 `AuthGuard.tsx`（PRD N5）。
- `DashboardLayout.tsx` 里两个数组现在是**函数体内每次渲染重建**的普通常量数组，本计划书保留这个写法（改动最小），只加字段与过滤；若把它挪到组件外，必须同时保证 `menuItems` 被 `getBreadcrumbs` 与渲染两处一致引用——不挪。
- 提交消息由用户指定。

## Review Focus（本模块承担 overview §10 的哪几条）

| overview 编号 | 本模块怎么兜住 |
|---------------|----------------|
| R-9 过期 token + 完整权限缓存 = 菜单按钮全可见 | Task 4 在 `DashboardLayout` 挂载处调 `ensurePermissionsLoaded()`，而该组件只在 `AuthGuard` 之后挂载，过期即先被 `AuthGuard` 拦下（foundation Task 6 已让 `isLoggedIn()` 过期感知） |
| 新增风险：权限缓存还没写入时先渲染了一遍"全隐藏"的侧边栏（闪烁） | Task 4 的 `permissionsReady` 状态：补拉完成前不渲染菜单主体（Task 4 Step 3） |
| 新增风险：用户直达 `/system/users` 而系统子菜单默认折叠 → 看不到任何入口，且面包屑也空 | Task 3：处于 `/system/*` 时自动展开；系统子项全隐时隐藏分组标题 |
| 新增风险：菜单被过滤掉后，面包屑退化成裸路径段（`/system/users` 显示成 "users"） | Task 2 Step 4 的显式验收（viewer 直达 `/system/users` 面包屑仍是"系统管理 › 用户管理"） |
| 新增风险：过滤条件写成 `menuItems.filter(m => permissionStore.has(m.permission))`，`undefined` 传给 `has` 会让缺省项全部消失 | Task 1 Step 2 的判定式（`!m.permission || has(m.permission)`）+ Task 1 Step 5 验收"工作台/对话日志/数据统计三项对任何账号都可见" |

## 设计决策（本计划书内部锁定）

| # | 决策 | 理由 |
|---|------|------|
| D-M1 | 权限字段命名 `permission: string \| undefined`（单数、单编码） | 本期每个菜单只需要一个 `:read`/`:list` 编码；多编码或条件（"满足其一"）留待 V3 |
| D-M2 | 面包屑继续用**完整**数组查 label，不受权限过滤影响 | 面包屑是"我在哪"的定位，不是权限判定；若一起过滤，viewer 通过 URL 或浏览器前进回到 `/system/users` 时会看到 "首页 › users"，像 bug |
| D-M3 | 主菜单过滤后仍渲染"工作台"，任何缺省项都保留 | 保证"至少有一个可点的地方"，避免全隐后用户被困在空侧边栏 |
| D-M4 | 处于 `/system/*` 时 `systemMenuOpen` 初始为 `true` | 现状默认折叠（`DashboardLayout.tsx:32`），如果按权限过滤后只剩 3 项且折叠着，用户找不到入口 |
| D-M5 | `permissionStore` 直接在渲染函数里读（经 `usePermission` 或直读），不引入 Context | 权限只在登录/登出时变，且必然伴随路由跳转，不存在"页面不跳但要更新"的场景（PRD N4） |

## 菜单权限映射（照 overview-plan.md §3.2）

| 菜单项 | 数组 | `permission` 值 |
|--------|------|-----------------|
| 工作台 `/` | menuItems | 缺省（不写） |
| Agent管理 `/agents` | menuItems | `agent:read` |
| 模型管理 `/models` | menuItems | `model:read` |
| Prompt管理 `/prompts` | menuItems | `prompt:read` |
| 知识库 `/knowledge` | menuItems | `knowledge:read` |
| 工具管理 `/tools` | menuItems | `tool:read` |
| 对话日志 `/conversations` | menuItems | 缺省 |
| 数据统计 `/analytics` | menuItems | 缺省 |
| 用户管理 `/system/users` | systemMenuItems | `system:user:list` |
| 角色管理 `/system/roles` | systemMenuItems | `system:role:list` |
| 权限管理 `/system/permissions` | systemMenuItems | `system:permission:list` |
| API密钥 / 审计日志 / 告警规则 / 系统配置 | systemMenuItems | 缺省 |

三账号可见性：admin 12 项全可见；operator 12 项全可见（其权限含三个 `list`）；viewer 12 项全可见。**本期三档账号的菜单差异为 0，差异全部体现在按钮上**——所以菜单过滤功能本身必须用"临时改角色权限"来验证（Task 3 Step 5、Task 5），否则验收会误以为"过滤没生效也没事"。这一点在 PRD §8.2 里没有明写，是本计划书补的验证路径。

## 文件结构

| 文件 | 类型 | 职责 |
|------|------|------|
| `app/src/layouts/DashboardLayout.tsx` | 修改 | 菜单 `permission` 字段、渲染前过滤、系统分组自动展开/全隐时隐藏、挂载时补拉权限 |

---

### Task 1: 菜单数组加 `permission` 字段并过滤渲染

**Files:**
- Modify: `app/src/layouts/DashboardLayout.tsx`

**Interfaces:**
- Consumes: foundation 的 `permissionStore`（`app/src/services/permission-store.ts`）
- Produces: 组件内 `const visibleMenuItems`、`const visibleSystemMenuItems`（button-controls 计划书不消费它们，但同一文件内后续任务沿用这两个名字）

- [ ] **Step 1: 给两个数组加字段**

`DashboardLayout.tsx:34-43` 与 `:45-53` 按上面的映射表加 `permission`（缺省项不写该键），并给数组加类型标注，避免 TS 把 `permission` 推成 `undefined` 后在过滤处报"属性不存在"：

```tsx
type MenuItem = { path: string; label: string; icon?: LucideIcon; permission?: string }
const menuItems: MenuItem[] = [ /* 照映射表 */ ]
const systemMenuItems: MenuItem[] = [ /* 照映射表 */ ]
```

- [ ] **Step 2: 加过滤**

在 `const isSystemPath = ...`（`:55`）之前插入：

```tsx
const canSee = (item: MenuItem) => !item.permission || permissionStore.has(item.permission)
const visibleMenuItems = menuItems.filter(canSee)
const visibleSystemMenuItems = systemMenuItems.filter(canSee)
```

- [ ] **Step 3: 渲染处改用过滤后的数组**

侧边栏主菜单渲染（约 `:120-140`）与系统子菜单渲染（`:158-179`）里的 `menuItems.map` / `systemMenuItems.map` 分别换成 `visibleMenuItems.map` / `visibleSystemMenuItems.map`。`getBreadcrumbs()` 内部（`:65-66`）**继续用 `menuItems` / `systemMenuItems`**（D-M2）。

- [ ] **Step 4: 构建门槛**

Run: `cd app && npm run build && npm run lint`
Expected: 通过（若 `LucideIcon` 类型名不存在，用 `React.ComponentType<{ className?: string }>` 代替，不要新增 import 依赖）

- [ ] **Step 5: 浏览器验收（三账号 + 缺省项必须可见）**

| 账号 | 期望 |
|------|------|
| admin | 12 项全可见（工作台、5 业务、对话日志、数据统计、系统 7 项） |
| operator | 12 项全可见 |
| viewer | 12 项全可见；**特别确认"工作台 / 对话日志 / 数据统计"三项在**（缺省项没被 `has(undefined)` 误隐藏） |

- [ ] **Step 6: 提交**

```bash
git add app/src/layouts/DashboardLayout.tsx
git commit   # 消息由用户指定
```

---

### Task 2: 过滤真正生效的验证（用临时角色制造差异）

**Files:**
- 无代码改动（验证任务；改动落在数据库种子/角色权限，验证后还原）

**Interfaces:**
- Consumes: Task 1 的过滤逻辑；后端角色-权限管理接口或 `init_data.py`

- [ ] **Step 1: 制造差异（后端侧临时去掉 viewer 的两个编码）**

后端运行中，用 admin 登录 → 系统管理 › 角色管理 → 编辑"只读访客"，去掉 `knowledge:read` 与 `system:role:list`（若 UI 操作不便，用 curl：`PUT /api/v1/roles/{viewer_role_id}/permissions`）。

- [ ] **Step 2: 重新登录 viewer（PRD §6.1：权限变更需重登才反映）**

退出 → 登录 viewer。

- [ ] **Step 3: 检查菜单差异**

Expected：
- "知识库"菜单项**消失**（`knowledge:read` 已撤）
- 系统管理下"角色管理"**消失**，"用户管理 / 权限管理"仍在
- Console：`JSON.parse(localStorage.getItem('user_permissions')).permissions.length === 11`

- [ ] **Step 4: 检查面包屑没退化（D-M2 的验收）**

viewer 直接在地址栏输入 `http://localhost:5173/system/roles`（该菜单项本就已被隐藏）：
Expected：面包屑显示"首页 › 系统管理 › 角色管理"（不是 `首页 › roles`）；页面本体照常渲染，但页面上的写操作按钮由 button-controls 计划书负责隐藏；此时若在该页发任意写请求 → 业务码 403 提示。

- [ ] **Step 5: 还原角色权限**

把 `knowledge:read`、`system:role:list` 加回 viewer 角色 → 重登 viewer → 12 项菜单恢复。

- [ ] **Step 6: 提交（若本任务产生了代码修正）**

只有当 Step 3/4 暴露出实现缺陷并改了 `DashboardLayout.tsx` 时才提交；否则本任务无提交。
```bash
git add app/src/layouts/DashboardLayout.tsx   # 仅在有修正时
git commit   # 消息由用户指定
```

---

### Task 3: 系统管理分组的展开与全隐

**Files:**
- Modify: `app/src/layouts/DashboardLayout.tsx`

**Interfaces:**
- Consumes: Task 1 的 `visibleSystemMenuItems`
- Produces: `systemMenuOpen` 初值规则；分组标题的条件渲染

- [ ] **Step 1: 处于 `/system/*` 时自动展开（D-M4）**

现状 `const [systemMenuOpen, setSystemMenuOpen] = useState(false)`（`:32`）。改为初值由路径决定：

```tsx
const [systemMenuOpen, setSystemMenuOpen] = useState(() => location.pathname.startsWith('/system'))
```
并在 `useEffect` 里：当 `location.pathname.startsWith('/system')` 为真时 `setSystemMenuOpen(true)`（进入系统页就展开；不强制收起，保留用户手动折叠的自由）。

- [ ] **Step 2: 子项全隐时隐藏分组标题**

"系统管理"那一行（`onClick` 切换折叠的按钮，约 `:144-157`）包一层条件：`{visibleSystemMenuItems.length > 0 && ( ... )}`。若 7 个子项全隐（自定义角色场景），侧边栏不出现"系统管理"字样。

- [ ] **Step 3: 构建门槛**

Run: `cd app && npm run build && npm run lint`
Expected: 通过

- [ ] **Step 4: 浏览器验收**

1. viewer 登录后直接访问 `/system/users`：Expected 系统管理子菜单**已展开**，"用户管理"高亮；刷新页面同样展开。
2. 非系统页（如 `/agents`）：Expected 默认折叠，点击可展开/收起（现状交互不变）。
3. 临时把 viewer 的 3 个 `system:*:list` 全撤（同 Task 2 Step 1）→ 重登：Expected 侧边栏**没有**"系统管理"行；恢复后回来。

- [ ] **Step 5: 提交**

```bash
git add app/src/layouts/DashboardLayout.tsx
git commit   # 消息由用户指定
```

---

### Task 4: 挂载时补拉权限（消除"有 token 无权限"窗口）

**Files:**
- Modify: `app/src/layouts/DashboardLayout.tsx`

**Interfaces:**
- Consumes: foundation Task 2 的 `ensurePermissionsLoaded()`；Task 1 的 `visibleMenuItems`
- Produces: 组件内 `permissionsReady: boolean` 状态（Task 5 的验收依赖它）

- [ ] **Step 1: 加挂载钩子**

```tsx
const [permissionsReady, setPermissionsReady] = useState(false)
useEffect(() => {
  ensurePermissionsLoaded()
    .catch(() => { /* 拉取失败：菜单按空权限渲染（最保守），apiClient 会在业务码 401 时兜底跳登录 */ })
    .finally(() => setPermissionsReady(true))
}, [])
```

- [ ] **Step 2: 决定渲染时机**

主菜单与系统子菜单主体：`permissionsReady === false` 时渲染骨架（`<div className="animate-pulse ...">` 三条灰条，宽 160/140/180px，高度与现有菜单行一致）；`true` 时渲染过滤后的真实菜单。Logo 区与底部用户区不受影响（避免整块侧边栏闪白）。

- [ ] **Step 3: 构建门槛**

Run: `cd app && npm run build && npm run lint`
Expected: 通过

- [ ] **Step 4: 浏览器验收（缓存缺失场景）**

1. 手工清缓存但保留 token：Console `localStorage.removeItem('user_permissions')`，然后刷新 `/agents`。
   Expected：Network 出现一次 `GET /api/v1/auth/permissions`；侧边栏先骨架后完整菜单，**不出现"先全空再全有"的闪烁**；`user_permissions` 被重新写入。
2. 正常登录后刷新 `/agents` 三次：Expected Network **没有** `/auth/permissions` 重复请求（PRD §6.1 缓存命中不重取）。
3. 过期 token 场景（foundation Task 6 已验）：Expected 直接被 `AuthGuard` 送到 `/login`，`DashboardLayout` 不挂载、不发权限请求。

- [ ] **Step 5: 提交**

```bash
git add app/src/layouts/DashboardLayout.tsx
git commit   # 消息由用户指定
```

---

### Task 5: Mock 模式与收尾回归

**Files:**
- 无代码改动（验收任务）

- [ ] **Step 1: Mock 模式全可见**

把 `app/.env.local` 临时改为 `VITE_USE_MOCK=true` → `npm run dev` → 任意账号登录。
Expected：12 项菜单全可见、系统管理 7 项全可见；Console `permissionStore.get().length === 56`；无 `/auth/permissions` 网络请求（mock 不发）。
改回 `VITE_USE_MOCK=false`（不得提交该改动）。

- [ ] **Step 2: 真实模式三账号最终对照**

| 检查项 | admin | operator | viewer |
|--------|-------|----------|--------|
| 菜单 12 项 | ✔ | ✔ | ✔ |
| Console `permissions.length` | 56 | 37 | 13 |
| `/system/permissions` 页面可打开 | ✔ | ✔ | ✔ |
| 面包屑在 `/system/roles` 显示"系统管理 › 角色管理" | ✔ | ✔ | ✔ |

- [ ] **Step 3: 构建与静态检查**

Run: `cd app && npm run build && npm run lint`
Expected: 通过

- [ ] **Step 4: 提交（仅当产生了修正）**

```bash
git add app/src/layouts/DashboardLayout.tsx   # 仅在有修正时
git commit   # 消息由用户指定
```

## 完成标准（本模块自查）

- [ ] 菜单权限映射与 overview-plan.md §3.2 逐行一致（12 项，其中 6 项缺省）
- [ ] 无权限的菜单项不渲染（用临时撤权验证过至少 2 项：一个业务项、一个系统子项）
- [ ] 系统子项全隐时分组标题也隐；处于 `/system/*` 时自动展开
- [ ] 面包屑不受菜单过滤影响（直达已隐藏项的 URL 仍显示完整 label）
- [ ] 缓存缺失时补拉一次且无闪烁；正常刷新不重复拉取
- [ ] Mock 模式 12 项全可见、权限 56 条
- [ ] `npm run build && npm run lint` 通过；`App.tsx`、`AuthGuard.tsx` 未改
