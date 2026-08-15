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
| `from` | 字符串 | 是 | 发件邮箱，如 `you@example.com`（须已验证域名；也可写成 `张三 <you@example.com>`） |
| `fromName` | 字符串 | 否 | 发件人显示名（用于 from 头与署名缺省） |
| `date` | 字符串 | 否 | 邮件头部日期，如 `2026-08-15`（缺省用发送当天） |

### 署名

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `signatureName` | 字符串 | 否 | 署名姓名（缺省用 `fromName`） |
| `signatureTitle` | 字符串 | 否 | 署名头衔，如 `独立开发者` |
| `signatureUrl` | 字符串 | 否 | 个人网站链接 |
| `signatureContact` | 字符串 | 否 | 联系方式（邮箱/电话，自动生成 mailto 链接） |

### 模板与发送方式

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `template` | 字符串 | 否 | 邮件模板名称，可选 `personal`（默认，浅灰个人风）或 `business`（商务蓝） |
| `group` | 布尔 | 否 | `true` 时群发（一封邮件所有收件人互见）。默认 `false`，即逐一发送：每个收件人单独一封、互不可见 |
| `send` | 布尔 | 否 | 是否发送。`false` 时发送模式跳过（默认 `true`）；预览模式仍渲染，便于查看草稿 |
| `scheduledAt` | 字符串 | 否 | 定时发送（ISO 8601，如 `2026-08-16T09:00:00Z`） |
| `tags` | 数组 | 否 | 自定义标签，用于 Dashboard 筛选 |

### 发送策略

**默认（逐一发送）**：收件人列表中的每个人都单独收到一封，`to` 字段只包含他自己，互相看不到彼此。适合友链通知、合作邀约等需要私密发送的场景。

**`group: true`（群发）**：一封邮件，所有收件人位于 `to` 字段，互相可见。适合内部团队通知等场景。

---

## 完整示例

### 个人模板 · 单收件人（友链回复）

```markdown
---
to: friend@example.com
subject: 关于友链申请的回信
from: you@example.com
fromName: 张三

signatureName: 张三
signatureTitle: 独立开发者
signatureUrl: https://example.com
signatureContact: you@example.com
---

你好，很高兴与你交换友链……
```

### 商务模板 · 群发

```markdown
---
to: a@x.com, b@y.com, c@z.com
subject: 关于合作事项的沟通
from: you@example.com
fromName: 张三
template: business
group: true              # 群发，收件人互见
---

各位好，想和大家聊聊合作……
```

### 收件人列表文件 · 逐一发送（默认）

```markdown
---
recipientsFile: recipients.txt
subject: 友链申请已通过
from: you@example.com
fromName: 张三
# 不写 group，默认逐一发送：每个收件人单独一封
---
```

`recipients.txt`（每行一个邮箱，支持逗号分隔、`#` 注释）：

```
friend1@example.com
friend2@example.com
friend3@example.com, friend4@example.com
```

---

## 注意事项

- **`from` 域名须验证**：发送失败返回 422 时，检查发件域名是否已在 Resend 验证通过。
- **收件人上限 50**：Resend 单次 `to` 最多 50 人。逐一发送时每个收件人一封，可突破此限制；群发（`group: true`）时请控制在 50 以内。
- **追踪默认关闭**：打开率/点击率需在 Dashboard → Domains → Configuration 启用。
- **模板可自定义**：在 `assets/templates/` 下新增 `.html` 文件，用 `template: <文件名>` 引用。占位符约定：`{{subject}}` `{{date}}` `{{content}}` `{{signatureBlock}}`。
