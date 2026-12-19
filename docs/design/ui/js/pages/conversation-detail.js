/* 对话详情：聊天内容 + 执行链路（Trace） */
(function () {
  "use strict";
  const D = window.RcData, F = window.RcApp.fmt, icon = window.RcApp.icon, badge = window.RcApp.badge;

  window.RcApp.init({
    active: "conversations",
    crumbs: [{ label: "对话日志", href: "conversations.html" }, { label: "对话 #5001", href: "conversation-detail.html" }],
  });

  const page = document.getElementById("page");
  const c = D.CONVERSATIONS[0];

  page.innerHTML =
    '<div class="page-head"><div class="ph-text">'
    + '<div style="display:flex;align-items:center;gap:10px"><h1>对话 #' + c.id + "</h1>" + badge(D.CONV_STATUS[c.status]) + "</div>"
    + '<p class="page-desc">' + c.agent + " · 用户 " + c.user + " · 开始 " + c.startedAt + "</p></div>"
    + '<div class="ph-actions">'
    + '<button class="btn" id="cd-note">' + icon("star") + " 人工标注</button>"
    + '<button class="btn" id="cd-export">' + icon("download") + " 导出记录</button>"
    + "</div></div>"

    + '<div class="grid-2" style="grid-template-columns:3fr 2fr">'
    /* 左：对话内容 */
    + '<section class="panel"><div class="panel-head"><h2>对话内容</h2>'
    + '<div class="ph-actions"><span class="tag-dim">' + c.msgs + " 轮 · " + F.num(c.tokens) + " tokens · " + F.money(c.cost) + "</span></div></div>"
    + '<div class="panel-body"><div class="chat">'
    + D.CONVO_MESSAGES.map(function (m) {
      return '<div class="msg ' + m.role + '"><span class="avatar sm plain">' + (m.role === "user" ? "访" : "A") + "</span>"
        + '<div><div class="m-body">' + m.text + "</div>"
        + '<div class="m-meta">' + m.time + (m.refs ? " · 引用：" + m.refs : "") + (m.tools ? " · 工具：" + m.tools : "") + "</div></div></div>";
    }).join("")
    + "</div></div>"
    + '<div class="chat-input"><input class="input" placeholder="追加一条消息继续对话（原型演示）"><button class="btn btn-primary">发送</button></div></section>'
    /* 右：执行链路 */
    + '<section class="panel"><div class="panel-head"><h2>执行链路（第 1 轮）</h2></div>'
    + '<div class="panel-body"><div class="timeline">'
    + traceItem("09:12:04", "接收用户消息", "消息长度 22 字 · 渠道 Web", false)
    + traceItem("09:12:05", "知识库检索", "产品手册库 · 召回 6 条 · 耗时 210ms · topK=6 阈值 0.62", false)
    + traceItem("09:12:06", "Prompt 拼接", "系统提示词 + 6 个片段 · 输入 2,180 tokens", false)
    + traceItem("09:12:08", "模型调用", "qwen-plus · temperature 0.7 · 输出 612 tokens · 耗时 1.9s", false)
    + traceItem("09:12:09", "返回响应", "总耗时 4.2s · 引用片段 9001/9002", true)
    + "</div>"
    + '<div style="margin-top:16px;border-top:1px solid var(--line);padding-top:14px">'
    + '<div class="tag-dim" style="margin-bottom:8px">第 3 轮工具调用</div>'
    + '<div class="code-block"><span class="cm"># 工具：工单查询</span>\n'
    + '<span class="kw">input</span>: {"order_id": "SO-202611-0834"}\n'
    + '<span class="st">output</span>: {"status": "warranty", "days_left": 187}\n'
    + "latency: 260ms · success: true</div>"
    + "</div></div></section></div>"
    + '<div class="notice" style="margin-top:16px">' + icon("info") + "<span>满意度 " + F.stars(c.rating) + "（" + c.rating + "/5）· 本对话已人工标注为「准确」。</span></div>";

  function traceItem(time, title, detail, last) {
    return '<div class="tl-item' + (last ? " muted" : "") + '"><div class="tl-time">' + time + '</div>'
      + "<div style=\"font-weight:500;margin-top:2px\">" + title + "</div>"
      + '<div style="font-size:12px;color:var(--ink-3);margin-top:2px">' + detail + "</div></div>";
  }

  document.getElementById("cd-note").addEventListener("click", function () {
    window.RcApp.openModal({
      title: "人工标注 · 对话 #5001",
      body:
        '<div class="field"><label>质量评分</label><div style="font-size:22px;letter-spacing:4px;color:var(--warn)">★★★★<span style="color:var(--line-strong)">☆</span></div></div>'
        + '<div class="field"><label>标签</label><div style="display:flex;gap:6px;flex-wrap:wrap"><span class="chip">准确</span><span class="chip">引用完整</span><button class="btn btn-sm btn-ghost">' + icon("plus") + " 添加标签</button></div></div>"
        + '<div class="field"><label>备注</label><textarea class="textarea" style="min-height:70px">客服回答准确，引用来源清晰；转人工判定合理。</textarea></div>',
      actions: '<button class="btn" data-close2>取消</button><button class="btn btn-primary" id="cd-note-ok">保存标注</button>',
    });
    document.getElementById("cd-note-ok").addEventListener("click", function () {
      window.RcApp.toast("标注已保存", "ok");
    });
  });
  document.getElementById("cd-export").addEventListener("click", function () {
    window.RcApp.toast("导出成功：conversations/5001.jsonl", "ok");
  });
  window.RcApp.applyPerms();
})();
