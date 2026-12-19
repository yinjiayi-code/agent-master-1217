/* 用户管理：CRUD + 分配角色，仅 admin 可见（data-perm 控制） */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "system-users", crumbs: [{ label: "系统管理", href: "system-users.html" }, { label: "用户管理" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>用户管理</h1>'
    + '<p class="page-desc">平台账号 CRUD 与角色分配。</p></div>'
    + '<div class="ph-actions"><a class="btn btn-primary" href="#" data-perm="system:user:create">' + icon("plus") + "添加用户</a></div></div>"

    + '<div class="filter-bar">'
    + '<div class="search-box">' + icon("search") + '<input class="input" id="q" placeholder="搜索用户名/邮箱"></div>'
    + '<select class="select" id="f-role"><option value="">全部角色</option>'
    + Object.values(D.ROLES).map(r => "<option>" + r.name + "</option>").join("") + "</select>"
    + '<select class="select" id="f-status"><option value="">全部状态</option><option>正常</option><option>已停用</option></select>'
    + '<span class="tag-dim" id="result-count"></span></div>'

    + '<section class="panel"><div class="table-wrap"><table class="table">'
    + "<thead><tr><th>头像</th><th>用户名</th><th>邮箱</th><th>角色</th><th>超管</th><th>状态</th><th>最后登录</th><th style=\"text-align:right\">操作</th></tr></thead>"
    + '<tbody id="rows"></tbody></table></div>'
    + '<div id="pager"></div></section>';

  let pageNow = 1, pageSize = 6;
  apply();

  function filtered() {
    const q = (document.getElementById("q").value || "").toLowerCase();
    const r = document.getElementById("f-role").value;
    const s = document.getElementById("f-status").value;
    return D.USERS.filter(u =>
      (!q || u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)) &&
      (!r || u.roles[0] && D.ROLES[u.roles[0]].name === r) &&
      (!s || (s === "正常" ? u.status === "active" : u.status === "disabled")));
  }
  function apply() {
    const list = filtered();
    const start = (pageNow - 1) * pageSize;
    const rows = list.slice(start, start + pageSize);
    document.getElementById("result-count").textContent = "筛出 " + list.length + " 条";
    document.getElementById("rows").innerHTML = rows.length ? rows.map(rowHtml).join("")
      : "<tr><td colspan=\"8\">" + window.RcApp.empty("没有符合条件的用户") + "</td></tr>";
    wireRows();
    window.RcApp.paginate(document.getElementById("pager"), { total: list.length, pageSize, page: pageNow, onGo: p => { pageNow = p; apply(); } });
  }
  function rowHtml(u) {
    const st = D.USER_STATUS[u.status];
    const role = D.ROLES[u.roles[0]];
    return "<tr>"
      + '<td><span class="avatar sm plain">' + u.fullname.charAt(0) + "</span></td>"
      + "<td class=\"t-main\">" + u.username + "</td>"
      + "<td class=\"mono tag-dim\">" + u.email + "</td>"
      + "<td><span class=\"badge azure\">" + (role ? role.name : "-") + "</span></td>"
      + "<td>" + (u.is_superuser ? badge(["是", "ok"]) : badge(["否", "info"])) + "</td>"
      + "<td>" + badge(st) + "</td>"
      + '<td class="mono tag-dim">' + u.lastLogin + "</td>"
      + '<td><div class="t-actions">'
      + '<button class="btn btn-sm" data-perm="system:user:update">' + icon("pencil") + "</button>"
      + '<button class="btn btn-sm" data-role="' + u.id + '" data-perm="system:user:assign-role">' + icon("layers") + "</button>"
      + (u.is_superuser ? '<button class="btn btn-sm" style="color:var(--ink-3)" title="超管不可禁用">' + icon("lock") + "</button>"
        : '<button class="btn btn-sm" data-toggle="' + u.id + '" style="color:var(--ink-2)">' + (u.status === "active" ? icon("stop") : icon("play")) + "</button>")
      + '<button class="btn btn-sm" data-del="' + u.id + '" data-perm="system:user:delete">' + icon("trash") + "</button>"
      + "</div></td></tr>";
  }
  function wireRows() {
    document.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
      const u = D.USERS.find(x => x.id === +b.getAttribute("data-del"));
      if (u.username === window.RcApp.Perm.role().username) {
        window.RcApp.toast("不能删除自己的账号", "warn"); return;
      }
      const ok = await window.RcApp.confirm({ title: "删除用户", body: "删除 <strong>" + u.username + "</strong> 不可恢复。", okText: "删除" });
      if (ok) { D.USERS.splice(D.USERS.indexOf(u), 1); window.RcApp.toast("已删除：" + u.username, "warn"); apply(); }
    }));
    document.querySelectorAll("[data-role]").forEach(b => b.addEventListener("click", () => {
      const u = D.USERS.find(x => x.id === +b.getAttribute("data-role"));
      window.RcApp.openModal({
        title: "分配角色 · " + u.username, body:
          '<div class="field"><label>角色</label><select class="select" id="new-role">' +
          Object.values(D.ROLES).map(r => '<option value="' + r.code + '"' + (u.roles[0] === r.code ? " selected" : "") + ">" + r.name + "</option>").join("") +
          "</select></div>",
        actions: '<button class="btn" data-close2>取消</button><button class="btn btn-primary" data-ok-save>保存</button>',
      });
      document.querySelector("[data-ok-save]").addEventListener("click", () => {
        u.roles[0] = document.getElementById("new-role").value;
        window.RcApp.toast("角色已更新：" + u.username, "ok"); apply();
      });
    }));
    document.querySelectorAll("[data-toggle]").forEach(b => b.addEventListener("click", () => {
      const u = D.USERS.find(x => x.id === +b.getAttribute("data-toggle"));
      u.status = u.status === "active" ? "disabled" : "active";
      window.RcApp.toast(u.status === "active" ? "已启用" : "已停用", "ok"); apply();
    }));
  }
  document.getElementById("q").addEventListener("input", () => { pageNow = 1; apply(); });
  document.getElementById("f-role").addEventListener("change", () => { pageNow = 1; apply(); });
  document.getElementById("f-status").addEventListener("change", () => { pageNow = 1; apply(); });
  window.RcApp.applyPerms();
})();
