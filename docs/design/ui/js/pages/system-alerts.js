/* 告警规则（未接权限，按钮全可见） */
(function () {
  "use strict";
  const D = window.RcData, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "system-alerts", crumbs: [{ label: "系统管理", href: "system-alerts.html" }, { label: "告警规则" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>告警规则</h1>'
    + '<p class="page-desc">系统告警的实时监控与规则配置。</p></div>'
    + '<div class="ph-actions"><a class="btn btn-primary" href="#">' + icon("plus") + "创建告警规则</a></div></div>"

    + '<nav class="tabs"><a class="active">活跃告警</a><a href="#">告警规则</a><a href="#">告警历史</a></nav>'

    + '<section class="panel"><div class="panel-head"><h2>活跃告警</h2></div>'
    + '<div class="panel-body"><div style="display:flex;flex-wrap:wrap;gap:12px">'
    + D.ALERTS.map(a => {
      const lv = D.ALERT_LEVEL[a.level];
      return '<section style="flex:1;min-width:240px;background:var(--surface);border:1px solid var(--line);border-radius:8px;padding:14px 16px;position:relative">'
        + '<div style="display:flex;justify-content:space-between;align-items:flex-start"><div>'
        + '<div class="t-main" style="font-size:14px">' + a.name + "</div>"
        + '<div class="t-sub" style="font-size:12px;margin-top:4px">' + a.metric + " · " + a.condition + "</div></div>"
        + "<div>" + badge(lv) + "</div></div>"
        + '<div style="margin-top:12px;font-size:12px;color:var(--ink-2)">' + a.notify + "</div>"
        + '<div style="position:absolute;top:12px;right:12px;display:flex;gap:6px">'
        + '<button class="btn btn-sm btn-ghost">' + icon("checkcircle") + "</button>"
        + '<button class="btn btn-sm btn-ghost">' + icon("bell") + "</button>"
        + "</div></section>";
    }).join("")
    + "</div></div></section>"
    + '<section class="panel" style="margin-top:16px"><div class="panel-head"><h2>告警规则列表</h2></div>'
    + '<div class="panel-body"><div class="table-wrap"><table class="table">'
    + "<thead><tr><th>规则名称</th><th>触发条件</th><th>级别</th><th>通知方式</th><th>状态</th><th style=\"text-align:right\">操作</th></tr></thead><tbody>"
    + D.ALERTS.map(a => "<tr>"
      + "<td>" + a.name + "</td><td class=\"t-sub\">" + a.condition + "</td>"
      + "<td>" + badge(D.ALERT_LEVEL[a.level]) + "</td>"
      + "<td>" + a.notify + "</td>"
      + "<td>" + badge(a.status === "enabled" ? ["启用", "ok"] : ["禁用", "warn"]) + "</td>"
      + '<td><div class="t-actions">'
      + '<button class="btn btn-sm">' + icon("pencil") + "</button>"
      + '<button class="btn btn-sm" style="color:var(--ink-2)">' + (a.status === "enabled" ? icon("stop") : icon("play")) + "</button>"
      + '<button class="btn btn-sm">' + icon("trash") + "</button>"
      + "</div></td></tr>").join("")
    + "</tbody></table></div></div></section>";

  window.RcApp.applyPerms();
})();
