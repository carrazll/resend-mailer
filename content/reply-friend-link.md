---
# ── 收件人 ──
to: friend@example.com
# recipientsFile: recipients.txt   # 也可改用收件人列表文件（与 to 合并去重）

# ── 邮件基本信息 ──
subject: 关于友链申请的回信
from: you@example.com
fromName: 张三
template: personal                # 个人模板（浅灰，默认可省略）

# ── 署名 ──
signatureName: 张三
signatureTitle: 独立开发者 · example.com 站长
signatureUrl: https://example.com
signatureContact: you@example.com

# ── 可选 ──
# replyTo: you@example.com
# group: true                     # 群发（默认逐一发送，无需设置）
# send: false                     # 设为 false 则跳过发送（默认 true，不写即发送）
# scheduledAt: 2026-08-16T09:00:00Z
# tags: [friend-link]
---

你好，

非常感谢你提交的友链申请。我已经认真看过了你的博客，内容很扎实，**很乐意与你交换友链**。

## 我的站点信息

- **站名**：example.com
- **描述**：记录技术与生活的个人博客
- **链接**：https://example.com

你的链接我已经添加到本站的友链页了，也麻烦你在你的博客上加上我的链接。

> 期待后续多多交流，一起写更多好文章！

祝好
