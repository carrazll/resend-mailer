# Front Matter 配置

每封邮件对应一个 Markdown 文件。文件顶部以 `---` 包裹的 YAML 区块为配置（front matter），下方为正文。除 `RESEND_API_KEY`（仅 `.env`）外，所有配置均在此处编写。

配置优先级：`front matter > 内置默认值`。

## 字段总览

### 收件人

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `to` | 字符串/数组 | 是 | 收件人，多个逗号分隔或 YAML 列表 |
| `cc` | 字符串/数组 | 否 | 抄送 |
| `bcc` | 字符串/数组 | 否 | 密送 |
| `replyTo` | 字符串/数组 | 否 | 回复地址 |
| `recipientsFile` | 字符串 | 否 | 收件人列表文件路径，与 `to` 合并去重 |

### 基本信息

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `subject` | 字符串 | 否 | 主题（缺省用 `title`） |
| `title` | 字符串 | 否 | `subject` 备选 |
| `from` | 字符串 | 是 | 发件邮箱（须已验证域名，可写成 `名字 <邮箱>`） |
| `fromName` | 字符串 | 否 | 发件人显示名 |
| `date` | 字符串 | 否 | 邮件日期（缺省当天） |

### 署名

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `signatureName` | 字符串 | 否 | 姓名（缺省用 `fromName`） |
| `signatureTitle` | 字符串 | 否 | 头衔 |
| `signatureUrl` | 字符串 | 否 | 网站链接 |
| `signatureContact` | 字符串 | 否 | 联系方式（自动生成 mailto） |

### 模板与发送

| 字段 | 类型 | 必填 | 说明 |
|------|------|:---:|------|
| `template` | 字符串 | 否 | 模板名：`personal`（默认）/ `business` |
| `send` | 布尔 | 否 | `false` 跳过发送（默认 `true`） |
| `key` | 字符串 | 否 | 幂等 key（1–256 字符），缺省自动生成 |
| `templateId` | 字符串 | 否 | 托管模板 ID，与本地渲染互斥 |
| `variables` | 对象 | 否 | 托管模板变量 |
| `scheduledAt` | 字符串 | 否 | 定时发送（ISO 8601） |
| `tags` | 数组 | 否 | 标签 |
| `attachments` | 数组 | 否 | 附件列表 |
| `headers` | 对象 | 否 | 自定义邮件头 |

## 群发

- `to`：明发，收件人互相可见
- `bcc`：密送，收件人互不可见（群发推荐）

## 示例

### 单收件人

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

你好，欢迎加入。
```

### 密送群发

```markdown
---
bcc: a@x.com, b@y.com, c@z.com
subject: 活动通知
from: you@example.com
template: business
---
```

### 收件人列表文件

```markdown
---
recipientsFile: recipients.txt
subject: 系统维护通知
from: you@example.com
---
```

`recipients.txt`：

```
user1@example.com
user2@example.com
user3@example.com, user4@example.com
```

### 附件与自定义头

```markdown
---
to: user@example.com
subject: 资料文件
from: you@example.com
attachments:
  - path: ./files/manual.pdf
    filename: manual.pdf
  - path: https://example.com/terms.pdf
headers:
  X-Entity-Ref-ID: doc-2026-001
---
```

## 注意事项

- `from` 域名须在 Resend 验证通过，否则返回 422
- 单次 `to` 最多 50 人
- 附件总大小（含 Base64）不超过 40MB；批量发送不支持附件
- 自定义模板：`assets/templates/` 下新增 `.html`，占位符 `{{subject}}` `{{date}}` `{{content}}` `{{signatureBlock}}`
