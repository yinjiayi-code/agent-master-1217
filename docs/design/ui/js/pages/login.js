/* 登录页（独立布局，不使用 DashboardLayout） */
(function () {
  "use strict";
  const CHAR_SET = "ABCDEFGHJKMNPRSTUVWXYZ2345789";

  /* 本地生成验证码图（内联 SVG data-URI，零外部依赖） */
  function captchaSvg(code) {
    let noise = "";
    for (let i = 0; i < 6; i++) {
      const x1 = 4 + (i * 23) % 122, y1 = 6 + (i * 13) % 28;
      const x2 = 10 + (i * 31) % 118, y2 = 8 + (i * 17) % 30;
      noise += '<line x1="' + x1 + '" y1="' + y1 + '" x2="' + x2 + '" y2="' + y2
        + '" stroke="#9fb6d4" stroke-width="1" opacity=".5"/>';
    }
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="130" height="42" viewBox="0 0 130 42">'
      + '<rect width="130" height="42" rx="4" fill="#f3f8fd"/>'
      + noise
      + '<text x="65" y="29" text-anchor="middle" font-family="monospace" font-size="24" font-weight="700" letter-spacing="7" fill="#1d4e9e">' + code + "</text></svg>";
    return "data:image/svg+xml;charset=utf8," + encodeURIComponent(svg);
  }
  function randomCode() {
    let s = "";
    for (let i = 0; i < 4; i++) s += CHAR_SET.charAt(Math.floor(Math.random() * CHAR_SET.length));
    return s;
  }

  const WRAPPER = document.createElement("div");
  WRAPPER.className = "login-body";
  document.body.appendChild(WRAPPER);

  const code0 = randomCode();

  WRAPPER.innerHTML =
    '<main style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--canvas);padding:24px;">'
    + '<div style="width:100%;max-width:420px">'
    + '<div style="margin-bottom:22px;text-align:center">'
    + '<span class="avatar" style="width:48px;height:48px;font-size:22px;background:#fff;color:#1d4e9e;border:1px solid var(--line);box-shadow:none;margin:0 auto">融</span>'
    + '<div style="margin-top:12px;font-family:Space Grotesk,sans-serif;font-size:22px;font-weight:600;color:var(--ink)">融创Agent平台</div>'
    + '<div style="font-size:13px;color:var(--ink-2);margin-top:4px">企业级 AI Agent 管理平台 · 登录</div>'
    + '</div>'

    + '<form id="login-form" style="background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:26px 24px;box-shadow:0 6px 20px rgba(13,32,51,.10)">'
    + '<div class="field"><label>账号 / 邮箱</label><input class="input" name="username" value="operator" required autocomplete="username"></div>'
    + '<div class="field"><label>密码</label><input class="input" type="password" name="password" value="123456" required autocomplete="current-password"></div>'
    + '<div style="display:flex;gap:8px;align-items:center;margin-bottom:16px">'
    + '<div style="flex:1"><label style="display:block;font-size:12px;margin-bottom:6px">验证码</label><input class="input" name="captcha" style="padding:9px 10px" maxlength="4"></div>'
    + '<img id="captcha-img" alt="验证码" style="width:130px;height:42px;border:1px solid var(--line-strong);border-radius:6px;background:#fff;cursor:pointer;flex:none;margin-top:18px">'
    + '</div>'
    + '<div style="font-size:11px;color:var(--ink-3);margin-top:-10px;margin-bottom:10px;text-align:right">看不清？点击图片刷新</div>'
    + '<div class="field" style="margin-top:14px"><button class="btn btn-primary btn-block" type="submit">登录</button></div>'
    + '<div style="text-align:center;margin-top:12px;color:var(--ink-2);font-size:13px">'
    + '提示：演示账号 admin / operator / viewer，密码均为 123456'
    + '</div>'
    + '</form></div></main>';

  const img = document.getElementById("captcha-img");
  img.src = captchaSvg(code0);
  img.addEventListener("click", function () { img.src = captchaSvg(randomCode()); });

  document.getElementById("login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    const btn = this.querySelector("button[type=submit]");
    btn.textContent = "登录中……"; btn.disabled = true;
    setTimeout(() => {
      btn.disabled = false; btn.textContent = "登录";
      location.href = "dashboard.html";
    }, 700);
  });
})();
