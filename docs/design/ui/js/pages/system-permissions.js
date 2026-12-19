/* 权限管理：56 条权限目录 CRUD，仅 admin 可见 */
(function () {
  "use strict";
  const D = window.RcData, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "system-permissions", crumbs: [{ label: "系统管理", href: "system-permissions.html" }, { label: "权限管理" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>权限管理</h1>'
    + '<p class="page-desc">平台全部 ' + D.PERMISSIONS.length + ' 条权限编码目录（模块:操作 细粒度）。</p></div>'
    + '<div class="ph-actions"><a class="btn btn-primary" href="#" data-perm="system:permission:create">' + icon("plus") + "创建权限</a></div></div>"

    + '<div class="filter-bar"><div class="search-box">' + icon("search") + '<input class="input" id="q" placeholder="搜索权限名称或编码"></div></div>'

    + '<section class="panel"><div class="table-wrap"><table class="table">'
    + "<thead><tr><th>编码</th><th>名称</th><th>模块</th><th style=\"text-align:right\">操作</th></tr></thead><tbody id=\"rows\"></tbody></table></div></section>";

  const MODS = { agent: "Agent", model: "模型", provider: "供应商", prompt: "Prompt", knowledge: "知识库", tool: "工具", system: "系统管理" };
  apply();

  function apply() {
    const q = (document.getElementById("q").value || "").toLowerCase();
    const list = D.PERMISSIONS.filter(p =>
      !q || p[0].toLowerCase().includes(q) || p[1].toLowerCase().includes(q));
    document.getElementById("rows").innerHTML = list.map(rowHtml).join("");
    window.RcApp.applyPerms(document.getElementById("rows"));
  }
  function rowHtml(p) {
    const [code, name] = p;
    const mod = MODS[code.split(":")[0]] || code.split(":")[0];
    return "<tr>"
      + "<td class=\"mono tag-dim\">" + code + "</td>"
      + "<td class=\"t-main\">" + name + "</td>"
      + "<td>" + mod + "</td>"
      + '<td><div class="t-actions">'
      + '<button class="btn btn-sm" data-perm="system:permission:update">' + icon("pencil") + "</button>"
      + '<button class="btn btn-sm" data-perm="system:permission:delete">' + icon("trash") + "</button>"
      + "</div></td></tr>";
  }
  document.getElementById("q").addEventListener("input", apply);
  window.RcApp.applyPerms();
})();
