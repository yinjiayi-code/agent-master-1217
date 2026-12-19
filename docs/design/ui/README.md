# 融创Agent平台 · UI 原型

商用科技风格的静态交互原型，覆盖平台 27 个页面视图（24 个 html 文件：索引页 + 23 个页面，其中 Agent 页含 4 个 hash 子视图）。纯 HTML + CSS + JavaScript，无构建依赖、无第三方运行时库（图标与图表均为内联 SVG）。

## 快速预览

- **入口页**：打开 `index.html`（含全部页面链接）
- **直接浏览**：双击任意 `.html` 文件，或在目录下起一个静态服务器，例如 `python -m http.server 8080`，再访问 `http://localhost:8080/index.html`
- **截图**：`screenshots/` 下按页面顺序编号的高清 PNG

> 建议用本地静态服务器打开（而非 `file://`）：部分浏览器对 `file://` 下的脚本有限制。

## 目录结构

```
docs/design/ui/
├── index.html                 # 原型索引页（全部页面入口）
├── *.html                     # 24 个 html：index 索引页 + 23 个页面（每页只含结构骨架，样式/脚本独立）
├── css/
│   ├── base.css               # 设计令牌（色彩/字体/尺寸）、外壳布局、响应式
│   └── components.css         # 组件样式：按钮/表单/表格/徽标/弹窗/Toast/图表容器等
├── js/
│   ├── mock-data.js           # 中文模拟数据（Agent/模型/Prompt/知识库/工具/对话/系统管理）
│   ├── icons.js               # 内联 SVG 图标集（Lucide 风格）
│   ├── charts.js              # 轻量 SVG 图表：折线/面积、柱状、环形
│   ├── app.js                 # 外壳渲染、面包屑、RBAC 权限模拟、分页、弹窗、Toast
│   └── pages/                 # 每页的渲染与交互脚本
├── screenshots/               # 28 张高清 PNG（00-index … 27-settings，device 缩放）
├── favicon.ico
├── js/index.js / css/index.css        # 索引页脚本与样式
└── README.md
```

## 页面清单（27）

| 分组 | 页面 | 文件 |
|------|------|------|
| 入口与个人 | 原型索引 | `index.html` |
| | 登录 | `login.html` |
| | 工作台 | `dashboard.html` |
| | 个人资料 | `profile.html` |
| | 账户设置 | `settings.html` |
| Agent | 列表 / 新建 / 详情 / 版本历史 / 运行监控 | `agents.html`（`#create` `#detail` `#versions` `#monitor`） |
| 模型 | 模型管理 / 模型供应商 | `models.html` / `models-providers.html` |
| Prompt | Prompt 管理 | `prompts.html` |
| 知识库 | 知识库列表 / 知识库详情 | `knowledge.html` / `knowledge-detail.html` |
| 工具 | 工具管理 | `tools.html` |
| 对话 | 对话日志 / 对话详情（链路追踪） | `conversations.html` / `conversation-detail.html` |
| 统计 | 用量统计 / 费用分析 / 效果评估 | `analytics.html` / `analytics-costs.html` / `analytics-evaluation.html` |
| 系统 | 用户 / 角色 / 权限 / API 密钥 / 审计 / 告警 / 系统配置 | `system-*.html` |

## 视觉体系：霜蓝（Frost Blue）

定位商用科技风：深海军蓝侧栏 + 冰蓝工作区，主操作用霜蓝 `#2e6bd6`，数据系列配青蓝 `#3e9db5`。全站不使用红/粉/洋红等警示性或另类颜色；删除等破坏性操作采用琥珀描边按钮，并与"解析失败""已过期"等状态共用琥珀语义色，靠上下文区分。

| 令牌 | 值 | 用途 |
|------|----|------|
| `--canvas` | `#eef3f9` | 工作区底色 |
| `--navy-1/2` | `#0d2033` → `#12283f` | 侧栏渐变 |
| `--azure` | `#2e6bd6` | 主操作色 |
| `--teal` | `#3e9db5` | 数据强调色 |
| `--ok` / `--warn` / `--fail` | `#2f8f6b` / `#b07f2a` / `#b0602a` | 成功 / 警告 / 失败（均为低饱和冷调） |

字体：标题与数字用 Space Grotesk（拉丁）+ 系统中文黑体；数据列使用等宽数字（表格对齐）。

## RBAC 角色模拟

顶栏右侧可切换三种演示身份（存于 `localStorage.rc_proto_role`，权限编码对齐 `PROJECT_SPEC_V3` §5.5；operator/viewer 权限集按 `docs/design/plans/overview-plan.md` §6（D-05 裁定）实现：operator 无任何 `:delete`（37 项）、viewer 只读（12 项））：

| 角色 | 可见操作 |
|------|----------|
| 管理员 admin（超管） | 全部按钮与系统管理写操作 |
| 运营人员 operator | 业务模块全部非删除操作；系统三页只读；**无任何删除按钮** |
| 只读访客 viewer | 仅各模块列表/详情；新建、编辑、启停、删除、发布、测试全部隐藏 |

按钮通过 `data-perm="权限编码"` 声明，无权限时**从 DOM 移除（隐藏而非置灰）**，与前端按钮级权限控制方案一致。

## 交互说明

- 列表页：关键词搜索、下拉/分段筛选、分页均可操作（数据在内存中增删）
- 删除操作：统一确认对话框，确认后从模拟数据中移除并提示
- Agent 版本页：「对比」弹出 diff 视图；「回滚」走确认流程
- 知识库详情：文档 / 分段 / 检索测试 / 配置四个 Tab
- 对话详情：聊天气泡 + 执行链路时间线 + 工具调用 JSON，可进行人工标注
- 图表：悬停显示 tooltip（SVG `<title>`），无 JS 动画依赖
- 侧栏「系统管理」可展开/收起；左下角用户菜单含个人资料 / 账户设置 / 退出

## 响应式与可访问性

- ≥1100px 完整布局；<1100px 侧栏收为图标条；<640px 单列
- 全部交互元素可键盘聚焦（`:focus-visible` 有蓝色聚焦环）
- 尊重 `prefers-reduced-motion`
- 文字与背景对比度满足 WCAG AA（正文 ≥ 4.5:1）

## 与真实前端的关系

本原型镜像了 `app/` 目录下 React 前端的页面结构（路由、服务层字段、RBAC 挂接点），用于视觉与交互评审；不替代真实实现。字段命名与后端 Pydantic Schema（snake_case）、权限编码与 `PROJECT_SPEC_V3` 保持一致。
