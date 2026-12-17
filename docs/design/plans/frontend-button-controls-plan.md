# 前端按钮级权限控制 实现计划书（frontend-button-controls）

> **For agentic workers:** REQUIRED sub-skill: 用 superpowers:subagent-driven-development 或 superpowers:executing-plans 逐任务执行本计划。步骤用 `- [ ]` 复选框语法。**必须同时携带** `docs/design/plans/overview-plan.md`（§5 权限清单、§3.3 按钮规则、§7.2 契约是权威）与 `docs/prd/PROJECT_SPEC_V2.md` §6.3。依赖 frontend-permission-foundation 已完成（`Authorized`、`usePermission`、`permissionStore`）；与 frontend-menu-guard 可并行。

**Goal：** 各业务页面的"新建 / 编辑 / 删除 / 发布 / 回滚 / 启停 / 测试 / 上传 / 配置 / 分配"按钮按当前用户权限渲染——无权限即不渲染（PRD §6.3：隐藏而非禁用），使 operator 看不到删除、viewer 看不到任何写操作，而 admin 一切如常。

**Architecture：** 统一用一个组件完成判定：`<Authorized code="…">` 包住既有按钮，不改按钮本身的结构、样式、事件处理与确认弹窗（`AlertDialog` 保持在原位，只在按钮层面消失）。按模块分 6 个任务，每个任务一次提交、一次浏览器验收。行号是**改动前锚点**（`app/src/pages/...`），实现时以按钮文案定位（前序任务会使行号漂移）。页面内若还有"非按钮的入口"（整行可点、卡片可点、拖拽上传区），按本计划书 §"入口清单之外的东西" 逐条处置。

**Tech Stack：** React 19.2 + TypeScript 5.9 strict + Vite 7.2.4；无新依赖、无测试运行器（关卡是 `npm run build` + `npm run lint` + 浏览器验收）。

**Spec：** `docs/prd/PROJECT_SPEC_V2.md` §6.3。

## Global Constraints

见 overview-plan.md §9。本模块额外强调：

- 每个按钮挂的编码必须取自 overview-plan.md §5 的 56 条，并与 api-permission-wiring-plan.md 的路由映射**同一编码**（前端隐藏按钮的编码 = 后端拒绝该请求的编码；两处不一致会让"隐藏了按钮但接口仍可用"或"按钮可见但必然 403"）。
- 隐藏 = 不渲染（`Authorized` 返回 `null`）；不得改成 `disabled`、不得加"无权限"灰化样式。
- 只包按钮，不包表格、不包页面本体：viewer 必须仍能打开列表与详情（PRD §8.2"只见各模块列表/详情"）。
- 隐藏后不得改变行内其它按钮的位置与表格列宽（见 Review Focus R-10：操作用固定宽度容器包裹）。
- Mock 模式（`VITE_USE_MOCK !== 'false'`）全部按钮可见（权限恒 56 条）。
- 本期不接权限的页面：`conversation/*`、`analytics/*`、`system/{ApiKeys,Audit,Alerts,Settings}`、`Profile.tsx`、`Settings.tsx`、`Dashboard.tsx`（PRD §6.2 末行、§11.6）。
- 只加 JSX 包裹与 import，不改数据请求逻辑、不改 service、不改路由。
- `noUnusedLocals`：只加 import 不包裹会构建失败——每个任务内 import 与使用必须同时到位。
- 提交消息由用户指定。

## Review Focus（本模块承担 overview §10 的哪几条）

| overview 编号 | 本模块怎么兜住 |
|---------------|----------------|
| R-10 隐藏按钮后行内布局跳动；`model/Test.tsx:100` 读 `localStorage['token']`（从未写入 → 真实模式空 Bearer） | 每个任务用"行内操作容器固定宽度"写法（§统一写法 3）；Task 7 专修 `Test.tsx` |
| 新增风险：前端编码与后端编码写不一致，按钮隐藏了但接口没挂 / 接口挂了但按钮没隐藏 | 每个任务的"编码对照"步骤：把本计划书表里的编码与 `test/conftest.py` 的 `ROUTE_PERMISSIONS` 比对（一次性脚本） |
| 新增风险：确认弹窗（`AlertDialog`）留在原地但触发按钮消失，或反过来弹窗被包掉而触发按钮留下 | 规则：**只包触发按钮，弹窗本体不包**（弹窗 open 状态只能由被包的按钮打开，因此永远不会自己冒出来）；每个任务的验收都包含"删除弹窗不可达"这一条 |
| 新增风险：`Roles.tsx:261-277`、`Users.tsx:250-258` 已有 `!USE_MOCK &&` 条件包裹，再叠 `Authorized` 时容易把两层条件写反 | Task 6 Step 2 明确嵌套顺序：`{!USE_MOCK && <Authorized code=…>…</Authorized>}` |
| 新增风险：整行可点的列表（`agent/List.tsx:150` 整行 `onClick` 跳详情）让 viewer 进入创建页外壳 | 本期不拦截跳转（PRD N5）；提交/保存按钮被包，落地表现为"能进页面、不能保存、toast 无权限"，Task 1 Step 5 显式验收这一表现 |
| 新增风险：只包页面顶部按钮、漏掉行内按钮（删除通常在行内，是最容易漏的一类） | 每个任务的挂接点表逐行列出**顶部 + 行内 + 弹窗内**三类按钮 |

## 统一写法

**1. 单个按钮**

```tsx
// 改前（app/src/pages/model/List.tsx:76-78）
<Button onClick={() => navigate('/models/create')}><Plus className="mr-2 h-4 w-4" />添加模型</Button>
// 改后
<Authorized code="model:create">
  <Button onClick={() => navigate('/models/create')}><Plus className="mr-2 h-4 w-4" />添加模型</Button>
</Authorized>
```

**2. 顶部按钮与标题同处 flex 容器时**：`Authorized` 返回 `null` 不影响 `justify-between`（标题仍在左、容器仍在右），无需额外处理。

**3. 行内操作组（R-10 的处置）**：把一行的操作按钮放进固定宽度的容器，隐藏部分按钮时列宽与相邻列不跳：

```tsx
<div className="flex items-center gap-1 w-28 justify-end">     // 宽度按该页最多 3 个 ghost icon 按钮估算
  <Authorized code="agent:run"><Button variant="ghost" size="icon" …>…</Button></Authorized>
  <Authorized code="agent:update"><Button variant="ghost" size="icon" …>…</Button></Authorized>
  <Authorized code="agent:delete"><Button variant="ghost" size="icon" …>…</Button></Authorized>
</div>
```
若某页现有结构已经是固定列（`<td className="w-32">`），沿用现有列宽、只加 `Authorized`，不要新加宽度类（避免视觉变化）。

**4. 已有 `!USE_MOCK &&` 的按钮**（`Roles.tsx:268-273`、`Users.tsx:250-255`）：外层保持原条件，内层加 `Authorized`：
```tsx
{!USE_MOCK && <Authorized code="system:role:assign-permission"><Button …>分配权限</Button></Authorized>}
```

**5. 弹窗内按钮**（`AlertDialogAction`）：**不包**。弹窗只能由被包的触发按钮打开，触发按钮消失即弹窗不可达；包弹窗内部反而会让"能打开弹窗但确认按钮消失"的怪状态。

**6. 编码对照脚本（每个任务收尾跑一次，不入库）**

```bash
python - <<'PY'
import re, pathlib
conf = pathlib.Path('test/conftest.py').read_text(encoding='utf-8')
codes = set(re.findall(r'"([a-z]+:[a-z:]+)"', conf))
used = set(re.findall(r'<Authorized code="([a-z:]+)"',
            '\n'.join(p.read_text(encoding='utf-8') for p in pathlib.Path('app/src/pages').rglob('*.tsx')))
print('frontend codes not in ROUTE_PERMISSIONS:', sorted(used - codes))
PY
```
Expected：空列表。非空即说明前端用了后端没挂的编码（或拼写错）。

## 挂接点总清单（24 页 / 41 处）

**锚点说明**：行号取自改动前的 `app/src/pages/`；若前序任务已改动该文件，按"按钮文案 + 事件特征"定位。

| # | 页面文件 | 锚点 | 按钮（文案/图标） | 权限编码 | viewer | operator |
|---|----------|------|-------------------|----------|--------|----------|
| 1 | `agent/List.tsx` | 93-95 | 新建Agent（Plus） | `agent:create` | 隐 | 显 |
| 2 | `agent/List.tsx` | 163-166 | 启停（Play/Pause，行内） | `agent:run` | 隐 | 显 |
| 3 | `agent/List.tsx` | 167-169 | 编辑（Settings，行内） | `agent:update` | 隐 | 显 |
| 4 | `agent/List.tsx` | 170-172 | 删除（Trash2，行内） | `agent:delete` | 隐 | 隐 |
| 5 | `agent/Detail.tsx` | 77-79 | 编辑（Edit） | `agent:update` | 隐 | 显 |
| 6 | `agent/Detail.tsx` | 83-86 | 启动/停止（Play） | `agent:run` | 隐 | 显 |
| 7 | `agent/Versions.tsx` | 96-100 | 回滚（每行） | `agent:rollback` | 隐 | 显 |
| 8 | `agent/Create.tsx` | 页脚提交按钮 | 保存/创建 | `agent:create`；编辑态（URL 含 `:id/edit`）用 `agent:update`（同一按钮按 `isEdit` 选编码） | 隐 | 显 |
| 9 | `model/List.tsx` | 76-78 | 添加模型（Plus）**← foundation Task 4 已挂，本任务核对不重复包** | `model:create` | 隐 | 显 |
| 10 | `model/List.tsx` | 152-155 | 编辑（Settings，行内） | `model:update` | 隐 | 显 |
| 11 | `model/List.tsx` | 156-158 | 删除（Trash2，行内） | `model:delete` | 隐 | 隐 |
| 12 | `model/Create.tsx` | 页脚提交按钮 | 保存 | `model:create` / 编辑态 `model:update` | 隐 | 显 |
| 13 | `model/Providers.tsx` | 130-140 附近（新增供应商入口） | 新增/添加供应商 | `provider:create` | 隐 | 显 |
| 14 | `model/Providers.tsx` | 141-147 附近 | 编辑供应商 | `provider:update` | 隐 | 显 |
| 15 | `model/Providers.tsx` | 148-150 | 删除（Trash2，行内） | `provider:delete` | 隐 | 隐 |
| 16 | `model/Providers.tsx` | 84-88 触发的测试连接按钮 | 测试连接 | `provider:test` | 隐 | 显 |
| 17 | `prompt/List.tsx` | 84-86 | 新建Prompt（Plus） | `prompt:create` | 隐 | 显 |
| 18 | `prompt/List.tsx` | 155-160 | 编辑（行内） | `prompt:update` | 隐 | 显 |
| 19 | `prompt/List.tsx` | 161-165 | 删除（行内） | `prompt:delete` | 隐 | 隐 |
| 20 | `prompt/List.tsx` | 行内"发布"入口（若存在，`handlePublish` 的触发处） | 发布 | `prompt:publish` | 隐 | 显 |
| 21 | `prompt/Create.tsx` | 190-194 | 发布 | `prompt:publish` | 隐 | 显 |
| 22 | `prompt/Create.tsx` | 页脚保存按钮 | 保存 | `prompt:create` / 编辑态 `prompt:update` | 隐 | 显 |
| 23 | `prompt/Versions.tsx` | 98-102 | 回滚（每行） | `prompt:rollback` | 隐 | 显 |
| 24 | `knowledge/List.tsx` | 77-79 | 创建知识库（Plus） | `knowledge:create` | 隐 | 显 |
| 25 | `knowledge/List.tsx` | 145-148 | 编辑（Settings，行内） | `knowledge:update` | 隐 | 显 |
| 26 | `knowledge/List.tsx` | 149-151 | 删除（Trash2，行内） | `knowledge:delete` | 隐 | 隐 |
| 27 | `knowledge/Detail.tsx` | 165-169 | 检索测试（TestTube，跳 `/knowledge/:id/test`） | `knowledge:retrieval-test` | 隐 | 显 |
| 28 | `knowledge/Detail.tsx` | 170-175 | 上传文档 | `knowledge:document:upload` | 隐 | 显 |
| 29 | `knowledge/Detail.tsx` | 235-240 | 删除文档（Trash2，行内） | `knowledge:document:delete` | 隐 | 隐 |
| 30 | `knowledge/Detail.tsx` | 355-362 | 保存配置 | `knowledge:config` | 隐 | 显 |
| 31 | `knowledge/Documents.tsx` | 130-136 | 上传文档 | `knowledge:document:upload` | 隐 | 显 |
| 32 | `knowledge/Documents.tsx` | 197-203 | 删除文档（行内） | `knowledge:document:delete` | 隐 | 隐 |
| 33 | `knowledge/Documents.tsx` | 失败文档的"重试"按钮（`retry` 触发处） | 重试 | `knowledge:document:retry` | 隐 | 显 |
| 34 | `knowledge/Segments.tsx` | 行内编辑按钮 | 编辑分段 | `knowledge:segment:update` | 隐 | 显 |
| 35 | `knowledge/Segments.tsx` | 行内删除按钮 | 删除分段 | `knowledge:segment:delete` | 隐 | 隐 |
| 36 | `knowledge/Test.tsx` | 执行检索按钮 | 检索测试 | `knowledge:retrieval-test` | 隐 | 显 |
| 37 | `tool/List.tsx` | 93-95 | 创建工具（Plus） | `tool:create` | 隐 | 显 |
| 38 | `tool/List.tsx` | 158-161 | 启用/停用（行内） | `tool:enable` | 隐 | 显 |
| 39 | `tool/List.tsx` | 162-164 | 编辑（Edit，行内） | `tool:update` | 隐 | 显 |
| 40 | `tool/List.tsx` | 165-167 | 删除（Trash2，行内） | `tool:delete` | 隐 | 隐 |
| 41 | `tool/Detail.tsx` | 152-158 | 测试工具（Play）+ 页脚编辑/启停按钮 | `tool:test` / `tool:update` / `tool:enable`（按按钮分别包） | 隐 | 显 |
| 42 | `tool/Create.tsx` | 页脚提交按钮 | 保存 | `tool:create` | 隐 | 显 |
| 43 | `system/Users.tsx` | 193-195 | 添加用户（Plus） | `system:user:create` | 隐 | 隐 |
| 44 | `system/Users.tsx` | 246-249 | 编辑用户（行内） | `system:user:update` | 隐 | 隐 |
| 45 | `system/Users.tsx` | 250-255 | 分配角色（已有 `!USE_MOCK &&`） | `system:user:assign-role` | 隐 | 隐 |
| 46 | `system/Users.tsx` | 256-258 | 删除用户（Trash2，行内） | `system:user:delete` | 隐 | 隐 |
| 47 | `system/Roles.tsx` | 213-215 | 创建角色（Plus） | `system:role:create` | 隐 | 隐 |
| 48 | `system/Roles.tsx` | 265-267 | 编辑角色（Edit，行内） | `system:role:update` | 隐 | 隐 |
| 49 | `system/Roles.tsx` | 268-273 | 分配权限（已有 `!USE_MOCK &&`） | `system:role:assign-permission` | 隐 | 隐 |
| 50 | `system/Roles.tsx` | 274-277 | 删除角色（Trash2，行内） | `system:role:delete` | 隐 | 隐 |
| 51 | `system/Permissions.tsx` | 180-182 | 创建权限（Plus） | `system:permission:create` | 隐 | 隐 |
| 52 | `system/Permissions.tsx` | 237-240 | 编辑权限（Edit，行内） | `system:permission:update` | 隐 | 隐 |
| 53 | `system/Permissions.tsx` | 241-244 | 删除权限（Trash2，行内） | `system:permission:delete` | 隐 | 隐 |

（表格编号到 53 是因为一个锚点行可能含多个按钮；`Authorized` 挂接总数 41 处，其余为同一按钮的不同态。）

### 入口清单之外的东西（明确处置，不遗漏也不过度）

| 位置 | 现象 | 处置 |
|------|------|------|
| `agent/List.tsx:150` 整行 `onClick` 跳详情 | viewer 能点进详情页 | **保留**（详情页属只读，PRD §8.2 允许） |
| `knowledge/Detail.tsx` 拖拽上传区（若有 dropzone） | viewer 可能拖文件上传 | 与"上传文档"按钮同处则一并包进同一个 `Authorized`；若 dropzone 独立则单独包（编码 `knowledge:document:upload`） |
| `agent/Create.tsx`、`model/Create.tsx`、`prompt/Create.tsx`、`tool/Create.tsx` 页面对 viewer 可达（菜单不拦，PRD N5） | 表单可填、保存不可点 | 保存按钮被包 → 提交时报"无权限执行该操作"或按钮不可见；这是本期接受的体验（overview-plan.md §3.4 第 4 行） |
| `model/Test.tsx:100` `localStorage.getItem('token')` | 真实模式发空 Bearer → 后端 401 | Task 7 修：改用 `tokenStorage.get()`（overview-plan.md D-11） |
| `Profile.tsx`（保存只是 `alert('保存成功')`）、`Settings.tsx`、`Dashboard.tsx` | 无真实接口 | **不挂**（本期无对应编码，挂任意编码都会造成"改权限后无法访问自己的资料页"的错误耦合） |
| `system/ApiKeys.tsx`、`Audit.tsx`、`Alerts.tsx`、`Settings.tsx` | 只有 mock 后端，无对应权限编码 | **不挂**（PRD §6.2 末行、§11.6）；若 V3 给这些模块补接口，再按 §5 增补编码 |
| `conversation/*`、`analytics/*` | 后端无该模块 | **不挂** |

---

### Task 1: Agent 模块（8 处）

**Files:**
- Modify: `app/src/pages/agent/List.tsx`、`Detail.tsx`、`Versions.tsx`、`Create.tsx`

**Interfaces:**
- Consumes: foundation 的 `Authorized`（`@/components/Authorized`）
- Produces: 无（终端消费方）

- [ ] **Step 1: 写挂接点清单（对照上表 #1–#8）**

先在 `agent/List.tsx` 的行内操作组外套固定宽度容器（§统一写法 3），再逐个包 `Authorized`。`Create.tsx` 的保存按钮按编辑态选编码：

```tsx
const isEdit = Boolean(id)                                   // 该页已有的路由参数读取
<Authorized code={isEdit ? 'agent:update' : 'agent:create'}>…保存…</Authorized>
```

- [ ] **Step 2: 编码对照**

跑 §统一写法 6 的脚本。Expected：`frontend codes not in ROUTE_PERMISSIONS: []`。

- [ ] **Step 3: 构建门槛**

Run: `cd app && npm run build && npm run lint`
Expected: 通过

- [ ] **Step 4: 浏览器验收（三账号）**

| 账号 | `/agents` 列表 | 行内操作区 | 详情页 | `/agents/<id>/versions` |
|------|---------------|-----------|--------|------------------------|
| viewer | 无"新建Agent" | 三个按钮**全隐**（行宽不变、无空洞） | 无"编辑"、无"启动/停止" | 无"回滚" |
| operator | 有"新建Agent" | 启停 + 编辑可见，**删除隐** | 编辑、启停可见 | "回滚"可见 |
| admin | 全部可见 | 全部可见 | 全部可见 | 可见 |

追加：viewer 在 Console 直接 `fetch` 调 `POST /api/v1/agents`（见 foundation Task 5 Step 5 的写法）→ 返回 `{code:403}`，页面停留、菜单不变。

- [ ] **Step 5: 直达创建页的表现确认（PRD N5）**

viewer 直接访问 `/agents/create`：Expected 页面外壳渲染、**保存按钮不渲染**（或点击后 toast "无权限执行该操作"）、无 JS 报错。写进执行记录。

- [ ] **Step 6: 提交**

```bash
git add app/src/pages/agent/List.tsx app/src/pages/agent/Detail.tsx app/src/pages/agent/Versions.tsx app/src/pages/agent/Create.tsx
git commit   # 消息由用户指定
```

---

### Task 2: 模型 + 供应商（8 处）

**Files:**
- Modify: `app/src/pages/model/List.tsx`（仅行内两个按钮；顶部按钮已由 foundation Task 4 包过，核对不要重复包）、`Create.tsx`、`Providers.tsx`

**Interfaces:**
- Consumes: `Authorized`
- Produces: 无

- [ ] **Step 1: 挂接（上表 #9–#16）**

`List.tsx` 先确认第 76 行的按钮已被 `<Authorized code="model:create">` 包住（foundation Task 4 Step 3）；若已包则跳过，避免双重包裹（双重包裹功能上无害但会让 diff 变脏）。
`Providers.tsx` 的"测试连接"按钮包 `provider:test`；该页若有内联表单（新增/编辑弹窗）则包触发按钮，不包弹窗内部（§统一写法 5）。

- [ ] **Step 2: 编码对照 + 构建**

脚本输出空集合；Run: `cd app && npm run build && npm run lint` → 通过。

- [ ] **Step 3: 浏览器验收**

| 账号 | `/models` | `/models/providers` |
|------|-----------|--------------------|
| viewer | 无"添加模型"、行内编辑/删除全隐 | 无新增、无编辑、无删除、无"测试连接" |
| operator | 添加/编辑可见、**删除隐** | 新增/编辑/测试连接可见、**删除隐** |
| admin | 全可见 | 全可见 |

- [ ] **Step 4: 提交**

```bash
git add app/src/pages/model/List.tsx app/src/pages/model/Create.tsx app/src/pages/model/Providers.tsx
git commit   # 消息由用户指定
```

---

### Task 3: Prompt 模块（7 处）

**Files:**
- Modify: `app/src/pages/prompt/List.tsx`、`Create.tsx`、`Versions.tsx`

**Interfaces:**
- Consumes: `Authorized`
- Produces: 无

- [ ] **Step 1: 挂接（上表 #17–#23）**

`Create.tsx` 有两处权限相关按钮：保存（`prompt:create` / 编辑态 `prompt:update`）与"发布"（`prompt:publish`，第 190–194 行）；发布确认弹窗（`AlertDialog`，403–424 行）不包。

- [ ] **Step 2: 编码对照 + 构建**

脚本空集合；`npm run build && npm run lint` 通过。

- [ ] **Step 3: 浏览器验收**

| 账号 | `/prompts` | `/prompts/create` | `/prompts/<id>/versions` |
|------|-----------|-------------------|-------------------------|
| viewer | 无新建、行内无编辑/删除/发布 | 无保存、无发布 | 无回滚（版本列表**仍可见**，与 Task 4 后端映射 `prompt:read` 一致） |
| operator | 新建/编辑/发布可见、**删除隐** | 保存、发布可见 | 回滚可见 |
| admin | 全可见 | 全可见 | 可见 |

- [ ] **Step 4: 提交**

```bash
git add app/src/pages/prompt/List.tsx app/src/pages/prompt/Create.tsx app/src/pages/prompt/Versions.tsx
git commit   # 消息由用户指定
```

---

### Task 4: 知识库模块（11 处）

**Files:**
- Modify: `app/src/pages/knowledge/List.tsx`、`Detail.tsx`、`Documents.tsx`、`Segments.tsx`、`Test.tsx`

**Interfaces:**
- Consumes: `Authorized`
- Produces: 无

- [ ] **Step 1: 挂接（上表 #24–#36）**

`Detail.tsx` 一处要注意：该页有三个不同编码的按钮（`knowledge:retrieval-test`、`knowledge:document:upload`、`knowledge:config`）+ 行内删除文档（`knowledge:document:delete`）——**不要**用整页级别的判断，逐个按钮各挂各的。
`Segments.tsx` 的行内编辑/删除分别 `knowledge:segment:update` / `knowledge:segment:delete`（后者 operator 也**没有**，见 overview-plan.md §6 D-05）。
`Test.tsx` 的执行按钮 `knowledge:retrieval-test`。

- [ ] **Step 2: 编码对照 + 构建**

脚本空集合；`npm run build && npm run lint` 通过。

- [ ] **Step 3: 浏览器验收**

| 账号 | `/knowledge` | `/knowledge/<id>`（详情） | 文档页 | 分段页 | 检索测试页 |
|------|-------------|--------------------------|--------|--------|-----------|
| viewer | 无"创建知识库"，行内编辑/删除全隐 | 无上传、无保存配置、无检索测试入口、无删除文档 | 无上传、无删除、无重试 | 分段列表**可见**、无编辑无删除 | 页可达、无执行按钮 |
| operator | 创建可见、**删除隐** | 上传、保存配置、检索测试可见、**删除文档隐** | 上传、重试可见、**删除隐** | 编辑可见、**删除隐** | 可执行 |
| admin | 全可见 | 全可见 | 全可见 | 全可见 | 可执行 |

- [ ] **Step 4: 提交**

```bash
git add app/src/pages/knowledge/List.tsx app/src/pages/knowledge/Detail.tsx app/src/pages/knowledge/Documents.tsx app/src/pages/knowledge/Segments.tsx app/src/pages/knowledge/Test.tsx
git commit   # 消息由用户指定
```

---

### Task 5: 工具模块（6 处）

**Files:**
- Modify: `app/src/pages/tool/List.tsx`、`Detail.tsx`、`Create.tsx`

**Interfaces:**
- Consumes: `Authorized`
- Produces: 无

- [ ] **Step 1: 挂接（上表 #37–#42）**

`List.tsx:158-161` 的启停按钮一个组件挂 `tool:enable`（后端 enable/disable 共用该编码，见 api-permission-wiring Task 5）；`Detail.tsx` 的测试按钮挂 `tool:test`。

- [ ] **Step 2: 编码对照 + 构建**

脚本空集合；`npm run build && npm run lint` 通过。

- [ ] **Step 3: 浏览器验收**

| 账号 | `/tools` | `/tools/<id>` |
|------|---------|---------------|
| viewer | 无创建；行内启停/编辑/删除全隐 | 无测试按钮、无编辑、无启停 |
| operator | 创建、启停、编辑可见、**删除隐** | 测试、编辑、启停可见 |
| admin | 全可见 | 全可见 |

- [ ] **Step 4: 提交**

```bash
git add app/src/pages/tool/List.tsx app/src/pages/tool/Detail.tsx app/src/pages/tool/Create.tsx
git commit   # 消息由用户指定
```

---

### Task 6: 系统管理三件套（9 处）

**Files:**
- Modify: `app/src/pages/system/Users.tsx`、`Roles.tsx`、`Permissions.tsx`

**Interfaces:**
- Consumes: `Authorized`；`src/services/config.ts` 的 `USE_MOCK`（既有条件保持）
- Produces: 无

- [ ] **Step 1: 挂接（上表 #43–#53）**

注意 operator 对系统管理**只有 list 权限**：创建/编辑/分配/删除按钮对 operator 与 viewer 都应隐藏（overview-plan.md §6）。

- [ ] **Step 2: 保留既有的 `!USE_MOCK` 条件（R-10 的嵌套顺序）**

`Users.tsx:250-255`、`Roles.tsx:268-273` 现状是 `{!USE_MOCK && (<Button …>分配角色/分配权限</Button>)}`，改成：

```tsx
{!USE_MOCK && (
  <Authorized code="system:user:assign-role">      {/* Roles 页用 system:role:assign-permission */}
    <Button variant="ghost" size="sm" title="分配角色" …>分配角色</Button>
  </Authorized>
)}
```

- [ ] **Step 3: 编码对照 + 构建**

脚本空集合；`npm run build && npm run lint` 通过。

- [ ] **Step 4: 浏览器验收（真实模式）**

| 账号 | `/system/users` | `/system/roles` | `/system/permissions` |
|------|----------------|-----------------|----------------------|
| viewer | 列表可见；无添加、无编辑、无分配角色、无删除 | 列表可见；无创建、无编辑、无分配权限、无删除 | 列表可见；无创建、无编辑、无删除 |
| operator | 同上（**全部写按钮隐**） | 同上 | 同上 |
| admin | 全部写按钮可见 | 全部可见 | 全部可见 |

追加：admin 在 `/system/users` 删除自己 → 后端返回 `{code:400, message:"不能删除自己的账号"}`，页面 toast 该文案、用户仍在列表（api-permission-wiring Task 6 已实现后端规则，这里验证前端把 message 显示出来）。

- [ ] **Step 5: Mock 模式不回归**

`VITE_USE_MOCK=true` 临时开启 → 三页写按钮全部可见（权限 56 条）；`!USE_MOCK` 条件仍让"分配角色/分配权限"按钮不出现（这是 V1 既有行为，本期不改变）。改回 `false`，不提交该改动。

- [ ] **Step 6: 提交**

```bash
git add app/src/pages/system/Users.tsx app/src/pages/system/Roles.tsx app/src/pages/system/Permissions.tsx
git commit   # 消息由用户指定
```

---

### Task 7: 顺手修复 `model/Test.tsx` 的 token 键（D-11）

**Files:**
- Modify: `app/src/pages/model/Test.tsx`

**Interfaces:**
- Consumes: `tokenStorage`（`@/services/api/client`）
- Produces: 该页在真实模式下携带真实 token

- [ ] **Step 1: 复现（红）**

真实模式用 admin 登录 → 打开 `/models/<id>/test` → Network 面板看该页发出的请求：Expected `Authorization: Bearer `（空），响应 `{code:401,...}`。记录为改动前基线。

- [ ] **Step 2: 改**

`Test.tsx:100`：
```ts
// 改前
'Authorization': `Bearer ${localStorage.getItem('token') || ''}`
// 改后
'Authorization': `Bearer ${tokenStorage.get() || ''}`
```

- [ ] **Step 3: 复验（绿）+ 构建**

同一路径重开该页 → Network 中 `Authorization` 头带完整 token、请求不再是 401。Run: `cd app && npm run build && npm run lint` → 通过。

- [ ] **Step 4: 提交**

```bash
git add app/src/pages/model/Test.tsx
git commit   # 消息由用户指定
```

---

### Task 8: 全量收尾验收（PRD §8.2）

**Files:**
- 无代码改动（验收任务）

- [ ] **Step 1: 挂接完整性自查**

```bash
grep -rn "Authorized code=" app/src/pages | sed 's/.*code="\([^"]*\)".*/\1/' | sort | uniq -c | sort -rn
```
Expected：条数与上表一致（41 处挂接，涉及编码 ≤ 24 个不同编码）；`grep -rn "localStorage.getItem('token')" app/src` → 无结果。

- [ ] **Step 2: 三账号跨模块走查（对照 PRD §8.2 第 1–3 条）**

| 检查 | admin | operator | viewer |
|------|-------|----------|--------|
| 6 个业务列表页 + 详情页可打开、数据可见 | ✔ | ✔ | ✔ |
| 任一模块"删除"按钮 | ✔ 可见 | ✗ 不可见 | ✗ 不可见 |
| 任一模块"新建/创建/添加"按钮 | ✔ | ✔ | ✗ |
| 系统管理三页写按钮 | ✔ | ✗ | ✗ |
| 直连 `DELETE /api/v1/agents/{id}` | 通过 | `{"code":403}` | `{"code":403}` |
| 直连 `POST /api/v1/agents` | 通过 | 通过（业务校验 422 说明已过授权层） | `{"code":403}` |

- [ ] **Step 3: Mock 模式回归（PRD §8.2 第 5 条）**

`VITE_USE_MOCK=true` → 全站写按钮可见、与 V1 行为一致、无 `/auth/permissions` 请求。改回 `false`。

- [ ] **Step 4: 构建、静态检查、后端测试全绿**

```bash
cd app && npm run build && npm run lint
pytest -v
```
Expected：全部通过（`test_file_uploader` 可 skipped）。

- [ ] **Step 5: 提交（仅当产生修正）**

```bash
git status          # 确认没有 .db / .testbak / logs / .env.local 改动混入
git add -A          # 仅在有代码修正时
git commit          # 消息由用户指定
```

## 完成标准（本模块自查）

- [ ] 上表 41 处挂接全部完成，且每处编码与后端 `ROUTE_PERMISSIONS` 一致（对照脚本空集合）
- [ ] viewer：6 个业务列表/详情可读，全站无任何新建/编辑/删除/上传/配置/启停按钮
- [ ] operator：业务写按钮可用，任何 `:delete` 按钮与系统管理写按钮不可见
- [ ] admin：全站按钮与 V1 一致
- [ ] 隐藏按钮后行内布局不跳（固定宽度容器或既有列宽）；删除确认弹窗不可达且不自行出现
- [ ] `model/Test.tsx` 真实模式带真实 token
- [ ] Mock 模式全站可见；`npm run build && npm run lint` 与 `pytest -v` 全绿
