/* 模型管理列表 / 模型测试页 */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon, badge = window.RcApp.badge;

  const page = document.getElementById("page");
  const view = page.getAttribute("data-view");

  window.RcApp.init({
    active: "models",
    crumbs: view === "models-providers"
      ? [{ label: "模型管理", href: "models.html" }, { label: "模型供应商" }]
      : [{ label: "模型管理" }],
  });

  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>' + (view === "models-providers" ? "模型供应商" : "模型管理") + "</h1>"
    + '<p class="page-desc">' + (view === "models-providers" ? "管理模型供应商接入与连通状态，每张卡片代表一个供应商。" : "平台接入的 LLM 模型，支持状态切换、编辑与删除。") + "</p></div>"
    + '<div class="ph-actions">'
    + (view === "models-providers"
        ? '<a class="btn" href="models.html">' + icon("brain") + "模型列表</a>"
        : '<a class="btn" href="models-providers.html">' + icon("database") + "供应商管理</a>")
    + (view === "models" ? '<a class="btn btn-primary" href="#" data-perm="model:create">' + icon("plus") + "添加模型</a>" : '<a class="btn btn-primary" href="#" data-perm="provider:create">' + icon("plus") + "添加供应商</a>")
    + "</div></div>";

  if (view === "models-providers") renderProviders();
  else renderModels();

  window.RcApp.applyPerms();

  /* ---------- 模型列表 ---------- */
  function renderModels() {
    page.innerHTML +=
      '<div class="grid-4" style="margin-bottom:16px">'
      + '<div class="stat"><div class="s-label">' + icon("cpu") + "模型总数</div><div class=\"s-value\">" + D.MODELS.length + "</div></div>"
      + '<div class="stat"><div class="s-label">' + icon("checkcircle") + "已启用</div><div class=\"s-value\">" + D.MODELS.filter(m => m.status === "enabled").length + "</div></div>"
      + '<div class="stat"><div class="s-label">' + icon("database") + "供应商数</div><div class=\"s-value\">" + D.PROVIDERS.length + "</div></div>"
      + '<div class="stat"><div class="s-label">' + icon("activity") + "今日调用量</div><div class=\"s-value\">1,842</div></div>"
      + "</div>"

      + '<div class="filter-bar">'
      + '<div class="search-box">' + icon("search") + '<input class="input" id="q" placeholder="搜索模型名称或标识"></div>'
      + '<select class="select" id="f-provider"><option value="">全部供应商</option>'
      + D.PROVIDERS.map(p => "<option>" + p.name + "</option>").join("") + "</select>"
      + '<select class="select" id="f-status"><option value="">全部状态</option><option>已启用</option><option>已停用</option></select>'
      + '<span class="tag-dim" id="result-count"></span></div>'

      + '<section class="panel"><div class="table-wrap"><table class="table">'
      + "<thead><tr><th>模型名称</th><th>API 标识</th><th>供应商</th><th>类型</th><th>上下文</th><th>输入价格 /1K</th><th>输出价格 /1K</th><th>状态</th><th style=\"text-align:right\">操作</th></tr></thead>"
      + '<tbody id="rows"></tbody></table></div>'
      + '<div id="pager"></div></section>';

    let pageNow = 1, pageSize = 6;
    apply();

    function filtered() {
      const q = (document.getElementById("q").value || "").toLowerCase();
      const p = document.getElementById("f-provider").value;
      const s = document.getElementById("f-status").value;
      return D.MODELS.filter(m =>
        (!q || m.name.toLowerCase().includes(q)) &&
        (!p || m.provider === p) && (!s || (s === "已启用" ? m.status === "enabled" : m.status === "disabled")));
    }
    function apply() {
      const list = filtered();
      const start = (pageNow - 1) * pageSize;
      const rows = list.slice(start, start + pageSize);
      document.getElementById("result-count").textContent = "筛出 " + list.length + " 条";
      document.getElementById("rows").innerHTML = rows.length ? rows.map(rowHtml).join("")
        : "<tr><td colspan=\"9\">" + window.RcApp.empty("没有符合条件的模型") + "</td></tr>";
      wireRows();
      window.RcApp.paginate(document.getElementById("pager"), { total: list.length, pageSize, page: pageNow, onGo: p => { pageNow = p; apply(); } });
    }
    function rowHtml(m) {
      const st = D.MODEL_STATUS[m.status];
      return "<tr>"
        + '<td class="t-main">' + m.name + "</td>"
        + '<td class="t-num mono">' + m.name + "</td>"
        + "<td>" + m.provider + "</td>"
        + '<td><span class="chip mono">' + m.type + "</span></td>"
        + "<td>" + m.context + "</td>"
        + "<td>" + F.money(m.priceIn / 1000) + "</td><td>" + F.money(m.priceOut / 1000) + "</td>"
        + "<td>" + badge(st) + "</td>"
        + '<td><div class="t-actions">'
        + '<button class="btn btn-sm" title="测试连接" data-perm="provider:test">' + icon("play") + "</button>"
        + '<button class="btn btn-sm" data-edit="' + m.id + '" data-perm="model:update">' + icon("pencil") + "</button>"
        + '<button class="btn btn-sm" data-toggle="' + m.id + '" title="启用/禁用" data-perm="model:update">' + (m.status === "enabled" ? icon("stop") : icon("play")) + "</button>"
        + '<button class="btn btn-sm" data-del="' + m.id + '" data-perm="model:delete">' + icon("trash") + "</button>"
        + "</div></td></tr>";
    }
    function wireRows() {
      document.querySelectorAll("[data-toggle]").forEach(b => b.addEventListener("click", function () {
        const m = D.MODELS.find(x => x.id === +b.getAttribute("data-toggle"));
        m.status = m.status === "enabled" ? "disabled" : "enabled";
        window.RcApp.toast((m.status === "enabled" ? "已启用：" : "已停用：") + m.name, "ok");
        apply();
      }));
      document.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => { window.RcApp.toast("已打开模型编辑（原型演示）", "info"); }));
      document.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
        const m = D.MODELS.find(x => x.id === +b.getAttribute("data-del"));
        const ok = await window.RcApp.confirm({ title: "删除模型", body: "删除 <strong>" + m.name + "</strong> 将使引用它的 Agent 失效，确认删除？", okText: "删除" });
        if (ok) { D.MODELS.splice(D.MODELS.indexOf(m), 1); window.RcApp.toast("已删除：" + m.name, "warn"); apply(); }
      }));
    }
    ["q", "f-provider", "f-status"].forEach(id => document.getElementById(id).addEventListener("input", () => { pageNow = 1; apply(); }));
    document.getElementById("f-status").addEventListener("change", () => { pageNow = 1; apply(); });
  }

  /* ---------- 供应商卡片 ---------- */
  function renderProviders() {
    page.innerHTML += '<div class="grid-3" style="gap:16px">' + D.PROVIDERS.map(providerCard).join("") + "</div>";
    function providerCard(p) {
      const st = D.PROVIDER_STATUS[p.status];
      return '<section class="panel"><div class="panel-body" style="padding:0">'
        + '<div style="padding:16px 18px;border-bottom:1px solid var(--line)">'
        + '<div style="display:flex;align-items:center;gap:8px"><span class="t-main">' + p.name + "</span>"
        + '<span style="margin-left:auto">' + badge(st) + "</span></div>"
        + '<div class="t-sub" style="margin-top:4px;word-break:break-all">' + p.type + " · " + p.endpoint + "</div>"
        + '<div style="font-size:11px;color:var(--ink-3);margin-top:4px">更新于 ' + p.updatedAt + "</div>"
        + "</div>"
        + '<div style="display:flex;padding:14px 18px;gap:24px;align-items:center">'
        + '<div style="flex:1"><div style="font-size:12px;color:var(--ink-3)">关联模型</div><div class="t-num" style="font-size:18px;font-weight:600;color:var(--ink)">' + p.models + " 个</div></div>"
        + '<div style="flex:1"><div style="font-size:12px;color:var(--ink-3);margin-bottom:4px">连接测试</div><button class="btn btn-sm" data-test="' + p.id + '" data-perm="provider:test">' + icon("refresh") + " 测试连接</button></div>"
        + "</div>"
        + '<div style="padding:10px 18px;border-top:1px solid var(--line);display:flex;justify-content:flex-end;gap:6px">'
        + '<button class="btn btn-sm btn-ghost" data-edit="' + p.id + '" data-perm="provider:update">' + icon("pencil") + " 编辑</button>"
        + '<button class="btn btn-sm" data-del="' + p.id + '" data-perm="provider:delete">' + icon("trash") + "</button>"
        + "</div></div></section>";
    }
    document.querySelectorAll("[data-test]").forEach(b => b.addEventListener("click", function () {
      const p = D.PROVIDERS.find(x => x.id === +b.getAttribute("data-test"));
      window.RcApp.toast("正在测试 " + p.name + "…", "info");
      setTimeout(function () {
        window.RcApp.toast(p.name + " 连接正常（210ms）", "ok");
      }, 900);
    }));
    document.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
      const p = D.PROVIDERS.find(x => x.id === +b.getAttribute("data-del"));
      const ok = await window.RcApp.confirm({ title: "删除供应商", body: "删除 <strong>" + p.name + "</strong> 会同时移除该供应商下的所有模型，确认删除？", okText: "删除" });
      if (ok) {
        D.PROVIDERS.splice(D.PROVIDERS.indexOf(p), 1);
        const card = b.closest("section");
        if (card) card.remove();
        window.RcApp.toast("已删除：" + p.name, "warn");
      }
    }));
    document.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", function () {
      const p = D.PROVIDERS.find(x => x.id === +b.getAttribute("data-edit"));
      window.RcApp.toast("已打开供应商编辑：" + p.name + "（原型演示）", "info");
    }));
  }
})();
