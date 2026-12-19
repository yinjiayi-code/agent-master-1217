/* ==========================================================================
   融创Agent平台 UI 原型 — 外壳渲染 / 权限模拟 / 通用交互
   ========================================================================== */
window.RcApp = (function () {
  "use strict";
  const D = window.RcData, I = window.RcIcons;

  /* —— 导航结构（与 app/src/layouts/DashboardLayout.tsx 对齐） —— */
  const NAV = [
    { key: "dashboard", label: "工作台", icon: "dashboard", href: "dashboard.html", perm: null },
    { key: "agents", label: "Agent 管理", icon: "bot", href: "agents.html", perm: "agent:read" },
    { key: "models", label: "模型管理", icon: "brain", href: "models.html", perm: "model:read" },
    { key: "prompts", label: "Prompt 管理", icon: "filetext", href: "prompts.html", perm: "prompt:read" },
    { key: "knowledge", label: "知识库", icon: "database", href: "knowledge.html", perm: "knowledge:read" },
    { key: "tools", label: "工具管理", icon: "wrench", href: "tools.html", perm: "tool:read" },
    { key: "conversations", label: "对话日志", icon: "message", href: "conversations.html", perm: null },
    { key: "analytics", label: "数据统计", icon: "chart", href: "analytics.html", perm: null },
  ];
  const NAV_SYSTEM = {
    key: "system", label: "系统管理", icon: "settings",
    children: [
      { key: "system-users", label: "用户管理", href: "system-users.html", perm: "system:user:list" },
      { key: "system-roles", label: "角色权限", href: "system-roles.html", perm: "system:role:list" },
      { key: "system-permissions", label: "权限管理", href: "system-permissions.html", perm: "system:permission:list" },
      { key: "system-api-keys", label: "API 密钥", href: "system-api-keys.html", perm: null },
      { key: "system-audit", label: "审计日志", href: "system-audit.html", perm: null },
      { key: "system-alerts", label: "告警规则", href: "system-alerts.html", perm: null },
      { key: "system-settings", label: "系统配置", href: "system-settings.html", perm: null },
    ],
  };

  /* —— 当前角色（模拟 localStorage 缓存的 user_permissions） —— */
  const ROLE_KEY = "rc_proto_role";
  let roleKey = "admin";
  try { roleKey = localStorage.getItem(ROLE_KEY) || "admin"; } catch (e) { roleKey = "admin"; }
  if (!D.ROLES[roleKey]) roleKey = "admin";

  const Perm = {
    role() { return D.ROLES[roleKey]; },
    key() { return roleKey; },
    has(code) {
      if (!code) return true;
      const r = D.ROLES[roleKey];
      return r.is_superuser || r.perms.indexOf(code) !== -1;
    },
    set(key) {
      try { localStorage.setItem(ROLE_KEY, key); } catch (e) { /* 原型：忽略 */ }
    },
    /* data-perm="agent:delete" 或 data-perm-any="a,b"：无权限则隐藏（与前端按钮级控制方案一致） */
    apply(root) {
      (root || document).querySelectorAll("[data-perm]").forEach(el => {
        const codes = el.getAttribute("data-perm").split(",").map(s => s.trim()).filter(Boolean);
        const anyMode = el.hasAttribute("data-perm-any");
        const ok = anyMode ? codes.some(c => Perm.has(c)) : codes.every(c => Perm.has(c));
        if (!ok) el.remove();
      });
    },
  };

  /* —— 外壳渲染 —— */
  function renderShell(opts) {
    const r = Perm.role();

    const aside = document.createElement("aside");
    aside.className = "sidebar";
    let navHtml = '<nav class="sidebar-nav" aria-label="主导航">'
      + '<div class="nav-group-label">平台功能</div>';
    NAV.forEach(n => {
      if (!Perm.has(n.perm)) return;
      navHtml += '<a class="nav-item' + (n.key === opts.active ? " active" : "") + '" href="' + n.href + '">'
        + I.icon(n.icon) + '<span class="nav-label">' + n.label + "</span></a>";
    });
    const sysChildren = NAV_SYSTEM.children.filter(c => Perm.has(c.perm));
    if (sysChildren.length) {
      const sysActive = sysChildren.some(c => c.key === opts.active);
      navHtml += '<div class="nav-group-label">系统设置</div>'
        + '<button class="nav-item' + (sysActive ? " active" : "") + '" data-nav-toggle aria-expanded="' + (sysActive ? "true" : "false") + '">'
        + I.icon(NAV_SYSTEM.icon) + '<span class="nav-label">' + NAV_SYSTEM.label + "</span>" + I.icon("chevright", "nav-caret") + "</button>"
        + '<div class="nav-sub' + (sysActive ? " open" : "") + '">';
      sysChildren.forEach(c => {
        navHtml += '<a class="nav-item' + (c.key === opts.active ? " active" : "") + '" href="' + c.href + '"><span class="nav-label">' + c.label + "</span></a>";
      });
      navHtml += "</div>";
    }
    navHtml += "</nav>";

    aside.innerHTML =
      '<div class="sidebar-logo">'
      + '<span class="logo-mark">' + I.icon("layers") + "</span>"
      + '<span><span class="logo-name">融创 Agent</span><br><span class="logo-sub">ENTERPRISE</span></span>'
      + "</div>"
      + navHtml
      + '<div class="sidebar-foot">'
      + '<button class="sidebar-user" data-user-toggle aria-haspopup="true">'
      + '<span class="avatar">' + r.fullname.charAt(0) + "</span>"
      + '<span><span class="u-name">' + r.fullname + '</span><span class="u-mail">' + r.email + "</span></span>"
      + I.icon("chevdown")
      + "</button>"
      + '<div class="proto-note">UI 原型 · 模拟数据</div>'
      + "</div>";

    /* 面包屑 */
    let crumbHtml = '<a href="dashboard.html">' + I.icon("home") + "</a>";
    (opts.crumbs || []).forEach((c, i) => {
      crumbHtml += I.icon("chevright");
      if (c.href && i < (opts.crumbs.length - 1)) crumbHtml += '<a href="' + c.href + '">' + c.label + "</a>";
      else crumbHtml += '<span class="crumb-cur">' + c.label + "</span>";
    });

    const topbar = document.createElement("header");
    topbar.className = "topbar";
    topbar.innerHTML =
      '<div class="breadcrumb">' + crumbHtml + "</div>"
      + '<div class="topbar-right">'
      + '<span class="proto-tag">原型演示</span>'
      + '<div class="role-switch" role="group" aria-label="切换演示角色">'
      + '<span class="role-label">登录身份</span>'
      + ["admin", "operator", "viewer"].map(k =>
          '<button data-role="' + k + '"' + (k === Perm.key() ? ' class="active"' : "") + ">" + D.ROLES[k].name + "</button>").join("")
      + "</div>"
      + '<button class="btn btn-ghost btn-icon" data-bell aria-label="通知">' + I.icon("bell") + "</button>"
      + "</div>";

    const main = document.createElement("div");
    main.className = "main";
    main.appendChild(topbar);

    const shell = document.createElement("div");
    shell.className = "shell";
    shell.appendChild(aside);
    const content = document.createElement("div");
    content.className = "content";
    content.appendChild(document.getElementById("page"));
    main.appendChild(content);
    shell.appendChild(main);

    document.body.insertBefore(shell, document.body.firstChild);

    /* 用户下拉菜单 */
    const menu = document.createElement("div");
    menu.className = "user-menu";
    menu.innerHTML =
      '<a href="profile.html">' + I.icon("user") + "个人资料</a>"
      + '<a href="settings.html">' + I.icon("settings") + "账户设置</a>"
      + '<button class="danger" data-logout>' + I.icon("logout") + "退出登录</button>";
    aside.querySelector(".sidebar-foot").appendChild(menu);

    /* 交互接线 */
    aside.querySelector("[data-user-toggle]").addEventListener("click", e => {
      e.stopPropagation(); menu.classList.toggle("open");
    });
    aside.querySelector("[data-nav-toggle]") && aside.querySelector("[data-nav-toggle]").addEventListener("click", e => {
      const open = e.currentTarget.getAttribute("aria-expanded") === "true";
      e.currentTarget.setAttribute("aria-expanded", String(!open));
      aside.querySelector(".nav-sub").classList.toggle("open", !open);
    });
    document.addEventListener("click", e => {
      if (!menu.contains(e.target)) menu.classList.remove("open");
      const placeholder = e.target.closest ? e.target.closest('a[href="#"]') : null;
      if (placeholder) { e.preventDefault(); }
    });
    topbar.querySelectorAll("[data-role]").forEach(b => {
      b.addEventListener("click", () => { Perm.set(b.getAttribute("data-role")); location.reload(); });
    });
    menu.querySelector("[data-logout]").addEventListener("click", () => { location.href = "login.html"; });
    topbar.querySelector("[data-bell]").addEventListener("click", () => {
      toast("3 条未读告警：本地 vLLM 集群连接失败 等", "warn");
    });
  }

  /* —— Toast —— */
  let toastStack = null;
  function toast(msg, kind, ms) {
    if (!toastStack) {
      toastStack = document.createElement("div");
      toastStack.className = "toast-stack";
      document.body.appendChild(toastStack);
    }
    const t = document.createElement("div");
    t.className = "toast " + (kind || "info");
    const ic = kind === "ok" ? "checkcircle" : kind === "warn" ? "alert" : "info";
    t.innerHTML = I.icon(ic) + "<span>" + msg + "</span>";
    toastStack.appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 320); }, ms || 2600);
  }

  /* —— 确认对话框（删除确认，统一样式） —— */
  function confirmDialog(cfg) {
    return new Promise(resolve => {
      const mask = document.createElement("div");
      mask.className = "modal-mask open";
      mask.innerHTML =
        '<div class="modal" role="dialog" aria-modal="true" aria-labelledby="rc-modal-title">'
        + '<div class="modal-head">' + I.icon("alert") + "<h3 id=\"rc-modal-title\">" + (cfg.title || "确认操作") + "</h3>"
        + '<button class="modal-close" data-close aria-label="关闭">' + I.icon("x") + "</button></div>"
        + '<div class="modal-body">' + (cfg.body || "") + "</div>"
        + '<div class="modal-foot">'
        + '<button class="btn" data-cancel>' + (cfg.cancelText || "取消") + "</button>"
        + '<button class="btn ' + (cfg.danger === false ? "btn-primary" : "btn-danger") + '" data-ok>' + (cfg.okText || "确认") + "</button>"
        + "</div></div>";
      document.body.appendChild(mask);
      const close = v => { mask.remove(); resolve(v); };
      mask.querySelector("[data-close]").addEventListener("click", () => close(false));
      mask.querySelector("[data-cancel]").addEventListener("click", () => close(false));
      mask.querySelector("[data-ok]").addEventListener("click", () => close(true));
      mask.addEventListener("click", e => { if (e.target === mask) close(false); });
      document.addEventListener("keydown", function esc(e) { if (e.key === "Escape") { document.removeEventListener("keydown", esc); close(false); } });
      mask.querySelector("[data-ok]").focus();
    });
  }

  /* —— 通用模态（表单） —— */
  function openModal(cfg) {
    const mask = document.createElement("div");
    mask.className = "modal-mask open";
    mask.innerHTML =
      '<div class="modal' + (cfg.wide ? " wide" : "") + '" role="dialog" aria-modal="true">'
      + '<div class="modal-head"><h3>' + (cfg.title || "") + "</h3>"
      + '<button class="modal-close" data-close aria-label="关闭">' + I.icon("x") + "</button></div>"
      + '<div class="modal-body">' + (cfg.body || "") + "</div>"
      + '<div class="modal-foot">'
      + (cfg.actions || '<button class="btn" data-close2>关闭</button>')
      + "</div></div>";
    document.body.appendChild(mask);
    const close = () => mask.remove();
    mask.querySelectorAll("[data-close],[data-close2]").forEach(b => b.addEventListener("click", close));
    mask.addEventListener("click", e => { if (e.target === mask) close(); });
    return { el: mask, close: close };
  }

  /* —— 分页 —— */
  function paginate(el, cfg) {
    if (typeof el === "string") el = document.getElementById(el);
    const pages = Math.max(1, Math.ceil(cfg.total / cfg.pageSize));
    const win = [];
    for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - cfg.page) <= 1) win.push(i);
    let html = '<div class="pagination"><span class="p-total">共 ' + cfg.total + " 条 · 第 " + cfg.page + " / " + pages + ' 页</span>';
    html += '<button data-go="' + (cfg.page - 1) + '"' + (cfg.page <= 1 ? " disabled" : "") + " aria-label=\"上一页\">‹</button>";
    let prev = 0;
    win.forEach(i => {
      if (prev && i - prev > 1) html += '<span style="color:var(--ink-3);padding:0 4px">…</span>';
      html += '<button data-go="' + i + '"' + (i === cfg.page ? ' class="active"' : "") + ">" + i + "</button>";
      prev = i;
    });
    html += '<button data-go="' + (cfg.page + 1) + '"' + (cfg.page >= pages ? " disabled" : "") + " aria-label=\"下一页\">›</button></div>";
    el.innerHTML = html;
    el.querySelectorAll("[data-go]").forEach(b => b.addEventListener("click", () => {
      const p = parseInt(b.getAttribute("data-go"), 10);
      if (p >= 1 && p <= pages && p !== cfg.page) cfg.onGo(p);
    }));
  }

  /* —— 徽标：传 [状态 tuple] 或 [文字, tone] —— */
  function badge(tuple) { return '<span class="badge ' + tuple[1] + '"><span class="dot"></span>' + tuple[0] + "</span>"; }

  /* —— 数字格式 —— */
  const fmt = {
    num: n => (n == null ? "—" : Number(n).toLocaleString("zh-CN")),
    pct: n => (n == null ? "—" : n.toFixed(1) + "%"),
    money: n => "¥" + (n == null ? "—" : Number(n).toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })),
    stars: n => {
      const full = Math.round(n);
      let s = "";
      for (let i = 0; i < 5; i++) s += i < full ? "★" : "☆";
      return '<span style="color:var(--warn)">' + s + "</span>";
    },
  };

  /* 空状态 */
  function empty(title, desc) {
    return '<div class="empty">' + I.icon("info") + '<div class="e-title">' + title + '</div><div class="e-desc">' + (desc || "") + "</div></div>";
  }

  return {
    init: opts => { renderShell(opts); },
    applyPerms: () => Perm.apply(document),
    Perm: Perm, toast: toast, confirm: confirmDialog, openModal: openModal,
    paginate: paginate, badge: badge, fmt: fmt, empty: empty, icon: I.icon,
  };
})();
