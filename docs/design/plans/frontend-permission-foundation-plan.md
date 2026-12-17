# 前端权限基础设施 实现计划书（frontend-permission-foundation）

> **For agentic workers:** REQUIRED SUB-SKILL: 用 superpowers:subagent-driven-development 或 superpowers:executing-plans 逐任务执行本计划。步骤用 `- [ ]` 复选框语法。**必须同时携带** `docs/design/plans/overview-plan.md`（§5 权限清单、§7.2 前端契约是权威）与 `docs/prd/PROJECT_SPEC_V2.md` §6.1、§6.4。依赖后端 permission-core 与 api-permission-wiring 已完成（`GET /api/v1/auth/permissions` 可用、业务接口已会返回业务码 403）。

**Goal：** 让前端"知道当前用户有哪些权限"：权限目录镜像、登录后一次拉取并缓存到 localStorage、`permissionStore` / `usePermission` / `<Authorized>` 三个消费入口，以及 apiClient 对业务码 401（清 token 跳登录）与业务码 403（停留本页提示）的正确分流。

**Architecture：** 不引入 React Context、不引入状态管理库（PRD §6.1 指定 localStorage 缓存）。新增 4 个前端文件：权限目录常量、权限缓存模块、权限门面（含 mock 实现）、权限 hook 与按钮门组件。`apiAuthService.login()` 在存 token 之后追加一次 `apiClient.get('/auth/permissions')` 并写入缓存；`logout()` 追加清缓存。`apiClient.handleResponse` 新增业务码分支（现状只按 HTTP 状态判 401，是真缺陷，本计划书修掉）。菜单与按钮的实际消费分别在 menu-guard 与 button-controls 计划书完成。

**Tech Stack：** React 19.2 + TypeScript 5.9（`strict`、`noUnusedLocals`、`noUnusedParameters`、`verbatimModuleSyntax`）+ Vite 7.2.4。**本计划书不新增任何依赖**（不引入 Vitest：本期无前端测试运行器，每个任务的关卡是 `npm run build` + `npm run lint` + 浏览器验收步骤）。

**Spec：** `docs/prd/PROJECT_SPEC_V2.md` §6.1、§6.4。

## Global Constraints

见 overview-plan.md §9。本模块额外强调：

- 前端权限目录 56 条必须与后端 `src/core/permissions_catalog.py` 逐字一致（overview-plan.md §5 是唯一权威）。
- localStorage 键固定：token 用既有的 `access_token`，权限用新增的 `user_permissions`。不删不改 `access_token` 相关逻辑。
- 权限缓存**只在登录时写入**、登出时清除；页面刷新不重新拉取（PRD §6.1）。唯一的例外是"已登录但缓存为空"（老 token 残留）时的补齐拉取，见 Task 2 的 `ensurePermissionsLoaded()`。
- 无权限 → 组件返回 `null`（不渲染），不做禁用态、不改样式。
- Mock 模式（`import.meta.env.VITE_USE_MOCK !== 'false'`）下权限恒为全部 56 条，页面行为与 V1 一致（PRD §6.3）。
- 业务码 403 **不得**跳转登录页；业务码 401 必须清 token **并**清权限缓存后跳 `/login`。
- 不改 `app/src/App.tsx` 的路由结构、不改 `AuthGuard.tsx`（PRD N5）。
- `tsconfig.app.json` 的 `noUnusedLocals`/`noUnusedParameters` 会让多余 import 直接让 `npm run build` 失败——每个任务收尾必须跑构建。
- 提交消息由用户指定。

## Review Focus（本模块承担 overview §10 的哪几条）

| overview 编号 | 本模块怎么兜住 |
|---------------|----------------|
| R-1 后端 401/403 都是 HTTP 200 + 业务码；现状 `handleResponse` 只按 HTTP 状态判 401，业务码 401 变成普通 Error、token 不清、不跳转 | Task 5（先复现现状 → 改 → 复验三条断言） |
| 新增风险：登录成功后 `/auth/permissions` 拉取失败会让用户"有 token 无权限"，全套菜单隐藏却仍可发请求 | Task 2 的 `ensurePermissionsLoaded()` + Task 3 Step 5 的失败可见化（拉取失败时不落半截状态） |
| 新增风险：业务码 401 跳 `/login` 时若已在 `/login` 页面，会形成刷新循环 | Task 5 Step 4 的 `pathname === '/login'` 守卫 + Task 5 Step 6 的浏览器复验 |
| 新增风险：`apiAuthService` 用文件内私有 `rawPost`（`app/src/services/api/auth.ts:23-43`）绕过 `apiClient`，权限拉取若也用 `rawGet` 就绕过了 401 处理 | Task 3 Step 2 明确"权限拉取走 `apiClient`，不用 `rawGet`" |
| 新增风险：前后端权限目录各自维护、字符漂移（`knowledge:document:upload` 这类长码最易写错） | Task 1 Step 4 用脚本比对前后端两份清单（一次性、不入库） |

## 模块设计

### 数据流

```mermaid
sequenceDiagram
    participant L as Login 页
    participant AS as apiAuthService
    participant AC as apiClient
    participant PS as permissionStore(localStorage)
    participant UI as 菜单 / 按钮 / 页面
    L->>AS: login({username,password,captcha_key,captcha_code})
    AS->>AC: rawPost('/auth/login')  (现状保持)
    AC-->>AS: {access_token}
    AS->>PS: tokenStorage.set(access_token)
    AS->>AC: get('/auth/permissions')   ← 新增，走 apiClient 以便复用 401 处理
    AC-->>AS: {is_superuser, roles, permissions}
    AS->>PS: permissionStore.set(payload)
    AS-->>L: ok
    L->>UI: navigate('/')
    UI->>PS: has('agent:create') → 渲染/隐藏按钮
```

登出：`logout()` → `tokenStorage.remove()` + `permissionStore.clear()` → 跳 `/login`。

### 三种缓存状态与期望行为

| 状态 | `permissionStore.get()` | 期望行为 |
|------|------------------------|----------|
| 未登录 | `[]` | `AuthGuard` 跳登录（现状），菜单不渲染 |
| 已登录、缓存完整 | 13/37/56 条 | 菜单按钮按缓存渲染；页面刷新**不**重新拉取 |
| 已登录、缓存缺失（老 token 残留，或登录时权限拉取失败） | `[]` | `ensurePermissionsLoaded()` 在 `DashboardLayout` 挂载时补拉一次；补拉前菜单为空、补拉后正常渲染（menu-guard 计划书消费这个钩子） |

### 文件结构

| 文件 | 类型 | 职责 |
|------|------|------|
| `src/config/permissions-catalog.ts` | 新建 | 56 条目录 + `ALL_PERMISSION_CODES` |
| `src/services/permission-store.ts` | 新建 | localStorage 读写、`has`、`isSuperuser`、`clear`、`PermissionsPayload` 类型 |
| `src/services/permission.ts` | 新建 | 门面：`permissionService`（api/mock 切换）+ `ensurePermissionsLoaded()` |
| `src/services/mock/permission.ts` | 新建 | mock 实现：返回全部 56 条 |
| `src/hooks/usePermission.ts` | 新建 | `usePermission(code): boolean` |
| `src/components/Authorized.tsx` | 新建 | 按钮级权限门 |
| `src/services/api/client.ts` | 修改 | `tokenStorage.isValid()`；`handleResponse` 业务码 401/403 分支 |
| `src/services/api/auth.ts` | 修改 | `login()` 拉权限；`logout()` 清缓存；`isLoggedIn()` 过期感知 |
| `src/services/mock/auth.ts` | 修改 | `login()` 灌全 56 条；`logout()` 清缓存；`isLoggedIn()` 恒真（mock token 无 exp） |

**不动的文件**：`App.tsx`、`AuthGuard.tsx`、`DashboardLayout.tsx`（menu-guard 的事）、各业务页面（button-controls 的事）。

---

### Task 1: 权限目录镜像 `permissions-catalog.ts`

**Files:**
- Create: `app/src/config/permissions-catalog.ts`

**Interfaces:**
- Consumes: 后端 `src/core/permissions_catalog.py` 的 56 条（作为字面量来源，不 import）
- Produces: `export interface PermissionDef { code: string; name: string; description: string }`；`export const PERMISSION_CATALOG: PermissionDef[]`（56 条，顺序与 overview §5 一致）；`export const ALL_PERMISSION_CODES: string[]`

- [ ] **Step 1: 建目录文件**

按 overview-plan.md §5 表格逐字写 56 条（`name` 同时作为 `description`；后端 `description` 亦如此，两侧一致）：

```ts
export const PERMISSION_CATALOG: PermissionDef[] = [
  { code: 'agent:read', name: '查看Agent', description: '查看Agent' },
  // … 共 56 条
]
export const ALL_PERMISSION_CODES: string[] = PERMISSION_CATALOG.map(p => p.code)
```

- [ ] **Step 2: 构建门槛**

Run: `cd app && npm run build`
Expected: 构建成功（此时无人 import 该模块；`tsc` 仍会类型检查它）

- [ ] **Step 3: 与后端清单逐字比对（一次性脚本，用完即删，不入库）**

```bash
python - <<'PY'
import re, pathlib, io
be = re.findall(r'\(\s*"([^"]+)",\s*"([^"]+)",\s*"([^"]+)"\s*\)',
                pathlib.Path('src/core/permissions_catalog.py').read_text(encoding='utf-8'))
fe = re.findall(r"code:\s*'([^']+)',\s*name:\s*'([^']+)',\s*description:\s*'([^']+)'",
                pathlib.Path('app/src/config/permissions-catalog.ts').read_text(encoding='utf-8'))
print('backend', len(be), 'frontend', len(fe))
print('only-backend', {c for c,_,_ in be} - {c for c,_,_ in fe})
print('only-frontend', {c for c,_,_ in fe} - {c for c,_,_ in be})
print('name-mismatch', [(a, b) for a, _, _ in be for c, b, _ in fe if a == c and _ ])
PY
```
Expected: `backend 56 frontend 56`、两个 `only-*` 均为空集合。若非空，改正前端文件后重跑。

- [ ] **Step 4: 提交**

```bash
git add app/src/config/permissions-catalog.ts
git commit   # 消息由用户指定
```

---

### Task 2: `permissionStore` 与权限门面

**Files:**
- Create: `app/src/services/permission-store.ts`
- Create: `app/src/services/mock/permission.ts`
- Create: `app/src/services/permission.ts`

**Interfaces:**
- Consumes: Task 1 的 `ALL_PERMISSION_CODES`；`src/services/config.ts` 的 `USE_MOCK`；`src/services/api/client.ts` 的 `apiClient`、`tokenStorage`
- Produces（menu-guard / button-controls 计划书将按此消费，签名不得变）:
  - `app/src/services/permission-store.ts`：`export interface PermissionsPayload { is_superuser: boolean; roles: Array<{ code: string; name: string }>; permissions: string[] }`；`export const permissionStore: { set(p: PermissionsPayload): void; get(): string[]; getPayload(): PermissionsPayload | null; has(code: string): boolean; isSuperuser(): boolean; clear(): void }`；常量 `const PERMISSIONS_STORAGE_KEY = 'user_permissions'`
  - `app/src/services/mock/permission.ts`：`export const mockPermissionService = { fetchMyPermissions(): Promise<PermissionsPayload> }`（返回 `is_superuser: true`、`roles: [{code:'admin',name:'管理员'}]`、`permissions: ALL_PERMISSION_CODES`）
  - `app/src/services/permission.ts`：`export const permissionService = USE_MOCK ? mockPermissionService : apiPermissionService`；`export async function ensurePermissionsLoaded(): Promise<void>`

- [ ] **Step 1: 写 `permission-store.ts`**

```ts
const PERMISSIONS_STORAGE_KEY = 'user_permissions'
export function has(code: string): boolean   // 语义：payload.is_superuser === true → 恒 true；否则 permissions.includes(code)
```

要点：`set` 写 `JSON.stringify(payload)`；解析失败（脏数据/手工改过）时按未缓存处理（`get()` 返回 `[]`、`clear()` 该键）；`has` 对 `is_superuser` 的短路让前端不需要知道"超管有哪些码"（PRD §5.5 的"超管返回全量"是双保险，不是唯一路径）。

- [ ] **Step 2: 写 `mock/permission.ts` 与门面 `permission.ts`**

门面里 `apiPermissionService.fetchMyPermissions()` 实现为 `apiClient.get<PermissionsPayload>('/auth/permissions')`（走 apiClient，从而复用 Task 5 的 401 处理与 `Authorization` 头）。

`ensurePermissionsLoaded()` 语义（一次拉取、不并发重复）：

```ts
export async function ensurePermissionsLoaded(): Promise<void> {
  if (permissionStore.get().length > 0) return            // 缓存命中：刷新页面不重取（PRD §6.1）
  if (USE_MOCK) { permissionStore.set(await mockPermissionService.fetchMyPermissions()); return }
  if (!tokenStorage.isValid()) return                     // 未登录/过期：交给 AuthGuard 与 apiClient
  permissionStore.set(await apiPermissionService.fetchMyPermissions())
}
```

- [ ] **Step 3: 构建门槛**

Run: `cd app && npm run build && npm run lint`
Expected: 通过（无 unused import）

- [ ] **Step 4: 浏览器验收（真实模式）**

```bash
# 后端：uvicorn src.main:app --port 8080（已挂权限）
cd app && npm run dev
```
浏览器 DevTools Console 执行：
```js
localStorage.setItem('access_token', '<用 viewer 登录一次后从 localStorage 复制>')
location.reload()
```
Expected: 页面跳 `/login` 之前 Network 面板出现一次 `GET /api/v1/auth/permissions`（200），Console `JSON.parse(localStorage.getItem('user_permissions')).permissions.length === 13`
（这一步同时验证 `ensurePermissionsLoaded` 的"缓存缺失则补拉"。）

- [ ] **Step 5: 提交**

```bash
git add app/src/services/permission-store.ts app/src/services/mock/permission.ts app/src/services/permission.ts
git commit   # 消息由用户指定
```

---

### Task 3: 登录拉取权限 / 登出清理

**Files:**
- Modify: `app/src/services/api/auth.ts`
- Modify: `app/src/services/mock/auth.ts`

**Interfaces:**
- Consumes: Task 2 的 `permissionStore`、`PermissionsPayload`、`apiPermissionService`、`mockPermissionService`；Task 1 的 `ALL_PERMISSION_CODES`
- Produces: `apiAuthService.login()` 完成后 localStorage 同时有 `access_token` 与 `user_permissions`；`logout()` 两者都清除

- [ ] **Step 1: 先复现"现状没有权限缓存"**

浏览器用 `viewer/123456` 登录后，Console：
```js
localStorage.getItem('user_permissions')            // 现状: null
Object.keys(localStorage)                           // 现状: ['access_token'] （mock 模式还可能有 'user'）
```
Expected: `null`——这是本任务要消除的状态，记录下来作为改动前基线。

- [ ] **Step 2: 在 `apiAuthService.login()` 里追加权限拉取**

`api/auth.ts` 现状第 50–54 行：`const result = await rawPost('/auth/login', body); tokenStorage.set(result.access_token)`。在其后追加：

```ts
const payload = await apiClient.get<PermissionsPayload>('/auth/permissions')
permissionStore.set(payload)
```

约束：**不得**用文件内私有的 `rawGet` 拉权限（它不带 401 处理）；拉取失败时**不吞异常**——让 Login 页现有的 catch（`Login.tsx:89-93`）显示错误并刷新验证码，避免出现"有 token 无权限"的半登录态。

- [ ] **Step 3: `logout()` 清权限缓存**

`api/auth.ts:56-59` 现状清 `access_token` 与 `user`；追加 `permissionStore.clear()`。`mock/auth.ts` 的 `logout()` 同样追加。

- [ ] **Step 4: mock 登录灌全目录**

`mock/auth.ts` 的 `login()` 在写 `user` 之后追加：
```ts
permissionStore.set({ is_superuser: true, roles: [{ code: 'admin', name: '管理员' }], permissions: ALL_PERMISSION_CODES })
```

- [ ] **Step 5: 构建门槛**

Run: `cd app && npm run build && npm run lint`
Expected: 通过

- [ ] **Step 6: 浏览器验收（真实模式三账号）**

对 `admin` / `operator` / `viewer` 各登录一次，每次登录后 Console：
```js
JSON.parse(localStorage.getItem('user_permissions')).permissions.length
```
Expected：`56` / `37` / `13`；`is_superuser` 分别 `true` / `false` / `false`。
再点右上角退出登录 → `localStorage.getItem('user_permissions') === null` 且 `localStorage.getItem('access_token') === null`。

- [ ] **Step 7: 提交**

```bash
git add app/src/services/api/auth.ts app/src/services/mock/auth.ts
git commit   # 消息由用户指定
```

---

### Task 4: `usePermission` hook 与 `<Authorized>` 组件

**Files:**
- Create: `app/src/hooks/usePermission.ts`
- Create: `app/src/components/Authorized.tsx`
- Test（临时验证载体，随后由 button-controls 计划书正式接管）: `app/src/pages/model/List.tsx` 的"添加模型"按钮（Step 5 挂、Step 7 保留）

**Interfaces:**
- Consumes: Task 2 的 `permissionStore`
- Produces: `export function usePermission(code: string): boolean`；`export function Authorized({ code, children }: { code: string; children: React.ReactNode }): React.JSX.Element | null`

- [ ] **Step 1: 写 `usePermission.ts`**

```ts
export function usePermission(code: string): boolean {
  return permissionStore.has(code)
}
```
（无 state、无订阅：权限只在登录/登出时变化，任何变化都伴随页面跳转，所以每次渲染即时读取即可。若后续要做"权限变更后不跳转即刷新 UI"，本期不在范围（PRD N4）。）

- [ ] **Step 2: 写 `Authorized.tsx`**

```tsx
export function Authorized({ code, children }: { code: string; children: React.ReactNode }) {
  const allowed = usePermission(code)
  if (!allowed) return null
  return <>{children}</>
}
```

- [ ] **Step 3: 临时挂一个消费点以验证（红→绿）**

`app/src/pages/model/List.tsx`：把第 76–78 行的"添加模型"按钮包进 `<Authorized code="model:create">`，并加 import。先只加 import 与包裹，跑构建确认无类型错。

- [ ] **Step 4: 构建门槛**

Run: `cd app && npm run build && npm run lint`
Expected: 通过

- [ ] **Step 5: 浏览器验收（差异必须可见）**

1. 用 **viewer** 登录 → 打开 `/models`：Expected "添加模型"按钮**消失**（表格与页面其余部分不变，页面无报错）。
2. 用 **operator** 登录 → 打开 `/models`：Expected 按钮**出现**。
3. Console `localStorage.getItem('user_permissions')` 与预期账号一致。

- [ ] **Step 6: Mock 模式一致性验收**

把 `app/.env.local` 的 `VITE_USE_MOCK` 临时改为 `true`，`npm run dev` → 打开 `/models`：Expected 按钮出现（任意登录用户）；登录后 `permissionStore.get().length === 56`。
验收完把 `.env.local` 改回 `false`，**不得**把这次改动提交。

- [ ] **Step 7: 提交**

```bash
git add app/src/hooks/usePermission.ts app/src/components/Authorized.tsx app/src/pages/model/List.tsx
git commit   # 消息由用户指定
```

---

### Task 5: apiClient 业务码 401 / 403 分流 + token 过期判定

**Files:**
- Modify: `app/src/services/api/client.ts`

**Interfaces:**
- Consumes: Task 2 的 `permissionStore`（清缓存）
- Produces: `tokenStorage.isValid(): boolean`；`handleResponse` 的新分流

- [ ] **Step 1: 记录现状缺陷（红）**

后端已挂权限、前端 Task 3 已让 viewer 登录。在浏览器 Console：
```js
// 手工把 token 改成过期形态（或直接等 30 分钟）后：
fetch('/api/v1/agents', { headers: { Authorization: 'Bearer <过期token>' } })
  .then(r => r.json())     // 现状: {code: 401, message: '未登录或 token 已过期'}
```
再在页面上触发任意请求（例如 `/agents` 页刷新），观察：
Expected（现状）：`localStorage.getItem('access_token')` **仍在**、页面**不跳**登录、只有 toast/控制台错误 —— 这就是 overview-plan.md R-1 的复现。把这条观察写进执行记录。

- [ ] **Step 2: 给 `tokenStorage` 加 `isValid()`**

```ts
isValid(): boolean   // 有 token 且能解出 payload 的 exp 且未过期 → true；mock token（无 '.' 分段）→ true；无 token 或解析失败 → false
```
实现：`token.split('.')[1]` → `JSON.parse(atob(...))` → `payload.exp * 1000 > Date.now()`；`try/catch` 包裹，异常返回 `false`。（`atob` 对 base64url 的 `-`/`_` 在浏览器里会抛错，捕获后按 `false` 处理即可：本项目 token 由 PyJWT 生成，标准 base64url 中极少出现这两个字符，出现即视为无效、让用户重登，不影响正确性。）

- [ ] **Step 3: 在 `handleResponse` 里加分流**

判定顺序（保持既有 HTTP 分支在前的前提下插入）：

```ts
// 1) HTTP 401 分支：现状保持（清 token 后追加 permissionStore.clear()）
// 2) !res.ok 分支：现状保持
// 3) 解析 json 后：
//    json.code === 401 → tokenStorage.remove(); permissionStore.clear();
//                        若 window.location.pathname !== '/login' 才 location.href = '/login'
//                        throw new Error(json.message || '未登录')
//    json.code === 403 → throw new Error(json.message || '无权限执行该操作')   // 绝不跳转、不清 token
//    其余非 200/0 → 现状
```

`pathname !== '/login'` 守卫是为了避免"在登录页触发业务码 401 → 跳转自身 → 再次请求 → 循环刷新"。

- [ ] **Step 4: 构建门槛**

Run: `cd app && npm run build && npm run lint`
Expected: 通过

- [ ] **Step 5: 浏览器复验三条断言（绿）**

| 场景 | 操作 | Expected |
|------|------|----------|
| 业务码 401 | 让 viewer 的 token 过期（Console 手工改写 `access_token` 为无效值后刷新页面） | 清 `access_token` 与 `user_permissions`，跳 `/login`，Network 里无后续业务请求 |
| 业务码 403 | viewer 登录后在 Console：`fetch('/api/v1/agents', {method:'POST', headers:{'Content-Type':'application/json','Authorization':'Bearer '+localStorage.getItem('access_token')}, body:'{}'}).then(r=>r.json())` | 返回 `{code:403,...}`；`access_token` **仍在**、页面**不跳**登录 |
| 403 不干扰登录态 | 上一步之后点侧边栏"模型管理" | 页面正常加载（token 未被误清） |

- [ ] **Step 6: 提交**

```bash
git add app/src/services/api/client.ts
git commit   # 消息由用户指定
```

---

### Task 6: 登录门过期感知（`isLoggedIn` 升级）

**Files:**
- Modify: `app/src/services/api/auth.ts`
- Modify: `app/src/services/mock/auth.ts`

**Interfaces:**
- Consumes: Task 5 的 `tokenStorage.isValid()`
- Produces: `authService.isLoggedIn()` 的语义从"token 存在"变为"token 存在且未过期"；`AuthGuard.tsx` 无需改动即获得过期拦截

- [ ] **Step 1: 改 `apiAuthService.isLoggedIn()`**

现状 `app/src/services/api/auth.ts:61-63` 是 `!!tokenStorage.get()` → 改为 `tokenStorage.isValid()`。`mock/auth.ts` 的 `isLoggedIn()` 同样调用 `tokenStorage.isValid()`（mock token 恒有效，行为不变）。

- [ ] **Step 2: 构建门槛**

Run: `cd app && npm run build && npm run lint`
Expected: 通过

- [ ] **Step 3: 浏览器验收**

1. viewer 登录 → 停留页面。Console 把 `access_token` 改成 `'x.y.z'`（非法）→ 刷新任意受保护路由（如直接访问 `/agents`）。
   Expected：不加载 Agent 页，直接被 `AuthGuard` 送到 `/login`（不再出现"菜单齐全但每个动作都 401"的中间态，overview-plan.md R-9）。
2. 用真实登录的 viewer 直接访问 `/agents` → 正常加载（不误判过期）。

- [ ] **Step 4: 提交**

```bash
git add app/src/services/api/auth.ts app/src/services/mock/auth.ts
git commit   # 消息由用户指定
```

---

## 完成标准（本模块自查）

- [ ] `app/src/config/permissions-catalog.ts` 56 条与后端逐字一致（比对脚本输出两个空集合）
- [ ] 三账号登录后 `user_permissions` 分别 56/37/13；登出后该键为 `null`
- [ ] `viewer` 在 `/models` 看不到"添加模型"，`operator` 看得到（`Authorized` 生效）
- [ ] 业务码 401 → 清 token + 清权限 + 跳 `/login`；业务码 403 → 停留本页、token 不清
- [ ] token 过期后访问受保护路由直接被送进 `/login`，不出现半可用状态
- [ ] Mock 模式（`VITE_USE_MOCK=true`）全部按钮可见、权限 56 条，与 V1 行为一致
- [ ] `cd app && npm run build && npm run lint` 通过；未新增依赖；`App.tsx` 与 `AuthGuard.tsx` 未改
