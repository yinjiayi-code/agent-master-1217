/* 对话日志列表页 */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "conversations", crumbs: [{ label: "对话日志", href: "conversations.html" }] });

  const page = document.getElementById("page");
  page.innerHTML = [
    '<div class="page-head"><div class="ph-text"><h1>对话日志</h1>',
    '<p class="page-desc">全平台 Agent 对话记录检索与标注。</p></div>',
    '<div class="ph-actions"><button class="btn btn-outline">' + icon("download") + "导出</button></div></div>",

    '<div class="grid-4" style="margin-bottom:16px">',
    '<div class="stat"><div class="s-label">' + icon("message") + "今日对话</div>",
    '<div class="s-value\">417</div></div>',
    '<div class="stat"><div class="s-label">' + icon("activity") + "平均轮数</div>",
    '<div class="s-value\">6.2</div></div>',
    '<div class="stat"><div class="s-label">' + icon("clock") + "平均耗时</div>",
    '<div class="s-value\">5.9s</div></div>',
    '<div class="stat"><div class="s-label">' + icon("star") + "满意度</div>",
    '<div class="s-value\">4.4 / 5</div></div>',
    '</div>',

    '<section class="panel"><div class="table-wrap"><table class="table">',
    '<thead><tr><th>会话 ID</th><th>Agent</th><th>用户</th><th>轮数</th><th>状态</th><th>Token</th><th>耗时</th><th>满意度</th><th style="text-align:right">操作</th></tr></thead>',
    '<tbody id="rows"></tbody></table></div></section>',
    '<div id="pager"></div>'
  ].join("");

  let pageNow = 1, pageSize = 6;
  apply();

  function apply() {
    const list = D.CONVERSATIONS;
    const start = (pageNow - 1) * pageSize;
    const rows = list.slice(start, start + pageSize);
    document.getElementById("rows").innerHTML = rows.map(rowHtml).join("");
    window.RcApp.paginate(document.getElementById("pager"), { total: list.length, pageSize, page: pageNow, onGo: p => { pageNow = p; apply(); } });
  }
  function rowHtml(c) {
    const st = D.CONV_STATUS[c.status];
    return "<tr>"
      + '<td class="t-num mono">#' + c.id + "</td>"
      + "<td>" + c.agent + "</td><td>" + c.user + "</td><td class=\"t-num\">" + c.msgs + "</td>"
      + "<td>" + badge(st) + "</td><td class=\"t-num\">" + F.num(c.tokens) + "</td>"
      + "<td class=\"mono tag-dim\">" + c.duration + "s</td><td>" + F.stars(c.rating) + "</td>"
      + '<td><div class="t-actions">'
      + '<a class="btn btn-sm" href="conversation-detail.html">' + icon("eye") + "</a>"
      + '<button class="btn btn-sm">' + icon("star") + "</button>"
      + '<button class="btn btn-sm btn-outline">' + icon("download") + "</button>"
      + '</div></td></tr>';
  }
  window.RcApp.applyPerms();
})();