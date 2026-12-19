/* 工具列表页 */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "tools", crumbs: [{ label: "工具管理", href: "tools.html" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>工具管理</h1>'
    + '<p class="page-desc">Agent 可调用的内置 / API / 自定义工具，支持启停与连接测试。当前 ' + D.TOOLS.length + ' 个。</p></div>'
    + '<div class="ph-actions"><a class="btn btn-primary" href="#" data-perm="tool:create">' + icon("plus") + "注册工具</a></div></div>"

    + '<div class="filter-bar">'
    + '<div class="search-box">' + icon("search") + '<input class="input" id="q" placeholder="搜索工具名称"></div>'
    + '<div class="segmented">'
    + '<button class="active">全部</button><button>内置</button><button>API</button><button>自定义</button>'
    + '</div>'
    + '<span class="tag-dim" id="result-count"></span></div>'

    + '<section class="panel"><div class="table-wrap"><table class="table">'
    + "<thead><tr><th>名称</th><th>描述</th><th>类型</th><th>状态</th><th>调用量 /7天</th><th>成功率</th><th>平均延迟</th><th style=\"text-align:right\">操作</th></tr></thead>"
    + '<tbody id="rows"></tbody></table></div>'
    + '<div id="pager"></div></section>';

  let pageNow = 1, pageSize = 6;
  apply();

  function filtered() {
    const q = (document.getElementById("q").value || "").toLowerCase();
    const seg = document.querySelector(".segmented .active").textContent;
    return D.TOOLS.filter(t =>
      (!q || t.name.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q)) &&
      (seg === "全部" || t.type === seg.replace(/内置/, "builtin").replace(/API/, "api").replace(/自定义/, "custom")));
  }
  function apply() {
    const list = filtered();
    const start = (pageNow - 1) * pageSize;
    const rows = list.slice(start, start + pageSize);
    document.getElementById("result-count").textContent = "筛出 " + list.length + " 条";
    document.getElementById("rows").innerHTML = rows.length ? rows.map(rowHtml).join("")
      : "<tr><td colspan=\"8\">" + window.RcApp.empty("没有符合条件的工具") + "</td></tr>";
    wireRows();
    window.RcApp.paginate(document.getElementById("pager"), { total: list.length, pageSize, page: pageNow, onGo: p => { pageNow = p; apply(); } });
  }
  function rowHtml(t) {
    const st = D.TOOL_STATUS[t.status];
    return "<tr>"
      + '<td class="t-main">' + t.name + "<br><span class=\"t-sub\">" + t.desc + "</span></td>"
      + "<td>" + D.TOOL_TYPE[t.type] + "</td>"
      + "<td>" + badge(st) + "</td>"
      + '<td class="t-num">' + F.num(t.calls) + "</td>"
      + '<td class="t-num">' + F.pct(t.successRate) + "</td>"
      + '<td class="mono tag-dim">' + t.latency + "ms</td>"
      + '<td><div class="t-actions">'
      + '<button class="btn btn-sm" title="测试工具" data-perm="tool:test">' + icon("play") + "</button>"
      + '<button class="btn btn-sm" data-edit="' + t.id + '" data-perm="tool:update">' + icon("pencil") + "</button>"
      + '<button class="btn btn-sm" data-toggle="' + t.id + '" title="启用/禁用" data-perm="tool:enable">' + (t.status === "enabled" ? icon("stop") : icon("play")) + "</button>"
      + '<button class="btn btn-sm" data-del="' + t.id + '" data-perm="tool:delete">' + icon("trash") + "</button>"
      + "</div></td></tr>";
  }
  function wireRows() {
    document.querySelectorAll("[data-toggle]").forEach(b => b.addEventListener("click", function () {
      const t = D.TOOLS.find(x => x.id === +b.getAttribute("data-toggle"));
      t.status = t.status === "enabled" ? "disabled" : "enabled";
      window.RcApp.toast((t.status === "enabled" ? "已启用：" : "已禁用：") + t.name, "ok");
      apply();
    }));
    document.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
      const t = D.TOOLS.find(x => x.id === +b.getAttribute("data-del"));
      const ok = await window.RcApp.confirm({ title: "删除工具", body: "删除 <strong>" + t.name + "</strong> 将使调用它的 Agent 失效，确认删除？", okText: "删除" });
      if (ok) { D.TOOLS.splice(D.TOOLS.indexOf(t), 1); window.RcApp.toast("已删除：" + t.name, "warn"); apply(); }
    }));
  }
  document.getElementById("q").addEventListener("input", () => { pageNow = 1; apply(); });
  document.querySelectorAll(".segmented button").forEach(btn => btn.addEventListener("click", function () {
    document.querySelector(".segmented .active").classList.remove("active");
    this.classList.add("active"); pageNow = 1; apply();
  }));
  window.RcApp.applyPerms();
})();
