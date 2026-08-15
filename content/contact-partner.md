---
# ── 收件人 ──
# 一份邮件发给多人：to 直接写多个，或改用 recipientsFile 列表文件
to: partner1@example.com, partner2@example.com

# ── 邮件基本信息 ──
subject: 关于合作事项的沟通
from: you@example.com
fromName: 张三
template: business                # 商务模板

# ── 署名 ──
signatureName: 张三
signatureTitle: 独立开发者
signatureUrl: https://example.com
signatureContact: you@example.com

# ── 可选 ──
# send: false                     # 设为 false 则跳过发送（默认 true，不写即发送）
# tags: [cooperation]
---

各位好，

我是 example.com 的站长，想和大家聊聊一个合作想法，核心有几点：

1. 内容互推
2. 联合举办活动
3. 技术资源共享

| 事项 | 说明 | 时间 |
|------|------|------|
| 初次沟通 | 线上会议 | 本周内 |
| 方案确定 | 邮件往来 | 下周 |

如果感兴趣，欢迎回复本邮件，我们可以约个时间细聊。
