# Front Matter 配置解读

每封邮件对应一个 Markdown 文件。文件顶部用 `---` 包裹的 YAML 区块是配置（front matter），下方是正文。

除 `RESEND_API_KEY`（只能写在 `.env`）外，所有配置均在此处编写，无需修改代码或环境变量。

## 配置优先级

```
front matter  >  内置默认值
```

`RESEND_API_KEY` 是唯一例外，只能通过 `.env` 配置。

---

## 字段总览

### 收件人

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `to` | 字符串 / 数组 | 是 | 收件人。多个用逗号分隔 `a@x.com, b@y.com`，或 YAML 列表 |
| `cc` | 字符串 / 数组 | 否 | 抄送 |
| `bcc` | 字符串 / 数组 | 否 | 密送 |
| `replyTo` | 字符串 / 数组 | 否 | 回复地址 |
| `recipientsFile` | 字符串 | 否 | 收件人列表文件路径（每行一个邮箱），与 `to` 自动合并去重 |

### 邮件基本信息

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `subject` | 字符串 | 否 | 邮件主题（缺省时用 `title`） |
| `title` | 字符串 | 否 | 作为 `subject` 的备选，也用于 `<title>` |
| `from` | 字符串 | 是 | 发件邮箱，如 `you@example.com`（须已验证域名；也可写成 `你的名字 <you@example.com>`） |
| `fromName` | 字符串 | 否 | 发件人显示名（用于 from 头与署名缺省） |
| `date` | 字符串 | 否 | 邮件头部日期，如 `2026-08-15`（缺省用发送当天） |

### 署名

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `signatureName` | 字符串 | 否 | 署名姓名（缺省用 `fromName`） |
| `signatureTitle` | 字符串 | 否 | 署名头衔，如 `职位 / 组织名` |
| `signatureUrl` | 字符串 | 否 | 个人网站链接 |
| `signatureContact` | 字符串 | 否 | 联系方式（邮箱/电话，自动生成 mailto 链接） |

### 模板与发送方式

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `template` | 字符串 | 否 | 邮件模板名称，可选 `personal`（默认，浅灰个人风）或 `business`（商务蓝） |
| `send` | 布尔 | 否 | 是否发送。`false` 时发送模式跳过（默认 `true`）；预览模式仍渲染，便于查看草稿 |
| `key` | 字符串 | 否 | 幂等性 key（1–256 字符）。**不写时自动基于内容生成**（`auto/<哈希>`），24 小时内同内容不重复发送 |
| `templateId` | 字符串 | 否 | Resend 托管模板 ID（需已发布）。与本地 Markdown 渲染互斥，二选一 |
| `variables` | 对象 | 否 | 托管模板变量（配合 `templateId`；缺失的变量需在模板中配置 fallback 值，否则发送会验证失败） |
| `scheduledAt` | 字符串 | 否 | 定时发送（ISO 8601，如 `2026-08-16T09:00:00Z`） |
| `tags` | 数组 | 否 | 自定义标签，用于 Dashboard 筛选 |
| `attachments` | 数组 | 否 | 附件列表。`path` 为本地路径（相对项目根，自动转 Base64）或远程 URL；`filename` 可选（缺省用文件名） |
| `headers` | 对象 | 否 | 自定义邮件头，如 `X-Entity-Ref-ID`（防止 Gmail 合并会话）、`List-Unsubscribe` |

### 群发方式

遵循标准邮件头：明发用 `to`（收件人互相可见），密送用 `bcc`（收件人互不可见，专业群发做法）。

**明发（to）**：一封邮件，所有收件人位于 `to` 字段，互相可见。适合内部团队通知等场景。

**密送（bcc）**：一封邮件，收件人位于 `bcc` 字段，互不可见。适合通知、公告等需要保护收件人地址的群发场景。

---

## 完整示例

### 个人模板 · 单收件人

```markdown
---
to: user@example.com
subject: 欢迎注册
from: you@example.com
fromName: 你的名字

signatureName: 你的名字
signatureTitle: 职位 / 组织名
signatureUrl: https://example.com
signatureContact: you@example.com
---

你好，欢迎加入，以下是开始使用前需要了解的一些信息。
```

### 商务模板 · 群发

```markdown
---
to: a@x.com, b@y.com, c@z.com
subject: 活动通知
from: you@example.com
fromName: 你的名字
template: business
---

各位好，活动将于本周六举行，详情如下。
```

### 收件人列表文件 · 逐一发送（默认）

```markdown
---
recipientsFile: recipients.txt
subject: 系统维护通知
from: you@example.com
fromName: 你的名字
---
```

`recipients.txt`（每行一个邮箱，支持逗号分隔、`#` 注释）：

```
user1@example.com
user2@example.com
user3@example.com, user4@example.com
```

### 带附件与自定义头

```markdown
---
to: user@example.com
subject: 资料文件
from: you@example.com
fromName: 你的名字
attachments:
  - path: ./files/manual.pdf        # 本地文件（相对项目根），自动转 Base64
    filename: manual.pdf            # 可选，缺省用文件名
  - path: https://example.com/terms.pdf   # 远程文件
headers:
  X-Entity-Ref-ID: doc-2026-001     # 防止 Gmail 合并会话
  List-Unsubscribe: <https://example.com/unsubscribe>
---
```

> 附件限制：邮件总大小（含附件 Base64 后）不超过 40MB；官方暂不支持 batch 端点携带附件。

---

## 注意事项

- **`from` 域名须验证**：发送失败返回 422 时，检查发件域名是否已在 Resend 验证通过。
- **收件人上限 50**：Resend 单次 `to` 最多 50 人。逐一发送时每个收件人一封，可突破此限制。
- **追踪默认关闭**：打开率/点击率需在 Dashboard → Domains → Configuration 启用。
- **模板可自定义**：在 `assets/templates/` 下新增 `.html` 文件，用 `template: <文件名>` 引用。占位符约定：`{{subject}}` `{{date}}` `{{content}}` `{{signatureBlock}}`。
