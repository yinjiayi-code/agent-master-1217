/* 审计日志（未接权限，按钮全可见） */
(function () {
  "use strict";
  const D = window.RcData, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "system-audit", crumbs: [{ label: "系统管理", href: "system-audit.html" }, { label: "审计日志" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>审计日志</h1>'
    + '<p class="page-desc">所有用户操作的可追溯记录。</p></div>'
    + '<div class="ph-actions"><button class="btn btn-outline">' + icon("download") + "导出</button></div></div>"

    + '<div class="filter-bar"><div class="search-box">' + icon("search") + '<input class="input" id="q" placeholder="搜索用户、操作或目标对象"></div></div>'

    + '<section class="panel"><div class="table-wrap"><table class="table">'
    + "<thead><tr><th>时间</th><th>用户</th><th>操作</th><th>目标</th><th>结果</th></tr></thead><tbody id=\"rows\"></tbody></table></div></section>";

  apply();

  function apply() {
    const q = (document.getElementById("q").value || "").toLowerCase();
    const list = D.AUDIT_LOG.filter(a =>
      !q || a.actor.toLowerCase().includes(q) || a.action.toLowerCase().includes(q) || a.target.toLowerCase().includes(q));
    document.getElementById("rows").innerHTML = list.map(rowHtml).join("");
  }
  function rowHtml(a) {
    const ok = a.result === "成功";
    const fail = a.result.indexOf("失败") !== -1;
    return "<tr>"
      + '<td class="mono tag-dim">' + a.time + "</td>"
      + "<td>" + a.actor + "</td>"
      + '<td><span class="chip mono">' + a.action + "</span></td>"
      + "<td>" + a.target + "</td>"
      + "<td>" + badge(ok ? ["成功", "ok"] : fail ? [a.result, "fail"] : [a.result, "warn"]) + "</td>"
      + "</tr>";
  }
  document.getElementById("q").addEventListener("input", apply);
  window.RcApp.applyPerms();
})();
