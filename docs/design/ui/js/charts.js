/* ==========================================================================
   融创Agent平台 UI 原型 — 轻量 SVG 图表（无第三方依赖）
   配色：霜蓝家族（azure / teal / navy / slate），不使用红粉色系
   ========================================================================== */
window.RcCharts = (function () {
  "use strict";
  const C = ["#2e6bd6", "#3e9db5", "#5b83b0", "#8fb3d9", "#31506e", "#7e92a8"];
  let uid = 0;

  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;"); }

  /* 折线 / 面积图 */
  function line(el, cfg) {
    const W = 720, H = cfg.height || 240, padL = 46, padR = 14, padT = 14, padB = 30;
    const iw = W - padL - padR, ih = H - padT - padB;
    const series = cfg.series;
    let max = 0;
    series.forEach(s => s.values.forEach(v => { if (v > max) max = v; }));
    max = niceMax(max);
    const labels = cfg.labels || [];
    const x = i => padL + (labels.length === 1 ? iw / 2 : i * iw / (labels.length - 1));
    const y = v => padT + ih - (v / max) * ih;

    let g = "";
    /* 网格 + 纵轴刻度 */
    for (let t = 0; t <= 4; t++) {
      const v = max * t / 4, yy = y(v);
      g += '<line x1="' + padL + '" y1="' + yy + '" x2="' + (W - padR) + '" y2="' + yy + '" stroke="#dde6f0" stroke-width="1"/>';
      g += '<text x="' + (padL - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="10.5" fill="#7e92a8">' + tickLabel(v, cfg.unit) + "</text>";
    }
    /* 横轴标签（抽样） */
    labels.forEach((l, i) => {
      if (labels.length > 8 && i % Math.ceil(labels.length / 7) !== 0 && i !== labels.length - 1) return;
      g += '<text x="' + x(i) + '" y="' + (H - 10) + '" text-anchor="middle" font-size="10.5" fill="#7e92a8">' + esc(l) + "</text>";
    });
    /* 序列 */
    series.forEach((s, si) => {
      const color = s.color || C[si % C.length];
      let d = "";
      s.values.forEach((v, i) => { d += (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); });
      if (s.area) {
        const gid = "rcg" + (++uid);
        d += "L" + x(s.values.length - 1).toFixed(1) + " " + y(0) + "L" + x(0).toFixed(1) + " " + y(0) + "Z";
        g += '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">'
          + '<stop offset="0" stop-color="' + color + '" stop-opacity=".26"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient></defs>'
          + '<path d="' + d + '" fill="url(#' + gid + ')"/>';
      }
      g += '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>';
      if (!s.hideDots) s.values.forEach((v, i) => {
        g += '<circle cx="' + x(i) + '" cy="' + y(v) + '" r="2.6" fill="#fff" stroke="' + color + '" stroke-width="1.6"><title>' + esc(labels[i]) + "：" + fmtVal(v, cfg.unit) + "</title></circle>";
      });
    });
    render(el, W, H, g, series.map((s, i) => ({ name: s.name, color: s.color || C[i % C.length] })));
  }

  /* 柱状图（可多序列并排） */
  function bar(el, cfg) {
    const W = 720, H = cfg.height || 240, padL = 46, padR = 14, padT = 14, padB = 30;
    const iw = W - padL - padR, ih = H - padT - padB;
    const series = cfg.series, labels = cfg.labels || [];
    let max = 0;
    series.forEach(s => s.values.forEach(v => { if (v > max) max = v; }));
    max = niceMax(max);
    const groupW = iw / labels.length;
    const barW = Math.min(26, (groupW - 10) / series.length);
    let g = "";
    for (let t = 0; t <= 4; t++) {
      const v = max * t / 4, yy = padT + ih - (v / max) * ih;
      g += '<line x1="' + padL + '" y1="' + yy + '" x2="' + (W - padR) + '" y2="' + yy + '" stroke="#dde6f0"/>';
      g += '<text x="' + (padL - 8) + '" y="' + (yy + 4) + '" text-anchor="end" font-size="10.5" fill="#7e92a8">' + tickLabel(v, cfg.unit) + "</text>";
    }
    labels.forEach((l, i) => {
      const cx = padL + groupW * i + groupW / 2;
      if (labels.length <= 14 || i % 2 === 0)
        g += '<text x="' + cx + '" y="' + (H - 10) + '" text-anchor="middle" font-size="10.5" fill="#7e92a8">' + esc(l) + "</text>";
      series.forEach((s, si) => {
        const v = s.values[i]; if (v == null) return;
        const h = (v / max) * ih;
        const bx = cx - (series.length * barW + (series.length - 1) * 4) / 2 + si * (barW + 4);
        const color = s.color || C[si % C.length];
        g += '<rect x="' + bx.toFixed(1) + '" y="' + (padT + ih - h).toFixed(1) + '" width="' + barW + '" height="' + h.toFixed(1) + '" rx="3" fill="' + color + '" opacity=".88">'
          + "<title>" + esc(l) + " · " + esc(s.name) + "：" + fmtVal(v, cfg.unit) + "</title></rect>";
      });
    });
    render(el, W, H, g, series.map((s, i) => ({ name: s.name, color: s.color || C[i % C.length] })));
  }

  /* 环形图 */
  function donut(el, cfg) {
    const W = 320, H = cfg.height || 240;
    const cx = 150, cy = H / 2, r = Math.min(95, H / 2 - 14), ir = r * 0.62;
    const items = cfg.items;
    const total = items.reduce((a, b) => a + b.value, 0) || 1;
    let ang = -Math.PI / 2, g = "";
    items.forEach((it, i) => {
      const a0 = ang, a1 = ang + (it.value / total) * Math.PI * 2; ang = a1;
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const p = (rad, an) => [(cx + rad * Math.cos(an)).toFixed(2), (cy + rad * Math.sin(an)).toFixed(2)];
      const color = it.color || C[i % C.length];
      g += '<path d="M' + p(r, a0) + "A" + r + " " + r + " 0 " + large + " 1 " + p(r, a1)
        + "L" + p(ir, a1) + "A" + ir + " " + ir + " 0 " + large + " 0 " + p(ir, a0) + 'Z" fill="' + color + '" opacity=".88">'
        + "<title>" + esc(it.name) + "：" + fmtVal(it.value, cfg.unit) + "（" + (it.value / total * 100).toFixed(1) + "%）</title></path>";
    });
    if (cfg.center) {
      g += '<text x="' + cx + '" y="' + (cy - 4) + '" text-anchor="middle" font-size="20" font-weight="600" fill="#14283d" font-family="Space Grotesk, sans-serif">' + esc(cfg.center.value) + "</text>"
        + '<text x="' + cx + '" y="' + (cy + 14) + '" text-anchor="middle" font-size="10.5" fill="#7e92a8">' + esc(cfg.center.label) + "</text>";
    }
    render(el, W, H, g, items.map((it, i) => ({ name: it.name, color: it.color || C[i % C.length] })), true);
  }

  function render(el, W, H, inner, legend, noLegend) {
    const svg = '<svg viewBox="0 0 ' + W + " " + H + '" role="img" preserveAspectRatio="xMidYMid meet">' + inner + "</svg>";
    let html = '<div class="chart-box">' + svg + "</div>";
    if (!noLegend && legend && legend.length > 1) {
      html += '<div class="legend">' + legend.map(l =>
        '<span class="lg"><span class="swatch" style="background:' + l.color + '"></span>' + esc(l.name) + "</span>").join("") + "</div>";
    }
    if (typeof el === "string") el = document.getElementById(el);
    if (el) el.innerHTML = html;
  }

  function niceMax(v) {
    if (v <= 0) return 10;
    const mag = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / mag;
    const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 4 ? 4 : n <= 5 ? 5 : 10;
    return step * mag;
  }
  function tickLabel(v, unit) {
    if (unit === "money") return v >= 10000 ? (v / 10000).toFixed(1) + "万" : String(Math.round(v));
    if (v >= 10000) return (v / 10000).toFixed(1) + "万";
    if (v >= 1000) return (v / 1000).toFixed(1) + "k";
    return String(Math.round(v * 10) / 10);
  }
  function fmtVal(v, unit) {
    if (unit === "money") return "¥" + Number(v).toLocaleString("zh-CN");
    if (unit === "pct") return v + "%";
    return Number(v).toLocaleString("zh-CN");
  }

  return { line: line, bar: bar, donut: donut, colors: C };
})();
