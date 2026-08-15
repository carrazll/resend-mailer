---
# ── 收件人：从列表文件读取 ──
recipientsFile: recipients.txt

# ── 邮件基本信息 ──
subject: 友链申请已通过
from: you@example.com
fromName: 张三
template: personal

# ── 发送方式：默认逐一发送（每个收件人单独一封，互不可见）──
# 如需群发（收件人互见），改为 group: true
# 如需暂停发送（当草稿保留），写 send: false（默认 true）

# ── 署名 ──
signatureName: 张三
signatureTitle: 独立开发者 · example.com 站长
signatureUrl: https://example.com
signatureContact: you@example.com
---

你好，

你的友链申请已通过，链接已添加至本站友链页面。

欢迎常来交流。
