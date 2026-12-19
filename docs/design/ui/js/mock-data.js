/* ==========================================================================
   融创Agent平台 UI 原型 — 模拟数据
   ========================================================================== */
window.RcData = (function () {
  "use strict";

  /* —— 56 条权限编码（与 PROJECT_SPEC_V3 §5.5 一致） —— */
  const PERMISSIONS = [
    ["agent:read", "查看 Agent"], ["agent:create", "创建 Agent"], ["agent:update", "编辑 Agent"], ["agent:delete", "删除 Agent"],
    ["agent:run", "启动/停止 Agent"], ["agent:publish", "发布版本"], ["agent:version", "查看版本历史"], ["agent:rollback", "回滚版本"],
    ["model:read", "查看模型"], ["model:create", "创建模型"], ["model:update", "编辑模型"], ["model:delete", "删除模型"],
    ["provider:read", "查看供应商"], ["provider:create", "创建供应商"], ["provider:update", "编辑供应商"], ["provider:delete", "删除供应商"], ["provider:test", "测试连接"],
    ["prompt:read", "查看 Prompt"], ["prompt:create", "创建 Prompt"], ["prompt:update", "编辑 Prompt"], ["prompt:delete", "删除 Prompt"], ["prompt:publish", "发布新版本"], ["prompt:rollback", "回滚版本"],
    ["knowledge:read", "查看知识库"], ["knowledge:create", "创建知识库"], ["knowledge:update", "编辑知识库"], ["knowledge:delete", "删除知识库"], ["knowledge:config", "编辑检索配置"],
    ["knowledge:document:upload", "上传文档"], ["knowledge:document:read", "查看文档"], ["knowledge:document:delete", "删除文档"], ["knowledge:document:retry", "重试解析"],
    ["knowledge:segment:read", "查看分段"], ["knowledge:segment:update", "编辑分段"], ["knowledge:segment:delete", "删除分段"],
    ["knowledge:retrieval-test", "检索测试"],
    ["tool:read", "查看工具"], ["tool:create", "创建工具"], ["tool:update", "编辑工具"], ["tool:delete", "删除工具"], ["tool:enable", "启用/禁用工具"], ["tool:test", "测试工具"],
    ["system:user:list", "查看用户"], ["system:user:create", "创建用户"], ["system:user:update", "编辑用户"], ["system:user:delete", "删除用户"], ["system:user:assign-role", "分配角色"],
    ["system:role:list", "查看角色"], ["system:role:create", "创建角色"], ["system:role:update", "编辑角色"], ["system:role:delete", "删除角色"], ["system:role:assign-permission", "分配权限"],
    ["system:permission:list", "查看权限"], ["system:permission:create", "创建权限"], ["system:permission:update", "编辑权限"], ["system:permission:delete", "删除权限"],
  ];
  const ALL_PERMS = PERMISSIONS.map(p => p[0]);
  const BIZ_PERMS = ALL_PERMS.filter(c => !c.startsWith("system:"));
  /* operator：业务模块全部非删除权限 + 系统三页只读，不含任何 :delete */
  const BIZ_NO_DELETE = BIZ_PERMS.filter(c => !c.endsWith(":delete"));

  const ROLES = {
    admin: {
      code: "admin", name: "管理员", is_superuser: true,
      username: "admin", fullname: "周正", email: "admin@rongchuang.ai",
      perms: ALL_PERMS,
    },
    operator: {
      code: "operator", name: "运营人员", is_superuser: false,
      username: "operator", fullname: "李宁", email: "lining@rongchuang.ai",
      perms: BIZ_NO_DELETE.concat(["system:user:list", "system:role:list", "system:permission:list"]),
    },
    viewer: {
      code: "viewer", name: "只读访客", is_superuser: false,
      username: "viewer", fullname: "王倩", email: "wangqian@rongchuang.ai",
      perms: ["agent:read", "model:read", "provider:read", "prompt:read", "knowledge:read", "tool:read",
              "knowledge:document:read", "knowledge:segment:read", "agent:version",
              "system:user:list", "system:role:list", "system:permission:list"],
    },
  };

  /* —— Agent —— */
  const AGENTS = [
    { id: 1, name: "智能客服助手", desc: "面向 C 端用户的售前咨询与售后服务，接入 FAQ 知识库与工单工具", status: "running", version: "v2.3", model: "qwen-plus", tools: ["工单查询", "网页搜索"], conversations: 3821, successRate: 94.2, updatedAt: "2026-12-16 14:32", createdBy: "李宁" },
    { id: 2, name: "文档问答专家", desc: "针对产品手册与合规制度库的精准问答，回答附引用来源", status: "running", version: "v1.8", model: "deepseek-chat", tools: ["网页搜索"], conversations: 1264, successRate: 91.7, updatedAt: "2026-12-15 10:05", createdBy: "周正" },
    { id: 3, name: "会议纪要生成器", desc: "输入会议录音转写文本，自动提炼议题、结论与行动项", status: "stopped", version: "v1.2", model: "glm-4-plus", tools: [], conversations: 318, successRate: 88.4, updatedAt: "2026-12-12 17:48", createdBy: "李宁" },
    { id: 4, name: "数据分析师", desc: "对接内部报表接口，回答经营数据问题并生成图表结论", status: "running", version: "v0.9", model: "gpt-4o", tools: ["代码执行器", "工单查询"], conversations: 542, successRate: 86.1, updatedAt: "2026-12-14 09:21", createdBy: "周正" },
    { id: 5, name: "营销文案创作", desc: "按品牌调性生成投放文案，支持多轮改写与风格切换", status: "draft", version: "v0.3", model: "gpt-4o", tools: [], conversations: 0, successRate: null, updatedAt: "2026-12-17 16:12", createdBy: "王倩" },
    { id: 6, name: "代码审查助手", desc: "对提交的代码片段做规范与安全审查，给出修改建议", status: "stopped", version: "v1.1", model: "deepseek-chat", tools: ["代码执行器"], conversations: 205, successRate: 90.0, updatedAt: "2026-12-10 11:36", createdBy: "周正" },
    { id: 7, name: "招聘筛选助手", desc: "解析简历并对照岗位要求打分，输出面试建议", status: "draft", version: "v0.2", model: "qwen-max", tools: [], conversations: 0, successRate: null, updatedAt: "2026-12-13 15:54", createdBy: "李宁" },
    { id: 8, name: "财报解读助手", desc: "上传财报 PDF 后生成结构化解读与同比分析", status: "running", version: "v1.5", model: "qwen-max", tools: ["OCR识别", "网页搜索"], conversations: 431, successRate: 92.8, updatedAt: "2026-12-16 20:07", createdBy: "王倩" },
  ];
  const AGENT_STATUS = { running: ["运行中", "ok"], stopped: ["已停止", "warn"], draft: ["草稿", "info"] };

  const AGENT_VERSIONS = [
    { ver: "v2.3", publishedAt: "2026-12-16 14:32", publisher: "李宁", note: "调整兜底话术；检索 topK 由 4 提升至 6", current: true },
    { ver: "v2.2", publishedAt: "2026-12-02 09:18", publisher: "周正", note: "接入工单查询工具，新增转人工判定", current: false },
    { ver: "v2.1", publishedAt: "2026-11-19 13:44", publisher: "李宁", note: "更换基座模型 qwen-turbo → qwen-plus", current: false },
    { ver: "v2.0", publishedAt: "2026-11-05 10:02", publisher: "周正", note: "重构系统 Prompt，明确售后流程边界", current: false },
  ];

  /* —— 模型与供应商 —— */
  const PROVIDERS = [
    { id: 1, name: "阿里云百炼", type: "openai-compatible", endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1", status: "connected", models: 3, updatedAt: "2026-12-10 16:20" },
    { id: 2, name: "OpenAI", type: "openai", endpoint: "https://api.openai.com/v1", status: "connected", models: 2, updatedAt: "2026-12-08 11:02" },
    { id: 3, name: "DeepSeek", type: "openai-compatible", endpoint: "https://api.deepseek.com", status: "connected", models: 2, updatedAt: "2026-12-12 09:40" },
    { id: 4, name: "智谱AI", type: "zhipu", endpoint: "https://open.bigmodel.cn/api/paas/v4", status: "unverified", models: 1, updatedAt: "2026-12-15 14:11" },
    { id: 5, name: "本地 vLLM 集群", type: "openai-compatible", endpoint: "http://10.20.30.4:8000/v1", status: "disconnected", models: 1, updatedAt: "2026-12-17 08:53" },
  ];
  const PROVIDER_STATUS = { connected: ["已连通", "ok"], unverified: ["未验证", "warn"], disconnected: ["连接失败", "fail"] };

  const MODELS = [
    { id: 1, name: "qwen-plus", provider: "阿里云百炼", type: "LLM", status: "enabled", context: "128K", priceIn: 0.8, priceOut: 2.0, updatedAt: "2026-12-10 16:25" },
    { id: 2, name: "qwen-max", provider: "阿里云百炼", type: "LLM", status: "enabled", context: "32K", priceIn: 2.4, priceOut: 9.6, updatedAt: "2026-12-10 16:25" },
    { id: 3, name: "text-embedding-v3", provider: "阿里云百炼", type: "Embedding", status: "enabled", context: "8K", priceIn: 0.5, priceOut: 0, updatedAt: "2026-12-06 10:12" },
    { id: 4, name: "gpt-4o", provider: "OpenAI", type: "LLM", status: "enabled", context: "128K", priceIn: 18.0, priceOut: 72.0, updatedAt: "2026-12-08 11:10" },
    { id: 5, name: "gpt-4o-mini", provider: "OpenAI", type: "LLM", status: "disabled", context: "128K", priceIn: 1.1, priceOut: 4.4, updatedAt: "2026-11-28 15:33" },
    { id: 6, name: "deepseek-chat", provider: "DeepSeek", type: "LLM", status: "enabled", context: "64K", priceIn: 0.5, priceOut: 2.0, updatedAt: "2026-12-12 09:45" },
    { id: 7, name: "glm-4-plus", provider: "智谱AI", type: "LLM", status: "enabled", context: "128K", priceIn: 5.0, priceOut: 5.0, updatedAt: "2026-12-15 14:15" },
    { id: 8, name: "qwen2.5-72b-local", provider: "本地 vLLM 集群", type: "LLM", status: "disabled", context: "32K", priceIn: 0, priceOut: 0, updatedAt: "2026-12-17 08:55" },
  ];
  const MODEL_STATUS = { enabled: ["已启用", "ok"], disabled: ["已停用", "warn"] };

  /* —— Prompt —— */
  const PROMPTS = [
    { id: 1, name: "客服系统提示词 v5", scene: "智能客服", status: "published", version: "v5.2", agents: ["智能客服助手"], updatedAt: "2026-12-16 14:20", variables: ["{{company}}", "{{business_hours}}", "{{escalation_path}}"] },
    { id: 2, name: "文档引用问答模板", scene: "知识库问答", status: "published", version: "v3.0", agents: ["文档问答专家", "财报解读助手"], updatedAt: "2026-12-14 10:30", variables: ["{{context}}", "{{citation_format}}"] },
    { id: 3, name: "会议纪要提炼模板", scene: "办公协同", status: "published", version: "v2.1", agents: ["会议纪要生成器"], updatedAt: "2026-12-09 18:02", variables: ["{{transcript}}", "{{meeting_type}}"] },
    { id: 4, name: "数据解读输出规范", scene: "数据分析", status: "draft", version: "v0.7", agents: ["数据分析师"], updatedAt: "2026-12-17 09:44", variables: ["{{schema}}", "{{chart_style}}"] },
    { id: 5, name: "品牌文案语气指南", scene: "市场营销", status: "draft", version: "v0.2", agents: ["营销文案创作"], updatedAt: "2026-12-17 16:10", variables: ["{{brand_tone}}", "{{target_audience}}"] },
    { id: 6, name: "代码审查清单", scene: "研发效能", status: "published", version: "v1.4", agents: ["代码审查助手"], updatedAt: "2026-12-11 13:26", variables: ["{{language}}", "{{review_focus}}"] },
  ];
  const PROMPT_STATUS = { published: ["已发布", "ok"], draft: ["草稿", "info"] };

  const PROMPT_VERSIONS = [
    { ver: "v5.2", publishedAt: "2026-12-16 14:20", publisher: "李宁", note: "补充投诉场景安抚话术与升级判定", current: true },
    { ver: "v5.1", publishedAt: "2026-12-04 11:12", publisher: "李宁", note: "收紧回答长度，避免冗长复读", current: false },
    { ver: "v5.0", publishedAt: "2026-11-21 15:38", publisher: "周正", note: "重写角色设定段，明确禁止承诺性表述", current: false },
  ];

  /* —— 知识库 —— */
  const KBS = [
    { id: 1, name: "产品手册库", desc: "全线产品说明书与快速上手指南", embedding: "text-embedding-v3", chunkSize: 500, overlap: 80, topK: 6, docCount: 18, segmentCount: 2143, status: "ready", updatedAt: "2026-12-15 09:12" },
    { id: 2, name: "售后 FAQ 库", desc: "常见问题与标准应答口径", embedding: "text-embedding-v3", chunkSize: 400, overlap: 50, topK: 4, docCount: 6, segmentCount: 486, status: "ready", updatedAt: "2026-12-12 14:36" },
    { id: 3, name: "合规制度库", desc: "内部合规、法务制度文件", embedding: "text-embedding-v3", chunkSize: 600, overlap: 100, topK: 5, docCount: 11, segmentCount: 1677, status: "processing", updatedAt: "2026-12-17 10:02" },
    { id: 4, name: "行业研报库", desc: "第三方行业研究与财报资料", embedding: "text-embedding-v3", chunkSize: 800, overlap: 120, topK: 8, docCount: 9, segmentCount: 1204, status: "ready", updatedAt: "2026-12-13 19:20" },
  ];
  const KB_STATUS = { ready: ["就绪", "ok"], processing: ["索引中", "info"] };

  const DOCUMENTS = [
    { id: 101, kb: 1, name: "X300 用户手册 v4.pdf", size: "8.4 MB", status: "completed", segments: 342, uploadedAt: "2026-12-15 09:12", uploadedBy: "周正" },
    { id: 102, kb: 1, name: "S2 快速上手指南.docx", size: "1.2 MB", status: "completed", segments: 96, uploadedAt: "2026-12-14 15:40", uploadedBy: "李宁" },
    { id: 103, kb: 1, name: "配件兼容清单.xlsx", size: "380 KB", status: "processing", segments: 0, uploadedAt: "2026-12-17 09:55", uploadedBy: "李宁" },
    { id: 104, kb: 2, name: "退换货政策 FAQ.md", size: "42 KB", status: "completed", segments: 74, uploadedAt: "2026-12-12 14:36", uploadedBy: "李宁" },
    { id: 105, kb: 2, name: "常见故障处理手册.pdf", size: "3.6 MB", status: "completed", segments: 210, uploadedAt: "2026-12-12 14:30", uploadedBy: "周正" },
    { id: 106, kb: 3, name: "数据安全管理办法.pdf", size: "2.1 MB", status: "failed", segments: 0, uploadedAt: "2026-12-17 10:02", uploadedBy: "王倩", error: "扫描版 PDF 无法提取文本" },
    { id: 107, kb: 3, name: "员工合规手册 2026.docx", size: "1.8 MB", status: "processing", segments: 0, uploadedAt: "2026-12-17 09:48", uploadedBy: "王倩" },
  ];
  const DOC_STATUS = { completed: ["已完成", "ok"], processing: ["解析中", "info"], pending: ["排队中", "info"], failed: ["解析失败", "fail"] };

  const SEGMENTS = [
    { id: 9001, doc: "X300 用户手册 v4.pdf", no: 12, content: "第三章 电池保养：请勿在 0℃ 以下环境中长时间使用设备；建议每月完成一次完整充放电以校准电量显示……", tokens: 212, updatedAt: "2026-12-15 09:18" },
    { id: 9002, doc: "X300 用户手册 v4.pdf", no: 13, content: "第三章 电池保养（续）：如设备长期闲置，请将电量保持在 40%–60% 区间，并置于干燥阴凉处存放……", tokens: 186, updatedAt: "2026-12-15 09:18" },
    { id: 9003, doc: "退换货政策 FAQ.md", no: 3, content: "Q：七天无理由退换需要满足什么条件？A：商品未经使用、配件与包装完整，自签收之日起 7 个自然日内提交申请……", tokens: 158, updatedAt: "2026-12-12 14:40" },
    { id: 9004, doc: "退换货政策 FAQ.md", no: 4, content: "Q：定制商品可以退换吗？A：定制类商品因个性化属性不支持无理由退换，质量问题除外……", tokens: 132, updatedAt: "2026-12-12 14:40" },
    { id: 9005, doc: "常见故障处理手册.pdf", no: 21, content: "故障代码 E07：联网指示灯闪烁但无法连接。处理步骤：1) 确认网络制式支持；2) 重启设备；3) 若仍失败联系售后……", tokens: 204, updatedAt: "2026-12-12 14:33" },
    { id: 9006, doc: "S2 快速上手指南.docx", no: 2, content: "开箱检查清单：主机 ×1、电源适配器 ×1、说明书 ×1。首次开机需完成时区与语言设置……", tokens: 118, updatedAt: "2026-12-14 15:44" },
  ];

  /* —— 工具 —— */
  const TOOLS = [
    { id: 1, name: "网页搜索", type: "api", desc: "调用搜索接口获取实时网页摘要", status: "enabled", calls: 12840, latency: 820, successRate: 98.6, updatedAt: "2026-12-15 11:22" },
    { id: 2, name: "计算器", type: "builtin", desc: "四则运算与常用函数计算", status: "enabled", calls: 5633, latency: 45, successRate: 100, updatedAt: "2026-11-02 10:00" },
    { id: 3, name: "天气查询", type: "api", desc: "按城市查询实时天气与未来三日预报", status: "enabled", calls: 942, latency: 310, successRate: 99.2, updatedAt: "2026-11-20 16:48" },
    { id: 4, name: "汇率换算", type: "api", desc: "主流货币实时汇率换算", status: "disabled", calls: 187, latency: 420, successRate: 91.4, updatedAt: "2026-12-01 09:35" },
    { id: 5, name: "OCR 识别", type: "api", desc: "对上传图片执行文字识别", status: "enabled", calls: 3102, latency: 1540, successRate: 96.8, updatedAt: "2026-12-09 14:10" },
    { id: 6, name: "邮件发送", type: "custom", desc: "通过企业 SMTP 网关发送邮件通知", status: "disabled", calls: 64, latency: 980, successRate: 88.9, updatedAt: "2026-12-05 17:20" },
    { id: 7, name: "工单查询", type: "custom", desc: "对接内部工单系统，查询工单状态与处理记录", status: "enabled", calls: 2716, latency: 260, successRate: 99.6, updatedAt: "2026-12-11 10:44" },
    { id: 8, name: "代码执行器", type: "builtin", desc: "在沙箱中执行 Python 片段并返回结果", status: "enabled", calls: 1883, latency: 640, successRate: 95.1, updatedAt: "2026-12-08 13:52" },
  ];
  const TOOL_STATUS = { enabled: ["已启用", "ok"], disabled: ["已禁用", "warn"] };
  const TOOL_TYPE = { builtin: "内置", api: "API", custom: "自定义" };

  /* —— 对话日志 —— */
  const CONVERSATIONS = [
    { id: 5001, agent: "智能客服助手", user: "访客-8214", channel: "Web", status: "success", msgs: 8, tokens: 3260, cost: 0.94, duration: 42, rating: 5, startedAt: "2026-12-18 09:12" },
    { id: 5002, agent: "文档问答专家", user: "李宁", channel: "API", status: "success", msgs: 4, tokens: 2104, cost: 0.52, duration: 18, rating: 4, startedAt: "2026-12-18 08:47" },
    { id: 5003, agent: "智能客服助手", user: "访客-3902", channel: "Web", status: "failed", msgs: 6, tokens: 2841, cost: 0.81, duration: 55, rating: 1, startedAt: "2026-12-17 22:31", error: "工具调用超时：工单查询" },
    { id: 5004, agent: "数据分析师", user: "周正", channel: "Web", status: "success", msgs: 12, tokens: 8904, cost: 3.12, duration: 96, rating: 5, startedAt: "2026-12-17 16:04" },
    { id: 5005, agent: "财报解读助手", user: "王倩", channel: "API", status: "success", msgs: 5, tokens: 6120, cost: 1.98, duration: 61, rating: 4, startedAt: "2026-12-17 14:22" },
    { id: 5006, agent: "会议纪要生成器", user: "李宁", channel: "Web", status: "success", msgs: 3, tokens: 4310, cost: 0.86, duration: 27, rating: 3, startedAt: "2026-12-17 11:40" },
    { id: 5007, agent: "智能客服助手", user: "访客-1177", channel: "Web", status: "success", msgs: 10, tokens: 4027, cost: 1.16, duration: 63, rating: 4, startedAt: "2026-12-17 10:15" },
    { id: 5008, agent: "代码审查助手", user: "周正", channel: "API", status: "failed", msgs: 2, tokens: 1102, cost: 0.31, duration: 12, rating: 2, startedAt: "2026-12-16 19:08", error: "模型返回格式异常" },
    { id: 5009, agent: "文档问答专家", user: "王倩", channel: "Web", status: "success", msgs: 7, tokens: 3566, cost: 0.89, duration: 39, rating: 5, startedAt: "2026-12-16 15:33" },
  ];
  const CONV_STATUS = { success: ["成功", "ok"], failed: ["失败", "fail"], running: ["进行中", "info"] };

  const CONVO_MESSAGES = [
    { role: "user", text: "X300 的电池可以自行更换吗？保修会不会失效？", time: "09:12:04" },
    { role: "agent", text: "根据《X300 用户手册》，电池属于非用户可自行拆解部件，自行更换将导致保修失效。如需更换，建议前往官方服务点，保内更换免费。", time: "09:12:09", refs: "产品手册库 · 第 3 章 · 片段 9001", tools: "knowledge.search" },
    { role: "user", text: "那我怎么查询最近的服务点？另外我的订单号是 SO-202611-0834。", time: "09:12:41" },
    { role: "agent", text: "已为您查询：最近的官方服务点为「滨江服务中心（江南大道 218 号）」，营业至 18:00。您的订单 SO-202611-0834 剩余保修期 187 天，可直接前往办理。", time: "09:12:55", tools: "工单查询" },
    { role: "user", text: "好的，周末正常营业吗？", time: "09:13:20" },
    { role: "agent", text: "滨江服务中心周六 10:00–17:00 正常营业，周日休息。建议出发前电话确认，避免临时调整。", time: "09:13:26", refs: "售后 FAQ 库 · 片段 9004" },
  ];

  /* —— 系统管理 —— */
  const USERS = [
    { id: 1, username: "admin", fullname: "周正", email: "admin@rongchuang.ai", roles: ["admin"], status: "active", is_superuser: true, lastLogin: "2026-12-18 08:58" },
    { id: 2, username: "operator", fullname: "李宁", email: "lining@rongchuang.ai", roles: ["operator"], status: "active", is_superuser: false, lastLogin: "2026-12-18 09:02" },
    { id: 3, username: "viewer", fullname: "王倩", email: "wangqian@rongchuang.ai", roles: ["viewer"], status: "active", is_superuser: false, lastLogin: "2026-12-17 17:36" },
    { id: 4, username: "zhang.wei", fullname: "张伟", email: "zhangwei@rongchuang.ai", roles: ["operator"], status: "active", is_superuser: false, lastLogin: "2026-12-16 10:21" },
    { id: 5, username: "chen.mo", fullname: "陈默", email: "chenmo@rongchuang.ai", roles: ["viewer"], status: "disabled", is_superuser: false, lastLogin: "2026-11-30 14:09" },
  ];
  const USER_STATUS = { active: ["正常", "ok"], disabled: ["已停用", "warn"] };

  const ROLE_SUMMARY = [
    { code: "admin", name: "管理员", desc: "平台最高权限，覆盖全部 56 项权限", users: 1, perms: 56 },
    { code: "operator", name: "运营人员", desc: "业务模块操作权限（不含删除），系统管理只读", users: 2, perms: 37 },
    { code: "viewer", name: "只读访客", desc: "各模块列表与详情查看权限", users: 2, perms: 12 },
  ];

  const API_KEYS = [
    { id: 1, name: "生产环境密钥", key: "rc_live_7f3a••••••••••••8c21", scopes: ["chat", "knowledge:read"], status: "active", createdAt: "2026-10-12", lastUsed: "2026-12-18 09:14", expires: "2027-10-12" },
    { id: 2, name: "测试环境密钥", key: "rc_test_b18d••••••••••••40af", scopes: ["chat", "knowledge:read", "analytics:read"], status: "active", createdAt: "2026-11-01", lastUsed: "2026-12-17 20:31", expires: "2027-05-01" },
    { id: 3, name: "合作方对接密钥", key: "rc_live_0ec9••••••••••••72b4", scopes: ["chat"], status: "expired", createdAt: "2025-12-20", lastUsed: "2026-12-19 (已过期)", expires: "2026-12-20" },
    { id: 4, name: "数据看板密钥", key: "rc_live_55a2••••••••••••e9d0", scopes: ["analytics:read"], status: "revoked", createdAt: "2026-08-15", lastUsed: "2026-10-02", expires: "—", revokedAt: "2026-10-03" },
  ];
  const KEY_STATUS = { active: ["有效", "ok"], expired: ["已过期", "warn"], revoked: ["已吊销", "fail"] };

  const AUDIT_LOG = [
    { time: "2026-12-18 09:14", actor: "admin", action: "登录系统", target: "—", result: "成功" },
    { time: "2026-12-18 09:02", actor: "operator", action: "登录系统", target: "—", result: "成功" },
    { time: "2026-12-18 08:57", actor: "viewer", action: "尝试创建知识库", target: "knowledge:create", result: "拒绝 403" },
    { time: "2026-12-17 19:40", actor: "operator", action: "发布 Agent 版本", target: "智能客服助手 v2.3", result: "成功" },
    { time: "2026-12-17 16:12", actor: "viewer", action: "创建 Agent", target: "营销文案创作", result: "拒绝 403" },
    { time: "2026-12-17 10:02", actor: "admin", action: "上传文档", target: "合规制度库 / 数据安全管理办法.pdf", result: "解析失败" },
    { time: "2026-12-16 14:20", actor: "operator", action: "发布 Prompt", target: "客服系统提示词 v5.2", result: "成功" },
    { time: "2026-12-15 14:11", actor: "admin", action: "修改供应商配置", target: "智谱AI", result: "成功" },
    { time: "2026-12-12 09:45", actor: "admin", action: "创建模型", target: "deepseek-chat", result: "成功" },
    { time: "2026-12-10 16:25", actor: "admin", action: "修改模型价格", target: "qwen-plus", result: "成功" },
  ];

  const ALERTS = [
    { id: 1, name: "对话失败率告警", metric: "对话失败率", condition: "> 5%（近 1 小时）", level: "high", status: "enabled", notify: "邮件 + 站内" },
    { id: 2, name: "工具调用超时告警", metric: "工具平均延迟", condition: "> 3000ms（近 30 分钟）", level: "medium", status: "enabled", notify: "站内" },
    { id: 3, name: "月度费用预算告警", metric: "本月模型费用", condition: "> ¥8,000", level: "medium", status: "enabled", notify: "邮件" },
    { id: 4, name: "供应商连接异常", metric: "供应商连接测试", condition: "连续 2 次失败", level: "high", status: "enabled", notify: "邮件 + 站内" },
    { id: 5, name: "知识库解析积压", metric: "解析中文档数", condition: "> 20", level: "low", status: "disabled", notify: "站内" },
  ];
  const ALERT_LEVEL = { high: ["高", "fail"], medium: ["中", "warn"], low: ["低", "info"] };

  /* —— 统计数据 —— */
  const USAGE_DAYS = ["12-05", "12-06", "12-07", "12-08", "12-09", "12-10", "12-11", "12-12", "12-13", "12-14", "12-15", "12-16", "12-17", "12-18"];
  const USAGE_CONVS = [210, 244, 268, 310, 298, 322, 180, 168, 226, 342, 366, 402, 388, 417];
  const USAGE_TOKENS = [82, 96, 104, 128, 118, 131, 64, 60, 92, 146, 155, 172, 164, 181]; // 万 tokens

  const COST_BY_MODEL = [
    { model: "qwen-plus", cost: 2864.4 },
    { model: "gpt-4o", cost: 5127.8 },
    { model: "deepseek-chat", cost: 1268.2 },
    { model: "qwen-max", cost: 1832.6 },
    { model: "glm-4-plus", cost: 621.4 },
  ];

  const EVAL_ROWS = [
    { agent: "智能客服助手", satisfaction: 4.6, successRate: 94.2, avgRounds: 6.2, transfer: 8.1 },
    { agent: "文档问答专家", satisfaction: 4.4, successRate: 91.7, avgRounds: 4.1, transfer: null },
    { agent: "数据分析师", satisfaction: 4.1, successRate: 86.1, avgRounds: 9.8, transfer: null },
    { agent: "财报解读助手", satisfaction: 4.5, successRate: 92.8, avgRounds: 4.9, transfer: null },
    { agent: "会议纪要生成器", satisfaction: 3.7, successRate: 88.4, avgRounds: 2.4, transfer: null },
    { agent: "代码审查助手", satisfaction: 3.9, successRate: 90.0, avgRounds: 2.1, transfer: null },
  ];

  const DASHBOARD = {
    agents: 8, agentsRunning: 5,
    conversationsToday: 417, conversationsDelta: "+7.4%",
    tokensMonth: "168.2M", knowledgeDocs: 44,
    costMonth: 11714.4, costDelta: "+12.1%",
    successRate: 92.6, satisfaction: 4.4,
    agentTop: [
      { name: "智能客服助手", value: 1420 },
      { name: "文档问答专家", value: 512 },
      { name: "数据分析师", value: 244 },
      { name: "财报解读助手", value: 186 },
    ],
    recentConvs: CONVERSATIONS.slice(0, 6),
  };

  return {
    PERMISSIONS, ALL_PERMS, ROLES,
    AGENTS, AGENT_STATUS, AGENT_VERSIONS,
    PROVIDERS, PROVIDER_STATUS, MODELS, MODEL_STATUS,
    PROMPTS, PROMPT_STATUS, PROMPT_VERSIONS,
    KBS, KB_STATUS, DOCUMENTS, DOC_STATUS, SEGMENTS,
    TOOLS, TOOL_STATUS, TOOL_TYPE,
    CONVERSATIONS, CONV_STATUS, CONVO_MESSAGES,
    USERS, USER_STATUS, ROLE_SUMMARY, API_KEYS, KEY_STATUS, AUDIT_LOG, ALERTS, ALERT_LEVEL,
    USAGE_DAYS, USAGE_CONVS, USAGE_TOKENS, COST_BY_MODEL, EVAL_ROWS, DASHBOARD,
  };
})();
