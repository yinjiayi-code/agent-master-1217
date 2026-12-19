/* Agent 管理：列表 / 创建与编辑 / 详情 / 版本历史 / 监控 */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon, badge = window.RcApp.badge;
  const view = location.hash.replace("#", "") || "list";

  /* 各子视图以 hash 区分；点击页内链接只改 hash 不重载，故重载以重新渲染对应视图 */
  window.addEventListener("hashchange", function () { location.reload(); });

  window.RcApp.init({
    active: "agents",
    crumbs: [{ label: "Agent 管理", href: "agents.html" }].concat(viewMeta()[1]),
  });

  function viewMeta() {
    if (view === "create") return ["新建 Agent", [{ label: "新建 Agent" }]];
    if (view === "detail") return ["Agent 详情", [{ label: "智能客服助手", href: "agents.html#detail" }]];
    if (view === "versions") return ["版本历史", [{ label: "智能客服助手", href: "agents.html#detail" }, { label: "版本历史" }]];
    if (view === "monitor") return ["运行监控", [{ label: "智能客服助手", href: "agents.html#detail" }, { label: "运行监控" }]];
    return ["Agent 列表", [{ label: "Agent 列表" }]];
  }

  const page = document.getElementById("page");
  if (view === "create") renderCreate();
  else if (view === "detail") renderDetail();
  else if (view === "versions") renderVersions();
  else if (view === "monitor") renderMonitor();
  else renderList();

  window.RcApp.applyPerms();

  /* ========================= 列表 ========================= */
  function renderList() {
    page.innerHTML =
      '<div class="page-head"><div class="ph-text"><h1>Agent 管理</h1>'
      + '<p class="page-desc">统一管理智能体的创建、发布、启停与版本。当前共 ' + D.AGENTS.length + ' 个。</p></div>'
      + '<div class="ph-actions"><a class="btn btn-primary" href="agents.html#create" data-perm="agent:create">' + icon("plus") + "新建 Agent</a></div></div>"

      + '<div class="filter-bar">'
      + '<div class="search-box">' + icon("search") + '<input class="input" id="q" placeholder="搜索名称或描述"></div>'
      + '<select class="select" id="f-status"><option value="">全部状态</option><option>运行中</option><option>已停止</option><option>草稿</option></select>'
      + '<select class="select" id="f-model"><option value="">全部模型</option>'
      + D.MODELS.map(m => "<option>" + m.name + "</option>").join("") + "</select>"
      + '<span class="tag-dim" id="result-count"></span></div>'

      + '<section class="panel"><div class="table-wrap"><table class="table">'
      + "<thead><tr><th>名称</th><th>模型</th><th>状态</th><th>版本</th><th>对话量</th><th>成功率</th><th>更新时间</th><th style=\"text-align:right\">操作</th></tr></thead>"
      + '<tbody id="rows"></tbody></table></div>'
      + '<div id="pager"></div></section>';

    let pageNow = 1;
    const pageSize = 6;
    apply();

    function filtered() {
      const q = (document.getElementById("q").value || "").toLowerCase();
      const st = document.getElementById("f-status").value;
      const md = document.getElementById("f-model").value;
      return D.AGENTS.filter(a =>
        (!q || a.name.toLowerCase().includes(q) || a.desc.toLowerCase().includes(q)) &&
        (!st || D.AGENT_STATUS[a.status][0] === st) &&
        (!md || a.model === md));
    }
    function apply() {
      const list = filtered();
      const start = (pageNow - 1) * pageSize;
      const rows = list.slice(start, start + pageSize);
      document.getElementById("result-count").textContent = "筛出 " + list.length + " 条";
      document.getElementById("rows").innerHTML = rows.length ? rows.map(rowHtml).join("")
        : "<tr><td colspan=\"8\">" + window.RcApp.empty("没有符合条件的 Agent", "调整筛选条件，或新建一个 Agent。") + "</td></tr>";
      wireRows();
      window.RcApp.paginate(document.getElementById("pager"), {
        total: list.length, pageSize: pageSize, page: pageNow,
        onGo: p => { pageNow = p; apply(); },
      });
    }
    function rowHtml(a) {
      const running = a.status === "running";
      return "<tr>"
        + '<td><a class="t-link" href="agents.html#detail">' + a.name + "</a>"
        + '<div class="t-sub">' + a.desc + "</div></td>"
        + '<td><span class="chip mono">' + a.model + "</span></td>"
        + "<td>" + badge(D.AGENT_STATUS[a.status]) + "</td>"
        + '<td class="mono">' + a.version + "</td>"
        + '<td class="t-num">' + F.num(a.conversations) + "</td>"
        + '<td class="t-num">' + F.pct(a.successRate) + "</td>"
        + '<td class="tag-dim mono">' + a.updatedAt + "</td>"
        + '<td><div class="t-actions">'
        + '<a class="btn btn-sm" href="agents.html#detail">' + icon("eye") + "</a>"
        + '<button class="btn btn-sm" data-run="' + a.id + '" data-perm="agent:run">' + icon(running ? "stop" : "play") + (running ? "停止" : "启动") + "</button>"
        + '<a class="btn btn-sm" href="agents.html#create" data-perm="agent:update">' + icon("pencil") + "</a>"
        + '<button class="btn btn-sm" data-del="' + a.id + '" data-perm="agent:delete">' + icon("trash") + "</button>"
        + "</div></td></tr>";
    }
    function wireRows() {
      document.querySelectorAll("[data-run]").forEach(b => b.addEventListener("click", () => {
        const a = D.AGENTS.find(x => x.id === +b.getAttribute("data-run"));
        a.status = a.status === "running" ? "stopped" : "running";
        window.RcApp.toast((a.status === "running" ? "已启动：" : "已停止：") + a.name, "ok");
        apply();
      }));
      document.querySelectorAll("[data-del]").forEach(b => b.addEventListener("click", async () => {
        const a = D.AGENTS.find(x => x.id === +b.getAttribute("data-del"));
        const ok = await window.RcApp.confirm({
          title: "删除 Agent",
          body: "将删除 <strong>" + a.name + "</strong> 及其全部对话记录。删除后可在版本历史中回滚，但对话数据不可恢复。",
          okText: "删除",
        });
        if (ok) {
          D.AGENTS.splice(D.AGENTS.indexOf(a), 1);
          window.RcApp.toast("已删除：" + a.name, "warn");
          apply();
        }
      }));
    }
    document.getElementById("q").addEventListener("input", () => { pageNow = 1; apply(); });
    document.getElementById("f-status").addEventListener("change", () => { pageNow = 1; apply(); });
    document.getElementById("f-model").addEventListener("change", () => { pageNow = 1; apply(); });
  }

  /* ========================= 创建 / 编辑 ========================= */
  function renderCreate() {
    page.innerHTML =
      '<div class="page-head"><div class="ph-text"><h1>新建 Agent</h1>'
      + '<p class="page-desc">配置基座模型、知识库与工具。保存草稿后仍可继续编辑，发布后对使用者可见。</p></div>'
      + '<div class="ph-actions">'
      + '<a class="btn" href="agents.html">取消</a>'
      + '<button class="btn" id="save-draft">保存草稿</button>'
      + '<button class="btn btn-primary" id="save-publish" data-perm="agent:publish">保存并发布</button>'
      + "</div></div>"

      + '<section class="panel"><div class="panel-head"><h2>基础信息</h2></div><div class="panel-body">'
      + '<div class="form-grid">'
      + field("名称", '<input class="input" value="智能客服助手" maxlength="50>', "2–50 个字符")
      + field("类型", '<select class="select"><option>对话型</option><option>分析型</option><option>创作型</option></select>')
      + field("描述", '<textarea class="textarea" style="min-height:70px">面向 C 端用户的售前咨询与售后服务，接入 FAQ 知识库与工单工具。</textarea>', "建议写清能力边界，帮助使用者预期")
      + field("关联模型", '<select class="select">' + D.MODELS.map(m => "<option" + (m.name === "qwen-plus" ? " selected" : "") + ">" + m.name + "（" + m.provider + "）</option>").join("") + "</select>")
      + "</div></div></section>"

      + '<section class="panel"><div class="panel-head"><h2>模型参数</h2></div><div class="panel-body">'
      + '<div class="form-grid">'
      + field("Temperature", range(0.7))
      + field("最大回复长度（tokens）", '<input class="input mono" value="2048">')
      + field("System Prompt", '<textarea class="textarea">你是融创产品的客服助手。基于知识库内容回答，不确定时说明并引导人工。禁止承诺未经核实的价格与时效。</textarea>', "引用知识库片段时附来源编号")
      + field("欢迎语", '<input class="input" value="您好，我是智能客服助手，可以帮您查询产品与售后问题。">')
      + "</div></div></section>"

      + '<section class="panel"><div class="panel-head"><h2>知识库与工具</h2></div><div class="panel-body">'
      + '<div class="field"><label>关联知识库</label><div class="check-row">'
      + D.KBS.map((k, i) => '<label class="switch"><input type="checkbox"' + (i < 2 ? " checked" : "") + '><span class="track"></span>' + k.name + "</label>").join("")
      + "</div></div>"
      + '<div class="field"><label>检索参数</label><div class="radio-row">'
      + '<span class="chip mono">topK = 6</span><span class="chip mono">阈值 ≥ 0.62</span><span class="chip mono">策略 = 向量+全文</span></div></div>'
      + '<div class="field"><label>关联工具</label><div class="check-row">'
      + D.TOOLS.filter(t => t.status === "enabled").map((t, i) => '<label class="switch"><input type="checkbox"' + (t.name === "工单查询" ? " checked" : "") + '><span class="track"></span>' + t.name + "</label>").join("")
      + "</div></div></div></section>";

    function field(label, input, hint) {
      return '<div class="field"><label>' + label + '<span class="req">*</span></label>' + input
        + (hint ? '<span class="hint">' + hint + "</span>" : "") + "</div>";
    }
    function range(v) {
      return '<div style="display:flex;align-items:center;gap:12px"><input type="range" min="0" max="2" step="0.1" value="' + v + '" style="flex:1" id="temp">'
        + '<output class="mono" id="temp-out" style="min-width:34px;text-align:right;color:var(--azure-ink)">' + v + "</output></div>";
    }
    const temp = document.getElementById("temp");
    temp.addEventListener("input", () => document.getElementById("temp-out").value = temp.value);

    document.getElementById("save-draft").addEventListener("click", () => {
      window.RcApp.toast("已保存为草稿", "ok");
      setTimeout(() => location.href = "agents.html", 700);
    });
    document.getElementById("save-publish") && document.getElementById("save-publish").addEventListener("click", async () => {
      const ok = await window.RcApp.confirm({
        title: "发布 Agent",
        body: "发布后将创建新版本 <strong>v2.4</strong>，使用者立即可见。确认发布？",
        okText: "发布", danger: false,
      });
      if (ok) { window.RcApp.toast("已发布 v2.4", "ok"); setTimeout(() => location.href = "agents.html", 700); }
    });
  }

  /* ========================= 详情 ========================= */
  function renderDetail() {
    const a = D.AGENTS[0];
    page.innerHTML =
      '<div class="page-head"><div class="ph-text">'
      + '<div style="display:flex;align-items:center;gap:10px"><h1>' + a.name + "</h1>" + badge(D.AGENT_STATUS[a.status]) + '<span class="chip mono">' + a.version + "</span></div>"
      + '<p class="page-desc">' + a.desc + "</p></div>"
      + '<div class="ph-actions">'
      + '<a class="btn" href="agents.html#monitor">' + icon("activity") + "运行监控</a>"
      + '<a class="btn" href="agents.html#versions">' + icon("gitbranch") + "版本历史</a>"
      + '<button class="btn" data-perm="agent:run">' + icon("stop") + "停止</button>"
      + '<a class="btn btn-primary" href="agents.html#create" data-perm="agent:update">' + icon("pencil") + "编辑</a>"
      + "</div></div>"

      + '<nav class="tabs"><a class="active" href="agents.html#detail">概览</a>'
      + '<a href="conversations.html">对话记录</a>'
      + '<a href="agents.html#versions">版本历史</a>'
      + '<a href="agents.html#monitor">运行监控</a></nav>'

      + '<div class="grid-4" style="margin-bottom:16px">'
      + stat("今日对话", "168") + stat("成功率（7 天）", "94.2%") + stat("平均响应", "6.8s") + stat("满意度", "4.6 / 5")
      + "</div>"

      + '<div class="grid-2">'
      + '<section class="panel"><div class="panel-head"><h2>近 7 天对话量</h2></div><div class="panel-body"><div id="ch-7d"></div></div></section>'
      + '<section class="panel"><div class="panel-head"><h2>配置摘要</h2><div class="ph-actions"><span class="tag-dim">只读</span></div></div>'
      + '<div class="panel-body"><dl class="desc-list">'
      + "<dt>基座模型</dt><dd><span class=\"chip mono\">" + a.model + "</span></dd>"
      + "<dt>Temperature</dt><dd class=\"mono\">0.7</dd>"
      + "<dt>知识库</dt><dd>产品手册库、售后 FAQ 库（topK 6）</dd>"
      + "<dt>工具</dt><dd>工单查询</dd>"
      + "<dt>创建人</dt><dd>李宁 · 2026-09-14</dd>"
      + "<dt>最近更新</dt><dd>" + a.updatedAt + "</dd>"
      + "</dl></div></section></div>"

      + '<section class="panel"><div class="panel-head"><h2>最近对话</h2>'
      + '<div class="ph-actions"><a class="btn btn-sm" href="conversations.html">查看全部</a></div></div>'
      + '<div class="panel-body"><div class="chat">'
      + D.CONVO_MESSAGES.slice(0, 4).map(m =>
          '<div class="msg ' + m.role + '"><span class="avatar sm plain">' + (m.role === "user" ? "客" : "A") + "</span>"
          + '<div><div class="m-body">' + m.text + "</div>"
          + '<div class="m-meta">' + m.time + (m.refs ? " · 引用：" + m.refs : "") + (m.tools ? " · 工具：" + m.tools : "") + "</div></div></div>").join("")
      + "</div></div></section>";

    function stat(l, v) { return '<div class="stat"><div class="s-label">' + l + '</div><div class="s-value" style="font-size:24px">' + v + "</div></div>"; }
    window.RcCharts.line("ch-7d", {
      labels: D.USAGE_DAYS.slice(-7), unit: "num",
      series: [{ name: "对话量", values: D.USAGE_CONVS.slice(-7).map(v => Math.round(v * 0.36)), area: true }],
    });
  }

  /* ========================= 版本历史 ========================= */
  function renderVersions() {
    page.innerHTML =
      '<div class="page-head"><div class="ph-text">'
      + '<h1>版本历史 · 智能客服助手</h1><p class="page-desc">每次发布生成一个版本快照，可对比差异并回滚。</p></div>'
      + '<div class="ph-actions"><a class="btn" href="agents.html#detail">返回详情</a></div></div>'

      + '<section class="panel"><div class="table-wrap"><table class="table">'
      + "<thead><tr><th>版本</th><th>发布时间</th><th>发布人</th><th>变更说明</th><th>状态</th><th style=\"text-align:right\">操作</th></tr></thead><tbody>"
      + D.AGENT_VERSIONS.map(v => "<tr>"
        + '<td class="t-main mono">' + v.ver + "</td>"
        + '<td class="mono tag-dim">' + v.publishedAt + "</td>"
        + "<td>" + v.publisher + "</td>"
        + '<td style="max-width:340px">' + v.note + "</td>"
        + "<td>" + (v.current ? badge(["当前版本", "ok"]) : badge(["历史", "info"])) + "</td>"
        + '<td><div class="t-actions">'
        + '<button class="btn btn-sm" data-diff="' + v.ver + '">对比</button>'
        + (v.current ? "" : '<button class="btn btn-sm" data-rollback="' + v.ver + '" data-perm="agent:rollback">' + icon("refresh") + "回滚到此版本</button>")
        + "</div></td></tr>").join("")
      + "</tbody></table></div></section>";

    document.querySelectorAll("[data-diff]").forEach(b => b.addEventListener("click", () => {
      const ver = b.getAttribute("data-diff");
      window.RcApp.openModal({
        title: "对比 " + ver + " → v2.3（当前）", wide: true,
        body: '<div class="code-block"><span class="cm"># 模型参数</span>\n'
          + 'topK: <span class="st">4</span> → <span class="kw">6</span>\n'
          + 'similarity_threshold: 0.58 → 0.62\n\n<span class="cm"># System Prompt 摘要</span>\n'
          + '<span class="st">- 兜底话术：</span>「我帮您确认后再答复」\n'
          + '<span class="kw">+ 兜底话术：</span>「该问题需要人工核实，正在为您转接」\n\n'
          + '<span class="cm"># 工具</span>\n' + '工具链不变（工单查询）</div>',
      });
    }));
    document.querySelectorAll("[data-rollback]").forEach(b => b.addEventListener("click", async () => {
      const ver = b.getAttribute("data-rollback");
      const ok = await window.RcApp.confirm({
        title: "回滚版本",
        body: "将把 Agent 配置回滚到 <strong>" + ver + "</strong>。当前配置会保留为历史版本，可随时切回。",
        okText: "回滚", danger: false,
      });
      if (ok) window.RcApp.toast("已回滚到 " + ver, "ok");
    }));
  }

  /* ========================= 监控 ========================= */
  function renderMonitor() {
    page.innerHTML =
      '<div class="page-head"><div class="ph-text">'
      + '<h1>运行监控 · 智能客服助手</h1><p class="page-desc">最近 14 天的对话量、成功率与响应耗时。</p></div>'
      + '<div class="ph-actions"><a class="btn" href="agents.html#detail">返回详情</a>'
      + '<div class="segmented"><button class="active">14 天</button><button>30 天</button></div></div></div>'

      + '<div class="grid-2">'
      + panel("对话量", '<div id="m1"></div>')
      + panel("成功率（%）", '<div id="m2"></div>')
      + panel("平均响应耗时（秒）", '<div id="m3"></div>')
      + panel("失败原因分布", '<div id="m4"></div>')
      + "</div>";

    function panel(t, b) { return '<section class="panel"><div class="panel-head"><h2>' + t + "</h2></div><div class=\"panel-body\">" + b + "</div></section>"; }
    const rate = [92, 93, 95, 94, 91, 96, 93, 90, 94, 95, 96, 95, 94, 94];
    const lat = [5.4, 5.9, 6.2, 7.1, 6.6, 6.0, 6.8, 7.4, 6.9, 6.4, 6.7, 7.0, 6.8, 6.8];
    window.RcCharts.line("m1", { labels: D.USAGE_DAYS, series: [{ name: "对话量", values: D.USAGE_CONVS.map(v => Math.round(v * 0.36)), area: true }] });
    window.RcCharts.line("m2", { labels: D.USAGE_DAYS, unit: "pct", series: [{ name: "成功率", values: rate, color: "#3e9db5", hideDots: true }] });
    window.RcCharts.line("m3", { labels: D.USAGE_DAYS, series: [{ name: "秒", values: lat, color: "#5b83b0", hideDots: true }] });
    window.RcCharts.donut("m4", {
      items: [
        { name: "工具超时", value: 41 },
        { name: "知识库未命中", value: 28 },
        { name: "模型格式异常", value: 17 },
        { name: "其他", value: 9 },
      ],
      center: { value: "95", label: "失败 127 通" },
    });
  }
})();
