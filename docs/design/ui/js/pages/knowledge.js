/* 知识库列表页 */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({ active: "knowledge", crumbs: [{ label: "知识库", href: "knowledge.html" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>知识库</h1>'
    + '<p class="page-desc">RAG 知识库管理：文档上传、分段检索、检索测试。当前 ' + D.KBS.length + ' 个知识库。</p></div>'
    + '<div class="ph-actions"><a class="btn btn-primary" href="#" data-perm="knowledge:create">' + icon("plus") + "创建知识库</a></div></div>"

    + '<div class="grid-4" style="margin-bottom:16px">'
    + '<div class="stat"><div class="s-label">' + icon("database") + "知识库总数</div><div class=\"s-value\">" + D.KBS.length + "</div></div>"
    + '<div class="stat"><div class="s-label">' + icon("filetext") + "文档总数</div><div class=\"s-value\">" + D.DOCUMENTS.length + "</div></div>"
    + '<div class="stat"><div class="s-label">' + icon("layers") + "向量分段</div><div class=\"s-value\">" + D.SEGMENTS.length + "</div></div>"
    + '<div class="stat"><div class="s-label">' + icon("clock") + "存储空间</div><div class=\"s-value\">14.2 GB</div></div>"
    + "</div>"

    + '<div class="filter-bar">'
    + '<div class="search-box">' + icon("search") + '<input class="input" id="q" placeholder="搜索知识库名称"></div>'
    + '<span class="tag-dim" id="result-count"></span></div>'

    + '<section class="panel"><div class="table-wrap"><table class="table">'
    + "<thead><tr><th>名称</th><th>描述</th><th>Embedding 模型</th><th>文档 / 分段</th><th>状态</th><th style=\"text-align:right\">操作</th></tr></thead>"
    + '<tbody id="rows"></tbody></table></div></section>';

  page.innerHTML += '<div style="display:flex;gap:16px;margin-top:16px">'
    + '<div style="flex:1"><section class="panel"><div class="panel-head"><h2>索引进度</h2></div><div class="panel-body">'
    + '<div style="display:flex;align-items:center;gap:10px"><div style="flex:1"><div class="progress"><div class="bar" style="width:78%"></div></div><div class="mono tag-dim" style="min-width:48px">78%</div></div>'
    + '<div style="font-size:12px;color:var(--ink-3)">月度配额用量</div></div></div></section></div>'
    + '<div style="flex:1"><section class="panel"><div class="panel-head"><h2>检索策略分布</h2></div><div class="panel-body"><div id="ch-kb"></div></div></section></div>'
    + "</div>";

  apply();

  function apply() {
    const q = (document.getElementById("q").value || "").toLowerCase();
    const list = D.KBS.filter(k => !q || k.name.toLowerCase().includes(q) || k.desc.toLowerCase().includes(q));
    document.getElementById("result-count").textContent = "筛出 " + list.length + " 条";
    document.getElementById("rows").innerHTML = list.length ? list.map(rowHtml).join("")
      : "<tr><td colspan=\"6\">" + window.RcApp.empty("没有符合条件的知识库") + "</td></tr>";
    wireRows();
  }
  function rowHtml(k) {
    const st = D.KB_STATUS[k.status];
    return "<tr>"
      + '<td class="t-main">' + k.name + "<br><span class=\"t-sub\">" + k.desc + "</span></td>"
      + "<td class=\"mono tag-dim\">" + k.embedding + "</td>"
      + "<td class=\"t-num\">" + k.docCount + " / " + k.segmentCount + "</td>"
      + "<td>" + badge(st) + "</td>"
      + '<td><div class="t-actions">'
      + '<a class="btn btn-sm" href="knowledge-detail.html">' + icon("layers") + "</a>"
      + '<button class="btn btn-sm" data-perm="knowledge:update">' + icon("pencil") + "</button>"
      + '<button class="btn btn-sm" data-del="' + k.id + '" data-perm="knowledge:delete">' + icon("trash") + "</button>"
      + "</div></td></tr>";
  }
  function wireRows() {
    document.querySelectorAll("#rows [data-del]").forEach(b => b.addEventListener("click", async () => {
      const k = D.KBS.find(x => x.id === +b.getAttribute("data-del"));
      const ok = await window.RcApp.confirm({ title: "删除知识库", body: "删除 <strong>" + k.name + "</strong> 不可恢复，所有文档与向量数据将被一并删除。", okText: "删除" });
      if (ok) { D.KBS.splice(D.KBS.indexOf(k), 1); window.RcApp.toast("已删除：" + k.name, "warn"); apply(); }
    }));
    window.RcApp.applyPerms(document.getElementById("rows"));
  }
  document.getElementById("q").addEventListener("input", apply);
  window.RcApp.applyPerms();

  window.RcCharts.donut("ch-kb", {
    items: [
      { name: "向量检索", value: 62 },
      { name: "全文检索", value: 21 },
      { name: "混合检索", value: 17 },
    ],
    center: { value: "75%", label: "命中率" },
  });
})();
