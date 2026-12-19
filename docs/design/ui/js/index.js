/* 索引页：按分组渲染全部页面入口卡片 */
(function () {
  "use strict";
  const I = window.RcIcons;
  const GROUPS = {
    "g-entry": [
      ["login.html", "登录页", "验证码 + 账号密码登录", "user"],
      ["dashboard.html", "工作台", "运营数据大盘：统计卡 / 趋势图 / 最近对话", "dashboard"],
      ["profile.html", "个人资料", "基本信息与个人统计", "user"],
      ["settings.html", "账户设置", "密码 / 安全 / 通知 / 偏好", "settings"],
    ],
    "g-biz": [
      ["agents.html", "Agent 列表", "筛选、启停、删除确认", "bot"],
      ["agents.html#create", "新建 Agent", "模型参数、知识库与工具编排", "plus"],
      ["agents.html#detail", "Agent 详情", "概览 / 配置 / 最近对话", "eye"],
      ["agents.html#versions", "Agent 版本历史", "版本快照、对比与回滚", "gitbranch"],
      ["agents.html#monitor", "Agent 运行监控", "对话量 / 成功率 / 失败分布", "activity"],
      ["models.html", "模型管理", "模型注册、价格与启停", "brain"],
      ["models-providers.html", "模型供应商", "接入配置与连接测试", "database"],
      ["prompts.html", "Prompt 管理", "模板库、版本与发布", "filetext"],
      ["knowledge.html", "知识库", "RAG 知识库总览", "database"],
      ["knowledge-detail.html", "知识库详情", "文档 / 分段 / 检索测试 / 配置", "layers"],
      ["tools.html", "工具管理", "内置 / API / 自定义工具", "wrench"],
    ],
    "g-data": [
      ["conversations.html", "对话日志", "全量记录检索与标注", "message"],
      ["conversation-detail.html", "对话详情", "聊天气泡 + 执行链路 Trace", "activity"],
      ["analytics.html", "用量统计", "调用量 / Token / 明细", "chart"],
      ["analytics-costs.html", "费用分析", "模型费用与预算控制", "coin"],
      ["analytics-evaluation.html", "效果评估", "满意度与问题分布", "star"],
    ],
    "g-system": [
      ["system-users.html", "用户管理", "CRUD 与角色分配（仅 admin）", "users"],
      ["system-roles.html", "角色权限", "角色列表与权限矩阵", "shield"],
      ["system-permissions.html", "权限管理", "56 条权限编码目录", "key"],
      ["system-api-keys.html", "API 密钥", "签发、吊销与过期", "key"],
      ["system-audit.html", "审计日志", "操作可追溯记录", "clock"],
      ["system-alerts.html", "告警规则", "活跃告警与规则配置", "bell"],
      ["system-settings.html", "系统配置", "全局参数设置", "settings"],
    ],
  };
  Object.keys(GROUPS).forEach(function (gid) {
    document.getElementById(gid).innerHTML = GROUPS[gid].map(function (p) {
      return '<a class="idx-card" href="' + p[0] + '">'
        + '<span class="c-title">' + I.icon(p[3]) + p[1] + "</span>"
        + '<span class="c-desc">' + p[2] + "</span>"
        + '<span class="c-file">' + p[0] + "</span></a>";
    }).join("");
  });
})();
