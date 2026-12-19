/* 数据统计：用量 / 费用 / 效果评估（三页共用，按 data-view 分发） */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon;
  const page = document.getElementById("page");
  const view = page.getAttribute("data-view") || "analytics-usage";
  const meta = {
    "analytics-usage": { title: "用量统计", desc: "平台调用量 / Token 消耗 / 费用趋势。", href: "analytics.html" },
    "analytics-costs": { title: "费用分析", desc: "模型费用追踪与预算控制。", href: "analytics-costs.html" },
    "analytics-eval": { title: "效果评估", desc: "对话质量与满意度评估视图。", href: "analytics-evaluation.html" },
  };
  window.RcApp.init({ active: "analytics", crumbs: [{ label: meta[view].title, href: meta[view].href }] });

  if (view === "analytics-costs") renderCosts();
  else if (view === "analytics-eval") renderEval();
  else renderUsage();
  window.RcApp.applyPerms();

  function panel(t, b) {
    return '<section class="panel"><div class="panel-head"><h2>' + t + '</h2></div><div class="panel-body">' + b + "</div></section>";
  }
  function stat(label, value, delta) {
    return '<div class="stat"><div class="s-label">' + label + '</div><div class="s-value">' + value + '</div><div class="s-delta">' + (delta || "") + "</div></div>";
  }

  /* ---------- 用量统计 ---------- */
  function renderUsage() {
    page.innerHTML =
      '<div class="page-head"><div class="ph-text"><h1>' + meta[view].title + "</h1>"
      + '<p class="page-desc">' + meta[view].desc + "</p></div>"
      + '<div class="ph-actions"><div class="segmented"><button class="active">今日</button><button>7 天</button><button>30 天</button></div></div></div>'
      + '<div class="grid-4" style="margin-bottom:16px">'
      + stat(icon("zap") + "总调用量", "14,892", "较昨日 +7.4%")
      + stat(icon("activity") + "Token 消耗", "168.2M", "较昨日 +12.1%")
      + stat(icon("gauge") + "平均延迟", "2.4s", "较昨日 −3.1%")
      + stat(icon("checkcircle") + "成功率", "92.6%", "较昨日 +0.8%")
      + "</div>"
      + '<div class="grid-2" style="margin-bottom:16px">'
      + panel("近 14 天调用量趋势", '<div id="u-line"></div>')
      + panel("调用量按 Agent 分布", '<div id="u-bar"></div>')
      + "</div>"      + panel("模型明细",
        '<div class="table-wrap"><table class="table"><thead><tr>'
        + "<th>模型</th><th>调用量</th><th>Token 消耗</th><th>费用估算</th><th>成功率</th></tr></thead><tbody>"
        + D.COST_BY_MODEL.map(function (m) {
          return "<tr><td class=\"t-main\">" + m.model + "</td><td class=\"t-num\">" + F.num(Math.round(m.cost * 8.2)) + "</td>"
            + '<td class="t-num">' + F.num(Math.round(m.cost * 42)) + "</td><td>" + F.money(m.cost) + "</td>"
            + '<td class="t-num">' + (90 + m.cost % 8).toFixed(1) + "%</td></tr>";
        }).join("")
        + "</tbody></table></div>"
        + '<div id="u-pager"></div>');

    const RcCharts = window.RcCharts;
    RcCharts.line("u-line", {
      labels: D.USAGE_DAYS, unit: "num",
      series: [{ name: "调用量", values: D.USAGE_CONVS, area: true }],
    });
    RcCharts.bar("u-bar", {
      labels: D.DASHBOARD.agentTop.map(function (a) { return a.name.replace(/助手|专家/g, ""); }), unit: "num",
      series: [{ name: "调用量", values: D.DASHBOARD.agentTop.map(function (a) { return a.value; }) }],
    });
    window.RcApp.paginate("u-pager", { total: 32, pageSize: 10, page: 1, onGo: function () { window.RcApp.toast("分页为原型演示", "info"); } });
  }

  /* ---------- 费用分析 ---------- */
  function renderCosts() {
    const total = D.COST_BY_MODEL.reduce(function (a, b) { return a + b.cost; }, 0);
    page.innerHTML =
      '<div class="page-head"><div class="ph-text"><h1>' + meta[view].title + "</h1>"
      + '<p class="page-desc">' + meta[view].desc + "（2026-12 累计）</p></div>"
      + '<div class="ph-actions"><div class="segmented"><button class="active">本月</button><button>上月</button><button>季度</button></div></div></div>'
      + '<div class="grid-4" style="margin-bottom:16px">'
      + stat(icon("coin") + "本月费用", F.money(total), "较上月 +12.1%")
      + stat(icon("calendar") + "日均费用", F.money(total / 18), "预算 ¥500/日")
      + stat(icon("gauge") + "Token 均价", "¥0.34 / 1K", "按输入输出加权")
      + stat(icon("alert") + "预算使用率", "23.4%", "月度预算 ¥50,000")
      + "</div>"
      + '<div class="grid-2" style="margin-bottom:16px">'
      + panel("费用按模型分布", '<div id="c-donut"></div>')
      + panel("预算使用进度",
        '<div class="progress" style="height:12px;margin:6px 0 10px"><div class="bar" style="width:23.4%"></div></div>'
        + '<div class="mono" style="font-size:12.5px;color:var(--ink-2)">已用 ' + F.money(total) + " / ¥50,000.00（23.4%）</div>"
        + '<div class="notice" style="margin-top:14px">' + icon("info") + '<span>按当前日均速度，预计 12 月 26 日触达告警阈值（¥40,000）。</span></div>')
      + "</div>"
      + panel("模型费用明细",
        '<div class="table-wrap"><table class="table"><thead><tr>'
        + "<th>模型</th><th>调用量</th><th>输入 Token</th><th>输出 Token</th><th>费用</th><th>占比</th></tr></thead><tbody>"
        + D.COST_BY_MODEL.map(function (m) {
          const pct = (m.cost / total * 100).toFixed(1);
          return "<tr><td class=\"t-main\">" + m.model + "</td><td class=\"t-num\">" + F.num(Math.round(m.cost * 8.2)) + "</td>"
            + '<td class="t-num">' + F.num(Math.round(m.cost * 30)) + "</td><td>" + F.num(Math.round(m.cost * 12)) + "</td>"
            + "<td>" + F.money(m.cost) + "</td><td><div style=\"display:flex;align-items:center;gap:8px\"><div class=\"progress\" style=\"width:110px\"><div class=\"bar\" style=\"width:" + pct + "%\"></div></div><span class=\"mono\" style=\"font-size:12px\">" + pct + "%</span></div></td></tr>";
        }).join("")
        + "</tbody></table></div>");

    const RcCharts = window.RcCharts;
    RcCharts.donut("c-donut", {
      items: D.COST_BY_MODEL.map(function (m) { return { name: m.model, value: m.cost }; }),
      center: { value: F.money(total).replace("¥", "¥"), label: "本月合计" },
      unit: "money",
    });
  }

  /* ---------- 效果评估 ---------- */
  function renderEval() {
    page.innerHTML =
      '<div class="page-head"><div class="ph-text"><h1>' + meta[view].title + "</h1>"
      + '<p class="page-desc">' + meta[view].desc + "（近 7 天）</p></div></div>"
      + '<div class="grid-4" style="margin-bottom:16px">'
      + stat(icon("star") + "平均满意度", "4.4 / 5", "较上周 +0.2")
      + stat(icon("message") + "标注覆盖率", "68%", "共 1,240 条已标注")
      + stat(icon("alert") + "需优化对话", "87 条", "占失败对话 34%")
      + stat(icon("activity") + "平均轮数", "6.2", "较上周 −0.4")
      + "</div>"
      + '<div class="grid-2" style="margin-bottom:16px">'
      + panel("满意度趋势（7 天）", '<div id="e-line"></div>')
      + panel("常见问题分布", '<div id="e-donut"></div>')
      + "</div>"
      + panel("Agent 效果排行",
        '<div class="table-wrap"><table class="table"><thead><tr>'
        + "<th>Agent</th><th>满意度</th><th>成功率</th><th>平均轮数</th><th>转人工率</th></tr></thead><tbody>"
        + D.EVAL_ROWS.map(function (r) {
          return "<tr><td class=\"t-main\"><a class=\"t-link\" href=\"agents.html#detail\">" + r.agent + "</a></td>"
            + '<td>' + F.stars(r.satisfaction) + '</td><td class="t-num">' + r.successRate + "%</td>"
            + '<td class="t-num">' + r.avgRounds + "</td>"
            + '<td class="t-num">' + (r.transfer == null ? "—" : r.transfer + "%") + "</td></tr>";
        }).join("")
        + "</tbody></table></div>");

    const RcCharts = window.RcCharts;
    RcCharts.line("e-line", {
      labels: ["12-12", "12-13", "12-14", "12-15", "12-16", "12-17", "12-18"],
      series: [{ name: "平均满意度", values: [4.2, 4.3, 4.1, 4.4, 4.5, 4.4, 4.4], color: "#3e9db5", area: true }],
    });
    RcCharts.donut("e-donut", {
      items: [
        { name: "回答不准确", value: 34 },
        { name: "知识库未覆盖", value: 26 },
        { name: "响应太慢", value: 18 },
        { name: "理解错误", value: 13 },
        { name: "格式问题", value: 9 },
      ],
      center: { value: "87", label: "待优化" },
    });
  }
})();
