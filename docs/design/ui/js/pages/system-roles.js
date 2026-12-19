/* 角色权限：角色列表 + 权限矩阵，仅 admin 可见 */
(function () {
  "use strict";
  const D = window.RcData, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "system-roles", crumbs: [{ label: "系统管理", href: "system-roles.html" }, { label: "角色权限" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>角色权限</h1>'
    + '<p class="page-desc">角色定义及其权限矩阵。预置 3 个角色：管理员 / 运营人员 / 只读访客。</p></div>'
    + '<div class="ph-actions"><a class="btn btn-primary" href="#" data-perm="system:role:create">' + icon("plus") + "创建角色</a></div></div>"

    + '<section class="panel"><div class="panel-head"><h2>角色列表</h2><div class="ph-actions">'
    + '<span class="tag-dim">共 ' + D.ROLE_SUMMARY.length + ' 个角色</span></div></div>'
    + '<div class="table-wrap"><table class="table">'
    + "<thead><tr><th>角色</th><th>描述</th><th>用户数</th><th>权限数</th><th style=\"text-align:right\">操作</th></tr></thead><tbody>"
    + D.ROLE_SUMMARY.map(r => "<tr>"
      + "<td>" + r.name + "</td><td class=\"t-sub\">" + r.desc + "</td>"
      + "<td class=\"t-num\">" + r.users + "</td><td class=\"t-num\">" + r.perms + "</td>"
      + '<td><div class="t-actions">'
      + '<button class="btn btn-sm" data-perm="system:role:update">' + icon("pencil") + "</button>"
      + '<button class="btn btn-sm btn-outline" title="查看权限矩阵">' + icon("eye") + "</button>"
      + (r.code === "admin" ? '<button class="btn btn-sm" style="color:var(--ink-3)" title="系统内置不可删除">' + icon("lock") + "</button>"
        : '<button class="btn btn-sm" data-del="' + r.code + '" data-perm="system:role:delete">' + icon("trash") + "</button>")
      + "</div></td></tr>").join("")
    + "</tbody></table></div></section>"

    + '<section class="panel"><div class="panel-head"><h2>权限矩阵（示例：管理员）</h2></div>'
    + '<div class="panel-body"><div class="table-wrap"><table class="table">'
    + "<thead><tr><th>模块</th><th>查看</th><th>创建</th><th>编辑</th><th>删除</th><th>发布/执行</th></tr></thead><tbody>"
    + '<tr><td class="t-main">Agent 管理</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td></tr>'
    + '<tr><td class="t-main">模型管理</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td><td>—</td></tr>'
    + '<tr><td class="t-main">Prompt 管理</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td></tr>'
    + '<tr><td class="t-main">知识库管理</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td></tr>'
    + '<tr><td class="t-main">工具管理</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td></tr>'
    + '<tr><td class="t-main">系统管理</td><td>✅</td><td>✅</td><td>✅</td><td>✅</td><td>—</td></tr>'
    + "</tbody></table></div></div></section>";

  document.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
    const code = b.getAttribute("data-del");
    const ok = await window.RcApp.confirm({ title: "删除角色", body: "删除角色 <strong>" + code + "</strong> 将影响关联用户，确认删除？", okText: "删除" });
    if (ok) window.RcApp.toast("已删除角色：" + code, "warn");
  }));
  window.RcApp.applyPerms();
})();
