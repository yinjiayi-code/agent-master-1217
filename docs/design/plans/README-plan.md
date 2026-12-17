# V2 设计计划书索引（RBAC 授权补全）

> 基线：`docs/prd/PROJECT_SPEC_V2.md`（PRD V2.0-draft）
> 生成日期：2026-12-17 ｜ 状态：待终审
> 范围：V2 = 把 RBAC 从"有数据模型"补全为"真正生效的访问控制"（PRD §2.1 G1–G8）。本目录为架构设计、UI 设计、数据库设计（概念模型 + 物理模型）与按模块拆分的实现计划书。
> 约定：本目录**只有文档，没有代码**。计划书内的代码块是"接口签名 + 测试断言"，不是实现。

## 一、计划书清单

| # | 计划书 | 类型 | 覆盖 PRD 章节 |
|---|--------|------|---------------|
| 0 | [overview-plan.md](overview-plan.md) | **概要设计**：架构总览、UI 页面与权限可见性设计、概念模型（类图）+ 物理模型（ER 图与表定义）、全局约束、跨模块接口契约（唯一权威）、全局用例序列图、验收追溯矩阵 | §1–§8 全部 |
| 1 | [permission-core-plan.md](permission-core-plan.md) | 后端权限内核：`require_permission` 工厂、权限聚合函数、`GET /auth/permissions`、权限目录常量、测试基建 conftest | §5.1、§5.5、§8.1(1)(3) |
| 2 | [permission-data-plan.md](permission-data-plan.md) | 权限数据层：56 条权限目录、3 个预置角色与映射、演示账号、旧通配码清理、`bootstrap_db.py` 陈旧种子检测 | §5.2、§5.4、§7 |
| 3 | [api-permission-wiring-plan.md](api-permission-wiring-plan.md) | 73 个业务路由逐一挂接权限校验 + 登录态一致性修复（业务码 401 识别、禁止自删账号）+ 路由全覆盖守护测试 | §5.1、§5.3、§8.1(2)(4) |
| 4 | [frontend-permission-foundation-plan.md](frontend-permission-foundation-plan.md) | 前端权限基础设施：权限目录镜像、登录后拉取与 localStorage 缓存、`permissionStore`、`usePermission`/`Authorized`、apiClient 业务码 401/403 处理 | §6.1、§6.4 |
| 5 | [frontend-menu-guard-plan.md](frontend-menu-guard-plan.md) | 侧边栏与系统子菜单按权限动态过滤、面包屑同步、登录态过期判定（与后端 401 对齐） | §6.2 |
| 6 | [frontend-button-controls-plan.md](frontend-button-controls-plan.md) | 全部业务页面写操作按钮的权限挂接（隐藏而非禁用） | §6.3 |

## 二、执行顺序与依赖

```
overview（只读文档，不产生代码；执行任何模块计划书时必须同时携带它）
   │
   ▼
1 permission-core ──── 权限目录常量 / get_user_permission_codes / require_permission / GET /auth/permissions / conftest
   │
   ├──────────────► 2 permission-data（依赖 1 的 PERMISSION_CATALOG 与 conftest）
   │
   └──────────────► 3 api-permission-wiring（依赖 1 的工厂与 conftest；与 2 可并行）
                          │
1…3 完成 ────────────────►4 frontend-permission-foundation（依赖后端 GET /auth/permissions 可用）
                          │
                          ├─► 5 frontend-menu-guard（依赖 4 的 permissionStore）
                          │
                          └─► 6 frontend-button-controls（依赖 4 的 usePermission/Authorized；与 5 可并行）
```

全部完成后执行总验收：PRD §8.2 六条验收清单 + PRD §8.1 四类测试（追溯矩阵见 overview-plan.md §9）。

## 三、命名与阅读约定

- 每个计划书**独立可执行**：自带 Goal / 约束 / 文件结构 / 用例交互设计 / 任务分解（Files / Interfaces / 步骤）。
- 后端计划书遵循 TDD 顺序（先写失败测试 → 跑到失败 → 最小实现 → 跑到通过 → 提交）。
- 前端无测试运行器（`app/package.json` 无 test 脚本，Vitest 未引入），因此每个前端任务以 `npm run build` + `npm run lint` + 浏览器验收步骤作为关卡（见各计划书 Review Focus）。
- 接口签名以 **overview-plan.md §7「跨模块接口契约」** 为唯一权威；各计划书 Interfaces 块必须与其一致，不得另立名字。
- 提交约定（仓库强制）：提交为单行中文摘要且**消息由用户指定**；计划书各任务的 Commit 步骤只列 `git add` 的目标文件与占位说明，不自拟消息。
- 权限编码、角色权限集、路由映射的**完整清单**在 overview-plan.md §4/§5/§6，各计划书引用而不重复列举。

## 四、侦查修正记录（已核实的、与 PRD 表述不一致的事实）

这些是在写计划书前对 `src/`、`app/`、`init_data.py`、`test/`、alembic 实测得到的结论。计划书按**代码现状**写，PRD 表述需要修正的地方在此逐条列出，供终审时确认。

| # | PRD 表述 | 实测事实 | 计划书处置 |
|---|----------|----------|-----------|
| 1 | §2.1/§5.3 "全部 **75** 个业务路由" | 全仓库共 **76** 个路由装饰器；去掉 `POST /auth/login` 与 2 个 captcha 路由后 = **73 个业务路由**；且 §5.3 自身的映射表行数即 73（其中"角色（6）"实际列了 7 行） | 统一按 **73** 计算与验收（api-permission-wiring-plan.md §2） |
| 2 | §5.4 "operator = 全部业务模块权限" 与 §8.2 "operator 删除 Agent 按钮不可见、`DELETE /agents/{id}` → 403" | 两句话互相矛盾：若 operator 有 `agent:delete`，验收第 2 条必然失败 | **采用验收清单**：operator 不含任何 `:delete` 编码（37 条），见 overview-plan.md §5 D-05 |
| 3 | §5.4 viewer 名单只加 `knowledge:segment:read` | KB 详情页的文档列表是只读面，缺 `knowledge:document:read` 会让 viewer 的"各模块列表/详情"验收不完整 | viewer 追加 `knowledge:document:read`（共 13 条），记为 D-06 |
| 4 | §5.1 "实现时验证 `db.get(User, id)` 是否已覆盖 roles→permissions 两级" | 已覆盖：`User.roles`（`src/modules/user/model.py:21-25`）与 `Role.permissions`（`src/modules/role/model.py:20-25`）均为 `lazy="selectin"`，`_tmp_check_perms.py` 实测可读 | 仍**不依赖**懒加载属性，聚合改为显式 join（每请求少 1 次 SELECT），见 D-07 与 permission-core Task 2 |
| 5 | §7 "`bootstrap_db.py` …提示**或自动**重建" | `bootstrap_db.py` 是 `start.bat` 第 [3/5] 步每天必经的脚本，自动重建会连带清空 `user_roles`（现库中 `zhangsan`/`lisi` 的角色绑定会被抹掉） | 选择**只提示不自动重建**：检测到陈旧种子时打印 `python init_data.py --force-auth` 指令，由人决定，见 permission-data Task 4 |
| 6 | §8.1(4) "现有 `test_jwt.py` 等全部通过"、§8.2 "`pytest` 全绿" | 现状 `pytest` 有 **3 个红灯**：`test_sample.py::test_add_fail`（注释写明"故意写错的断言"）、`test_jwt.py::test_my_token`（硬编码 token 的 `exp≈2026-03-17` 已过期）、`test_file_uploader.py::test_upload`（连本机没有的 MinIO 与 `C:\Users\53409\Desktop\aaa.png`） | 由 permission-core Task 6 修复；**不新增** pytest 配置文件，`@pytest.mark.asyncio` 写法保持现状 |
| 7 | — | `GET /api/v1/captcha` 返回 `{key, image}`；`POST /captcha` 是"校验验证码"接口（`src/modules/captcha/api.py:28`），登录不走它 | 白名单与用例按此写 |
| 8 | — | `code` 字段是各模块自定义的混合编码带：10001–10004（auth/captcha 且 10002 冲突）、30001 被"权限码已存在"和"用户不存在"共用、role 服务 5 处 `BizException` 只传 message 落到默认 400；**403 目前全仓库未被占用** | V2 只占用 `401`/`403` 两个既有语义值，不触碰其他业务码（见 overview §6 D-03） |
| 9 | — | 前端完全没有权限概念：无 `user_permissions` 键、无 `services/permission.ts`、`DashboardLayout` 两个菜单数组无 permission 字段、`AuthGuard` 只判断 token 存在 | 计划书按"从零新增"写 |
| 10 | — | 前端 `apiAuthService`/`apiAuthService.getCaptcha` 用文件内私有的 `rawPost`/`rawGet`（`app/src/services/api/auth.ts:23-43`），绕过 `apiClient`；`app/src/pages/model/Test.tsx:100` 读 `localStorage['token']`——这个键从来没被写过，真实键是 `access_token` | 前者保持现状并在 §6.4 说明影响；后者列入 Review Focus R-10 顺手修复（D-11） |
| 11 | — | 前端三套权限词汇互不相通：`init_data.py` 12 条（含 `agent:*`）、`mock/data/system.ts` 25 条、`types/system.ts` 的 `{module, actions[]}` 形态 | 以 PRD 56 条为唯一权威；mock 目录对齐 56 条；`ApiKey.permissions` 等 V1 mock 残留不动（V3 再清） |
| 12 | — | 后端无 `conversation`/`analytics`/`dashboard` 模块，前端这三类页面在真实模式下请求 404 | 与 PRD §6.2 一致：这两个菜单本期不接权限（保持任意登录用户可见） |
| 13 | — | alembic head 为 `d858feccac09`，`permissions/roles/role_permissions/user_roles` 由 `4b88a7dc3af1` 建立；`code String(100)` 装得下最长编码 `knowledge:document:upload`（26 字符） | V2 **不需要**新迁移（PRD §7 一致）；`Permission` 不加 `module` 列（D-04） |

## 五、终审时需要人确认的 4 个决定

计划书写到"签名级别"意味着这 4 件事已经定了，终审时若不同意，改的只是对应计划书的一处小节：

1. **D-05 operator 无任何 `:delete` 编码**（PRD §5.4 与 §8.2 矛盾，取了验收清单那一侧）。
2. **D-02 403 沿用 HTTP 200 + 业务码 403**（PRD §11.2 已请求表态）；同时把前端 `handleResponse` 的**业务码 401** 也接上跳登录逻辑（现状只认 HTTP 401，是真实缺陷）。
3. **D-08 权限缓存落 localStorage**（PRD §6.1 指定），并在每次受保护页面加载时校验 token 的 `exp`（PRD 未提，但不做会导致"过期 token 下菜单齐全、按钮全可见"）。
4. **D-10 `bootstrap_db.py` 陈旧种子只提示不自动重建**（理由见表 4 第 5 行）。
