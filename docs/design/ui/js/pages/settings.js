/* 账户设置：密码 / 安全 / 通知 / 偏好，统一保存（不挂权限） */
(function () {
  "use strict";
  const icon = window.RcApp.icon;

  window.RcApp.init({ active: "dashboard", crumbs: [{ label: "账户设置", href: "settings.html" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>账户设置</h1>'
    + '<p class="page-desc">个人安全、通知与偏好设置。</p></div></div>'

    + '<section class="panel"><div class="panel-head"><h2>密码修改</h2></div>'
    + '<div class="panel-body"><div class="form-grid">'
    + '<div class="field"><label>当前密码</label><input class="input" type="password"></div>'
    + '<div class="field"><label>新密码</label><input class="input" type="password"><div class="hint">≥8 位，含大小写字母、数字与特殊字符</div></div>'
    + '<div class="field"><label>确认新密码</label><input class="input" type="password"></div>'
    + '</div></div></section>'

    + '<section class="panel"><div class="panel-head"><h2>安全设置</h2></div>'
    + '<div class="panel-body">'
    + '<div style="display:flex;justify-content:space-between;align-items:center;padding:12px 0;border-bottom:1px solid var(--line)">'
    + '<span>双因素认证</span><label class="switch"><input type="checkbox"><span class="track"></span></label>'
    + '</div>'
    + '<div style="padding:12px 0;border-bottom:1px solid var(--line);display:flex;justify-content:space-between;align-items:center">'
    + '<span>会话超时</span><select class="select" style="width:140px"><option>30 分钟</option><option>1 小时</option><option>2 小时</option><option>永不</option></select>'
    + '</div>'
    + '<div style="padding:12px 0;display:flex;justify-content:space-between;align-items:center">'
    + '<span>登录失败锁定</span><span class="chip mono">5 次</span>'
    + '</div>'
    + '</div></section>'

    + '<section class="panel"><div class="panel-head"><h2>通知设置</h2></div>'
    + '<div class="panel-body">'
    + ['邮件通知', '浏览器推送', 'Agent 告警通知', '系统更新通知', '每周报告'].map(l =>
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 0;border-bottom:1px solid var(--line)">'
      + '<span>' + l + '</span><label class="switch"><input type="checkbox' + (l !== "每周报告" ? " checked" : "") + '><span class="track"></span></label></div>').join("")
    + '</div></section>'

    + '<section class="panel"><div class="panel-head"><h2>偏好设置</h2></div>'
    + '<div class="panel-body"><div class="form-grid">'
    + '<div class="field"><label>语言</label><select class="select"><option>简体中文</option><option>繁體中文</option><option>English</option><option>日本語</option></select></div>'
    + '<div class="field"><label>主题</label><select class="select"><option>浅色</option><option>深色</option><option>跟随系统</option></select></div>'
    + '<div class="field"><label>时区</label><select class="select"><option>中国标准时间</option><option>日本标准时间</option><option>美国东部时间</option><option>格林威治时间</option></select></div>'
    + '</div></div></section>'

    + '<div style="padding:16px 20px;text-align:right"><button class="btn btn-primary">保存所有设置</button><button class="btn btn-ghost" style="margin-left:8px">重置为默认</button></div>';

  page.querySelectorAll("button.btn-primary").forEach(b => b.addEventListener("click", () => {
    window.RcApp.toast("设置已保存", "ok");
  }));
  window.RcApp.applyPerms();
})();
