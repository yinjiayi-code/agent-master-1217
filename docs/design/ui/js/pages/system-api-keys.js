/* API 密钥管理（本期未挂权限编码，按钮全可见） */
(function () {
  "use strict";
  const D = window.RcData, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "system-api-keys", crumbs: [{ label: "系统管理", href: "system-api-keys.html" }, { label: "API 密钥" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>API 密钥</h1>'
    + '<p class="page-desc">对外 API 访问密钥的签发与管控。创建后完整密钥仅展示一次。</p></div>'
    + '<div class="ph-actions"><a class="btn btn-primary" href="#">' + icon("plus") + "创建 API Key</a></div></div>"

    + '<section class="panel"><div class="table-wrap"><table class="table">'
    + "<thead><tr><th>名称</th><th>密钥（脱敏）</th><th>权限范围</th><th>状态</th><th>创建时间</th><th>最后使用</th><th>过期时间</th><th style=\"text-align:right\">操作</th></tr></thead><tbody id=\"rows\"></tbody></table></div></section>";

  apply();

  function apply() {
    document.getElementById("rows").innerHTML = D.API_KEYS.map(rowHtml).join("");
    wireRows();
    window.RcApp.applyPerms(document.getElementById("rows"));
  }
  function rowHtml(k) {
    const st = D.KEY_STATUS[k.status];
    return "<tr>"
      + "<td class=\"t-main\">" + k.name + "</td>"
      + '<td class="mono tag-dim" style="word-break:break-all">' + k.key + "</td>"
      + '<td><span class="chip">' + k.scopes.join(", ") + "</span></td>"
      + "<td>" + badge(st) + "</td>"
      + '<td class="mono tag-dim">' + k.createdAt + "</td>"
      + '<td class="mono tag-dim">' + k.lastUsed + "</td>"
      + '<td class="mono tag-dim">' + k.expires + "</td>"
      + '<td><div class="t-actions">'
      + '<button class="btn btn-sm" title="编辑">' + icon("pencil") + "</button>"
      + '<button class="btn btn-sm" style="color:var(--ink-2)" title="' + (k.status === "active" ? "吊销" : "启用") + '">' + (k.status === "active" ? icon("stop") : icon("play")) + "</button>"
      + '<button class="btn btn-sm" data-del="' + k.id + '">' + icon("trash") + "</button>"
      + "</div></td></tr>";
  }
  function wireRows() {
    document.querySelectorAll("#rows [data-del]").forEach(b => b.addEventListener("click", async () => {
      const k = D.API_KEYS.find(x => x.id === +b.getAttribute("data-del"));
      const ok = await window.RcApp.confirm({ title: "删除 API Key", body: "删除 <strong>" + k.name + "</strong> 不可恢复，使用该密钥的应用将无法访问。", okText: "删除" });
      if (ok) { D.API_KEYS.splice(D.API_KEYS.indexOf(k), 1); window.RcApp.toast("已删除：" + k.name, "warn"); apply(); }
    }));
  }
})();
