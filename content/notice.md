---
# 收件人：从列表文件读取（每行一个邮箱）
recipientsFile: recipients.txt

# 邮件基本信息
subject: 系统维护通知
from: you@example.com
fromName: 你的名字
template: business                 # 商务模板（深蓝）

# 发送方式
# 群发用 bcc（密送，收件人互不可见）；明发用 to（互相可见）
# 如需暂停发送（当草稿保留），写 send: false（默认 true）

# 署名
signatureName: 你的名字
signatureTitle: 职位 / 组织名
signatureUrl: https://example.com
signatureContact: you@example.com
---

你好，

系统将于本周六 22:00 至周日 02:00 进行例行维护，期间服务可能间歇不可用。

| 事项 | 时间 |
|------|------|
| 维护窗口 | 周六 22:00 - 周日 02:00 |
| 影响范围 | 全部服务 |
| 恢复时间 | 周日 02:00 前 |

如有疑问请联系 support@example.com。

祝好
