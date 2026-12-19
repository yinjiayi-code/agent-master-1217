/* Prompt 管理列表 */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "prompts", crumbs: [{ label: "Prompt 管理", href: "prompts.html" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>Prompt 管理</h1>'
    + '<p class="page-desc">提示词模板库，支持版本发布与回滚。当前 ' + D.PROMPTS.length + ' 个模板。</p></div>'
    + '<div class="ph-actions"><a class="btn btn-primary" href="#" data-perm="prompt:create">' + icon("plus") + "创建 Prompt</a></div></div>"

    + '<div class="filter-bar">'
    + '<div class="search-box">' + icon("search") + '<input class="input" id="q" placeholder="搜索模板名称"></div>'
    + '<div class="segmented">'
    + '<button class="active">全部</button><button>已发布</button><button>草稿</button>'
    + '</div>'
    + '<span class="tag-dim" id="result-count"></span></div>'

    + '<section class="panel"><div class="table-wrap"><table class="table">'
    + "<thead><tr><th>名称</th><th>应用场景</th><th>版本</th><th>使用次数</th><th>关联 Agent</th><th>状态</th><th style=\"text-align:right\">操作</th></tr></thead>"
    + '<tbody id="rows"></tbody></table></div>'
    + '<div id="pager"></div></section>';

  let pageNow = 1, pageSize = 7;
  apply();

  function filtered() {
    const q = (document.getElementById("q").value || "").toLowerCase();
    const seg = document.querySelector(".segmented .active").textContent;
    return D.PROMPTS.filter(p =>
      (!q || p.name.toLowerCase().includes(q) || p.scene.toLowerCase().includes(q)) &&
      (seg === "全部" || (seg === "已发布" ? p.status === "published" : p.status === "draft")));
  }
  function apply() {
    const list = filtered();
    const start = (pageNow - 1) * pageSize;
    const rows = list.slice(start, start + pageSize);
    document.getElementById("result-count").textContent = "筛出 " + list.length + " 条";
    document.getElementById("rows").innerHTML = rows.length ? rows.map(rowHtml).join("")
      : "<tr><td colspan=\"7\">" + window.RcApp.empty("没有符合条件的 Prompt 模板") + "</td></tr>";
    wireRows();
    window.RcApp.paginate(document.getElementById("pager"), { total: list.length, pageSize, page: pageNow, onGo: p => { pageNow = p; apply(); } });
  }
  function rowHtml(p) {
    const st = D.PROMPT_STATUS[p.status];
    return "<tr>"
      + '<td class="t-main">' + p.name + "<br><span class=\"t-sub\">" + p.scene + "</span></td>"
      + "<td class=\"mono tag-dim\">" + p.version + "</td>"
      + '<td class="t-num">' + ((p.id * 137 + 120) % 900 + 100) + "</td>"
      + '<td class="t-num">' + p.agents.length + "</td>"
      + "<td>" + badge(st) + "</td>"
      + '<td><div class="t-actions">'
      + '<a class="btn btn-sm" href="#" title="查看版本">' + icon("gitbranch") + "</a>"
      + '<button class="btn btn-sm" data-edit="' + p.id + '" data-perm="prompt:update">' + icon("pencil") + "</button>"
      + '<button class="btn btn-sm btn-outline" data-perm="prompt:publish">' + icon("play") + "</button>"
      + '<button class="btn btn-sm" data-del="' + p.id + '" data-perm="prompt:delete">' + icon("trash") + "</button>"
      + "</div></td></tr>";
  }
  function wireRows() {
    document.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
      const p = D.PROMPTS.find(x => x.id === +b.getAttribute("data-del"));
      const ok = await window.RcApp.confirm({ title: "删除 Prompt", body: "删除 <strong>" + p.name + "</strong> 将使引用该模板的 Agent 受影响，确认删除？", okText: "删除" });
      if (ok) { D.PROMPTS.splice(D.PROMPTS.indexOf(p), 1); window.RcApp.toast("已删除：" + p.name, "warn"); apply(); }
    }));
  }
  document.getElementById("q").addEventListener("input", () => { pageNow = 1; apply(); });
  document.querySelectorAll(".segmented button").forEach(btn => btn.addEventListener("click", function () {
    document.querySelector(".segmented .active").classList.remove("active");
    this.classList.add("active"); pageNow = 1; apply();
  }));
  window.RcApp.applyPerms();
})();
