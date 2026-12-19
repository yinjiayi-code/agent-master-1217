/* 个人资料（不挂权限，任何登录用户可改自己资料） */
(function () {
  "use strict";
  const icon = window.RcApp.icon;

  window.RcApp.init({ active: "dashboard", crumbs: [{ label: "个人资料", href: "profile.html" }] });

  const page = document.getElementById("page");
  const r = window.RcApp.Perm.role();

  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>个人资料</h1>'
    + '<p class="page-desc">查看与编辑你的基本信息。</p></div></div>'

    + '<section class="panel"><div class="panel-body" style="padding:0">'
    + '<div style="padding:26px 24px;border-bottom:1px solid var(--line);display:flex;align-items:center;gap:16px">'
    + '<span class="avatar" style="background:#fff;color:#1d4e9e;border:1px solid var(--line)">' + r.fullname.charAt(0) + "</span>"
    + '<div><div class="t-main">' + r.fullname + '</div><div class="t-sub mono">' + r.username + " · " + r.email + "</div></div>"
    + '<button class="btn btn-sm" style="margin-left:auto">' + icon("image") + "</button>"
    + '</div>'
    + '<div class="form-grid" style="padding:16px 24px">'
    + '<div class="field"><label>姓名</label><input class="input" value="' + r.fullname + '"></div>'
    + '<div class="field"><label>邮箱</label><input class="input" value="' + r.email + '"></div>'
    + '<div class="field"><label>部门</label><input class="input" value="AI 平台部"></div>'
    + '<div class="field"><label>职位</label><input class="input" value="高级前端工程师"></div>'
    + '<div class="field"><label>所在地</label><input class="input" value="上海市徐汇区"></div>'
    + '<div class="field span-2"><label>个人简介</label><textarea class="textarea" style="min-height:80px">热爱构建 AI Agent 应用，关注 RAG 与工具编排。</textarea></div>'
    + '</div>'
    + '<div style="padding:12px 24px 20px"><button class="btn btn-primary">保存</button></div></div></section>'

    + '<section class="panel"><div class="panel-head"><h2>我的统计</h2></div>'
    + '<div class="panel-body"><div class="grid-4">'
    + '<div class="stat"><div class="s-label">' + icon("bot") + "创建 Agent</div><div class=\"s-value\">3</div></div>"
    + '<div class="stat"><div class="s-label">' + icon("filetext") + "发布 Prompt</div><div class=\"s-value\">5</div></div>"
    + '<div class="stat"><div class="s-label">' + icon("database") + "知识库文档</div><div class=\"s-value\">12</div></div>"
    + '<div class="stat"><div class="s-label">' + icon("activity") + "本月调用</div><div class=\"s-value\">2,140</div></div>"
    + "</div></div></section>";

  page.querySelector("button.btn-primary").addEventListener("click", () => {
    window.RcApp.toast("资料已保存", "ok");
  });
  window.RcApp.applyPerms();
})();
