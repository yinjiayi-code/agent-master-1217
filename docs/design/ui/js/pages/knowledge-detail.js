/* 知识库详情：文档 / 分段 / 检索测试 / 配置 四个 Tab */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({
    active: "knowledge",
    crumbs: [{ label: "知识库", href: "knowledge.html" }, { label: "产品手册库", href: "knowledge-detail.html" }],
  });

  const page = document.getElementById("page");
  const KB = D.KBS[0];

  page.innerHTML =
    '<div class="page-head"><div class="ph-text">'
    + '<div style="display:flex;align-items:center;gap:10px"><h1>' + KB.name + "</h1>" + badge(D.KB_STATUS[KB.status]) + "</div>"
    + '<p class="page-desc">' + KB.desc + "</p></div>"
    + '<div class="ph-actions">'
    + '<button class="btn" data-perm="knowledge:document:upload">' + icon("upload") + "上传文档</button>"
    + '<a class="btn" href="knowledge-detail.html" data-perm="knowledge:retrieval-test">' + icon("flask") + "检索测试</a>"
    + '<button class="btn btn-primary" id="kd-edit-config" data-perm="knowledge:config">' + icon("settings") + "编辑配置</button>"
    + "</div></div>"

    + '<nav class="tabs" id="ktabs">'
    + '<button class="active" data-tab="docs">文档管理</button>'
    + '<button data-tab="segments">分段管理</button>'
    + '<button data-tab="search">检索测试</button>'
    + '<button data-tab="config">配置</button>'
    + "</nav>"

    + '<div id="kdocs"></div><div id="ksegments" style="display:none"></div><div id="ksearch" style="display:none"></div><div id="kconfig" style="display:none"></div>';

  /* ===== 文档管理 ===== */
  function renderDocs() {
    const docs = D.DOCUMENTS.filter(d => d.kb === KB.id);
    document.getElementById("kdocs").innerHTML =
      '<section class="panel"><div class="panel-head"><h2>文档列表（' + docs.length + "）</h2>"
      + '<div class="ph-actions"><button class="btn btn-sm btn-primary" data-perm="knowledge:document:upload">' + icon("upload") + "上传文档</button></div></div>"
      + '<div class="table-wrap"><table class="table"><thead><tr>'
      + "<th>文件名</th><th>大小</th><th>分段数</th><th>状态</th><th>上传时间</th><th>上传人</th><th style=\"text-align:right\">操作</th></tr></thead><tbody>"
      + docs.map(function (d) {
        const st = D.DOC_STATUS[d.status];
        let err = "";
        if (d.error) err = '<div class="t-sub" style="color:var(--fail)">' + d.error + "</div>";
        return "<tr>"
          + '<td class="t-main">' + icon("filetext") + " " + d.name + err + "</td>"
          + '<td class="mono tag-dim">' + d.size + "</td>"
          + '<td class="t-num">' + (d.segments || "—") + "</td>"
          + "<td>" + badge(st) + "</td>"
          + '<td class="mono tag-dim">' + d.uploadedAt + "</td><td>" + d.uploadedBy + "</td>"
          + '<td><div class="t-actions">'
          + '<button class="btn btn-sm" title="预览">' + icon("eye") + "</button>"
          + (d.status === "failed" ? '<button class="btn btn-sm" data-retry="' + d.id + '" data-perm="knowledge:document:retry">' + icon("refresh") + " 重试</button>" : "")
          + '<button class="btn btn-sm" data-deldoc="' + d.id + '" data-perm="knowledge:document:delete">' + icon("trash") + "</button>"
          + "</div></td></tr>";
      }).join("")
      + "</tbody></table></div></section>"
      + '<section class="panel" style="display:none"><div class="upload-zone" id="dropzone">'
      + icon("upload") + '<div class="uz-title">拖拽文件到此处，或点击选择</div><div class="uz-sub">支持 PDF / DOCX / MD / TXT / CSV，单文件 ≤ 50MB</div></section>';

    document.querySelectorAll("[data-deldoc]").forEach(function (b) {
      b.addEventListener("click", function () {
        const d = D.DOCUMENTS.find(function (x) { return x.id === +b.getAttribute("data-deldoc"); });
        window.RcApp.confirm({
          title: "删除文档",
          body: "将删除 <strong>" + d.name + "</strong> 及其部分分段。确认删除？",
          okText: "删除",
        }).then(function (ok) { if (ok) window.RcApp.toast("文档已删除", "warn"); });
      });
    });
    const uploadBtn = document.querySelector("#kdocs [data-perm='knowledge:document:upload']");
    if (uploadBtn) uploadBtn.addEventListener("click", function () {
      window.RcApp.openModal({
        title: "上传文档",
        body: '<div class="upload-zone" style="margin:0">' + icon("upload") + '<div class="uz-title">点击选择文件</div><div class="uz-sub">支持批量上传</div></div>',
        actions: '<button class="btn" data-close2>取消</button><button class="btn btn-primary" id="up-ok">' + icon("upload") + " 开始上传</button>",
      });
      document.getElementById("up-ok").addEventListener("click", function () {
        window.RcApp.toast("上传成功，已加入解析队列", "ok");
      });
    });
  }

  /* ===== 分段管理 ===== */
  function renderSegments() {
    const segs = D.SEGMENTS.filter(function (s) { return s.doc.indexOf("X300") === 0 || s.doc.indexOf("S2") === 0; });
    document.getElementById("ksegments").innerHTML =
      '<div class="filter-bar"><div class="search-box">' + icon("search") + '<input class="input" placeholder="搜索分段内容或关键词"></div>'
      + '<select class="select" style="min-width:220px"><option value="">全部来源文档</option><option>X300 用户手册 v4.pdf</option><option>S2 快速上手指南.docx</option></select>'
      + '<span class="tag-dim">共 ' + D.SEGMENTS.length + ' 段</span></div>'
      + D.SEGMENTS.map(function (s) {
        return '<section class="panel" style="margin-bottom:12px"><div class="panel-body">'
          + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
          + '<span class="chip mono">#' + s.no + "</span>"
          + "<span class=\"tag-dim\">来源：" + s.doc + "</span>"
          + '<span class="tag-dim" style="margin-left:auto">' + s.tokens + " tokens · 更新于 " + s.updatedAt + "</span></div>"
          + '<div style="font-size:13px;color:var(--ink-2);line-height:1.7;background:var(--surface-2);border:1px solid var(--line);border-radius:6px;padding:12px 14px">' + s.content + "</div>"
          + '<div style="margin-top:10px;display:flex;justify-content:flex-end;gap:6px">'
          + '<button class="btn btn-sm" data-perm="knowledge:segment:update">' + icon("pencil") + " 编辑</button>"
          + '<button class="btn btn-sm" data-perm="knowledge:segment:delete">' + icon("trash") + " 删除</button>"
          + "</div></div></section>";
      }).join("");
  }

  /* ===== 检索测试 ===== */
  function renderSearch() {
    document.getElementById("ksearch").innerHTML =
      '<section class="panel"><div class="panel-head"><h2>检索测试</h2>'
      + '<div class="ph-actions">'
      + '<select class="select" style="min-width:140px"><option>混合检索</option><option>向量检索</option><option>全文检索</option></select>'
      + '<span class="chip mono">TopK = 6</span><span class="chip mono">阈值 ≥ 0.62</span>'
      + '<button class="btn btn-sm btn-primary" data-perm="knowledge:retrieval-test" id="k-run">执行检索</button>'
      + "</div></div>"
      + '<div class="panel-body">'
      + '<div class="field" style="margin-bottom:10px"><label>查询语句</label>'
      + '<input class="input" id="k-query" value="X300 电池可以自行更换吗？保修会失效吗？"></div>'
      + '<div id="k-results"><div class="notice">' + icon("info") + "<span>输入查询语句并点击「执行检索」，可预览召回效果。以下为示例结果。</span></div>"
      + '<div style="font-size:12px;color:var(--ink-3);margin:14px 0 10px">召回 4 条 · 耗时 0.23s · 混合检索</div>'
      + kResultCard(0.95, "X300 用户手册 v4.pdf", "第 3 章 · 片段 9001", "第三章 电池保养：请勿在 0℃ 以下环境中长时间使用设备；电池属于非用户可自行拆解部件，自行更换将导致保修失效……")
      + kResultCard(0.88, "退换货政策 FAQ.md", "片段 9004", "Q：七天无理由退换需要满足什么条件？A：商品未经使用、配件与包装完整，自签收之日起 7 个自然日内提交申请……")
      + kResultCard(0.81, "常见故障处理手册.pdf", "片段 9005", "故障代码 E07：联网指示灯闪烁但无法连接。处理步骤：1) 确认网络制式支持；2) 重启设备……")
      + kResultCard(0.72, "S2 快速上手指南.docx", "片段 9006", "开箱检查清单：主机 ×1、电源适配器 ×1、说明书 ×1。首次开机需完成时区与语言设置……")
      + "</div></div></section>";

    function kResultCard(score, doc, seg, text) {
      return '<div style="border:1px solid var(--line);border-radius:8px;padding:12px 14px;margin-bottom:10px">'
        + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:6px">'
        + '<span class="badge ok"><span class="dot"></span>' + score + "</span>"
        + "<span class=\"tag-dim\">来源：" + doc + " · " + seg + "</span>"
        + '<button class="btn btn-sm btn-ghost" style="margin-left:auto;padding:2px 6px" title="在分段管理中查看">' + icon("eye") + "</button>"
        + "</div>"
        + '<div style="font-size:13px;color:var(--ink-2);line-height:1.65">' + text + "</div></div>";
    }
    const run = document.getElementById("k-run");
    if (run) run.addEventListener("click", function () {
      const v = document.getElementById("k-query").value || "（空查询）";
      window.RcApp.toast("已执行检索：「" + v + "」，命中 4 条", "ok");
    });
  }

  /* ===== 配置 ===== */
  function renderConfig() {
    document.getElementById("kconfig").innerHTML =
      '<section class="panel"><div class="panel-head"><h2>索引与检索配置</h2>'
      + '<div class="ph-actions"><button class="btn btn-primary btn-sm" data-perm="knowledge:config" id="k-save">保存配置</button></div></div>'
      + '<div class="panel-body"><div class="form-grid">'
      + '<div class="field"><label>Embedding 模型</label><select class="select"><option>' + KB.embedding + "</option><option>gpt-4o-embedding</option></select></div>"
      + '<div class="field"><label>分段大小（tokens）</label><input class="input mono" value="' + KB.chunkSize + '"></div>'
      + '<div class="field"><label>分段重叠（tokens）</label><input class="input mono" value="' + KB.overlap + '"></div>'
      + '<div class="field"><label>检索 TopK</label><input class="input mono" value="' + KB.topK + '"></div>'
      + '<div class="field"><label>检索策略</label><select class="select"><option>混合检索（向量 + 全文）</option><option>向量检索</option><option>全文检索</option></select></div>'
      + '<div class="field"><label>相似度阈值</label><input class="input mono" value="0.62"></div>'
      + '</div></div></section>'
      + '<section class="panel"><div class="panel-head"><h2>关联 Agent</h2></div><div class="panel-body">'
      + '<div class="check-row">'
      + '<label class="switch"><input type="checkbox" checked><span class="track"></span>智能客服助手</label>'
      + '<label class="switch"><input type="checkbox" checked><span class="track"></span>文档问答专家</label>'
      + "</div></div></section>";
    const save = document.getElementById("k-save");
    if (save) save.addEventListener("click", function () { window.RcApp.toast("配置已保存，重新索引将在后台执行", "ok"); });
  }

  /* Tab 切换 */
  const views = { docs: renderDocs, segments: renderSegments, search: renderSearch, config: renderConfig };
  function switchTab(tab) {
    document.querySelectorAll("#ktabs button").forEach(function (b) {
      b.classList.toggle("active", b.getAttribute("data-tab") === tab);
    });
    ["kdocs", "ksegments", "ksearch", "kconfig"].forEach(function (id) { document.getElementById(id).style.display = "none"; });
    document.getElementById("k" + tab).style.display = "";
    views[tab]();
  }
  document.querySelectorAll("#ktabs button").forEach(function (btn) {
    btn.addEventListener("click", function () { switchTab(btn.getAttribute("data-tab")); });
  });
  const editBtn = document.getElementById("kd-edit-config");
  if (editBtn) editBtn.addEventListener("click", function () { switchTab("config"); });

  renderDocs();
  renderSegments();
  renderSearch();
  renderConfig();
  window.RcApp.applyPerms();
})();
