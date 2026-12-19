/* 工作台 Dashboard（样板页：演示页面脚本的标准写法） */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon;

  window.RcApp.init({ active: "dashboard", crumbs: [{ label: "工作台", href: "dashboard.html" }] });

  const db = D.DASHBOARD;
  const page = document.getElementById("page");

  page.innerHTML =
    '<div class="page-head"><div class="ph-text">'
    + "<h1>工作台</h1>"
    + '<p class="page-desc">平台整体运行概览。数据为原型模拟数据，统计截至 2026-12-18 09:30。</p>'
    + "</div><div class=\"ph-actions\">"
    + '<span class="tag-dim">今日 09:30 更新</span>'
    + '<button class="btn btn-sm" id="refresh-btn">' + icon("refresh") + "刷新数据</button>"
    + "</div></div>"

    + '<div class="grid-4" style="margin-bottom:16px">'
    + statCard("message", "今日对话量", F.num(db.conversationsToday), "较昨日 " + db.conversationsDelta)
    + statCard("zap", "运行中 Agent", db.agentsRunning + " / " + db.agents, "另有 2 个草稿待发布")
    + statCard("coin", "本月模型费用", F.money(db.costMonth), "较上月 " + db.costDelta)
    + statCard("star", "平均满意度", db.satisfaction.toFixed(1) + " / 5", "基于近 7 天已评价对话")
    + "</div>"

    + '<div class="grid-2">'
    + panel("近 14 天对话量趋势", '<div id="ch-convs"></div>')
    + panel("近 14 天 Token 消耗（万）", '<div id="ch-tokens"></div>')
    + "</div>"

    + '<div class="grid-2">'
    + panel("Agent 对话量 Top 4",
        '<div id="ch-top"></div>'
        + '<div style="margin-top:10px;font-size:13px">'
        + db.agentTop.map(a => '<div style="display:flex;justify-content:space-between;padding:7px 2px;border-bottom:1px solid var(--line)">'
            + '<a class="t-link" href="agents.html">' + a.name + "</a>"
            + '<span class="mono" style="color:var(--ink-2)">' + F.num(a.value) + "</span></div>").join("")
        + "</div>")
    + panel("最近对话",
        '<div class="table-wrap"><table class="table"><thead><tr>'
        + "<th>编号</th><th>Agent</th><th>状态</th><th>耗时</th><th>评价</th></tr></thead><tbody>"
        + db.recentConvs.map(c => "<tr><td class=\"mono\">#" + c.id + "</td><td>" + c.agent
            + "</td><td>" + window.RcApp.badge(D.CONV_STATUS[c.status])
            + "</td><td class=\"mono\">" + c.duration + "s</td><td>" + F.stars(c.rating) + "</td></tr>").join("")
        + "</tbody></table></div>"
        + '<div style="padding:10px 16px;border-top:1px solid var(--line);font-size:13px"><a href="conversations.html">查看全部对话日志 →</a></div>')
    + "</div>";

  function statCard(ic, label, value, delta) {
    return '<div class="stat"><div class="s-label">' + icon(ic) + label + "</div>"
      + '<div class="s-value">' + value + "</div>"
      + '<div class="s-delta">' + delta + "</div></div>";
  }
  function panel(title, body) {
    return '<section class="panel"><div class="panel-head"><h2>' + title + "</h2></div>"
      + '<div class="panel-body">' + body + "</div></section>";
  }

  /* 图表 */
  window.RcCharts.line("ch-convs", {
    labels: D.USAGE_DAYS, unit: "num",
    series: [{ name: "对话量", values: D.USAGE_CONVS, area: true }],
  });
  window.RcCharts.line("ch-tokens", {
    labels: D.USAGE_DAYS, unit: "num",
    series: [{ name: "Token（万）", values: D.USAGE_TOKENS, color: "#3e9db5", area: true }],
  });
  window.RcCharts.bar("ch-top", {
    labels: db.agentTop.map(a => a.name.replace(/助手|专家|创作/g, "").slice(0, 6)), unit: "num",
    series: [{ name: "对话量", values: db.agentTop.map(a => a.value) }],
  });

  document.getElementById("refresh-btn").addEventListener("click", () => {
    window.RcApp.toast("数据已刷新", "ok");
  });

  window.RcApp.applyPerms();
})();
