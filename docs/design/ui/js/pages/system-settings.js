/* 系统配置（未接权限，按钮全可见；与个人 /settings 区分） */
(function () {
  "use strict";
  const icon = window.RcApp.icon;

  window.RcApp.init({ active: "system-settings", crumbs: [{ label: "系统管理", href: "system-settings.html" }, { label: "系统配置" }] });

  const page = document.getElementById("page");
  page.innerHTML =
    '<div class="page-head"><div class="ph-text"><h1>系统配置</h1>'
    + '<p class="page-desc">平台级全局参数设置（与个人“账户设置”不同，此处为系统级）。</p></div>'
    + '<div class="ph-actions"><button class="btn btn-primary">保存</button></div></div>'

    + '<section class="panel"><div class="panel-head"><h2>基本设置</h2></div><div class="panel-body">'
    + '<div class="form-grid">'
    + field("系统名称", '<input class="input" value="融创Agent平台">')
    + field("系统描述", '<input class="input" value="企业级 AI Agent 管理平台">')
    + field("系统 Logo", '<div class="upload-zone" style="height:80px;display:flex;align-items:center;justify-content:center">' + icon("image") + '<span style="font-size:13px;color:var(--ink-3);margin-left:8px">上传 Logo</span></div>')
    + field("默认语言", '<select class="select"><option>简体中文</option><option>繁體中文</option><option>English</option><option>日本語</option></select>')
    + "</div></div></section>"

    + '<section class="panel"><div class="panel-head"><h2>API 配置</h2></div><div class="panel-body">'
    + '<div class="form-grid">'
    + field("默认模型", '<select class="select"><option>qwen-plus</option><option>gpt-4o</option><option>deepseek-chat</option></select>')
    + field("默认 Temperature", '<input class="input" type="number" value="0.7" min="0" max="2" step="0.1">')
    + field("默认 Max Tokens", '<input class="input" type="number" value="4096">')
    + field("请求超时（秒）", '<input class="input" type="number" value="30">')
    + field("最大重试次数", '<input class="input" type="number" value="3">')
    + "</div></div></section>"

    + '<section class="panel"><div class="panel-head"><h2>存储配置</h2></div><div class="panel-body">'
    + '<div class="form-grid">'
    + field("向量数据库类型", '<select class="select"><option>Pinecone</option><option>Milvus</option><option>Weaviate</option><option>本地 SQLite 向量</option></select>')
    + field("向量数据库地址", '<input class="input" placeholder="http://localhost:19530">')
    + field("文件存储类型", '<select class="select"><option>本地</option><option>MinIO</option><option>S3 兼容</option></select>')
    + field("最大上传大小（MB）", '<input class="input" type="number" value="50">')
    + "</div></div></section>"

    + '<section class="panel"><div class="panel-head"><h2>安全配置</h2></div><div class="panel-body">'
    + '<div class="form-grid">'
    + field("双因素认证", '<label class="switch"><input type="checkbox"><span class="track"></span></label>')
    + field("会话超时", '<select class="select"><option>15 分钟</option><option>30 分钟</option><option>1 小时</option><option>2 小时</option><option>永不</option></select>')
    + field("密码最小长度", '<input class="input" type="number" value="8">')
    + field("登录失败锁定次数", '<input class="input" type="number" value="5">')
    + field("IP 白名单", '<textarea class="textarea" style="min-height:70px">127.0.0.1/32\n10.0.0.0/8</textarea>')
    + "</div></div></section>"

    + '<section class="panel"><div class="panel-head"><h2>通知配置</h2></div><div class="panel-body">'
    + '<div class="form-grid">'
    + field("SMTP 服务器", '<input class="input" placeholder="smtp.example.com">')
    + field("SMTP 端口", '<input class="input" type="number" value="587">')
    + field("发件人邮箱", '<input class="input" placeholder="notify@rongchuang.ai">')
    + field("Webhook URL", '<input class="input" placeholder="https://hooks.example.com/rongchuang">')
    + "</div></div></section>";

  function field(label, input) {
    return '<div class="field"><label>' + label + '</label>' + input + "</div>";
  }

  page.querySelector("button.btn-primary").addEventListener("click", () => {
    window.RcApp.toast("系统配置已保存", "ok");
  });
  window.RcApp.applyPerms();
})();
