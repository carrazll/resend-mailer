# resend-mailer

用 Markdown（含 YAML front matter）编写邮件，通过 [Resend](https://resend.com) 发送的命令行工具。

## 功能特性

- **Markdown 编写邮件**：正文用 Markdown 写，配置写在文件顶部的 front matter 中
- **默认逐一发送**：同一内容发送给多个收件人时，每人收到独立邮件，`to` 字段仅包含本人，收件人之间互不可见
- **批量发送**：扫描 `content/` 目录下所有 `.md`，逐封独立处理，单封失败不影响其他
- **多收件人**：`to` 直接列出，或通过收件人列表文件（`recipientsFile`）批量导入
- **多模板**：内置 `personal`（浅灰个人风）与 `business`（深蓝商务风），支持自定义扩展
- **发送开关**：`send: false` 跳过发送，预览模式仍可渲染查看
- **定时发送**：支持 `scheduledAt` 与自定义标签 `tags`

## 环境要求

- Node.js ≥ 18
- [Resend](https://resend.com) 账号
- 已验证的发件域名及 API Key

## 安装

```bash
pnpm install
# 或 npm install
```

## 配置

项目已内置 `.env` 文件，仅需填入 API Key：

```bash
# .env
RESEND_API_KEY=re_你的key
```

API Key 在 [resend.com/api-keys](https://resend.com/api-keys) 创建。其余配置（收件人、主题、署名、模板等）均写在 Markdown 文件中，无需修改环境变量。

## 快速开始

```bash
pnpm preview      # 预览：渲染 HTML 但不发送，生成 preview-*.html
pnpm send         # 发送 content/ 下所有 .md
```

## 写一封邮件

每封邮件对应 `content/` 目录下的一个 Markdown 文件。文件顶部 `---` 之间为配置（front matter），下方为正文：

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

你好，

非常感谢你提交的友链申请，很乐意与你交换友链。

祝好
```

正文支持完整的 Markdown 语法：标题、加粗、代码、链接、列表、表格、引用、代码块等。

## 发送策略

### 逐一发送（默认）

```markdown
to: a@x.com, b@y.com, c@z.com
```

每个收件人分别收到一封独立邮件，`to` 字段仅包含本人。适用于友链通知、合作邀约等需要私密发送的场景。

### 群发

```markdown
to: a@x.com, b@y.com, c@z.com
group: true
```

一封邮件，所有收件人位于 `to` 字段，互相可见。适用于内部通知等场景。命令行加 `--group` 可强制群发。

## 批量发送

```bash
pnpm send                          # 发送 content/ 下所有 .md
node bin/send-email.js a.md b.md   # 仅发送指定文件
```

每个 `.md` 独立解析、独立发送，单个失败不影响其他，最终输出汇总。

## 多收件人

**方式一：直接列出**

```markdown
to: a@x.com, b@y.com, c@z.com
```

**方式二：收件人列表文件**

```markdown
recipientsFile: recipients.txt
```

`recipients.txt`（每行一个邮箱，支持逗号分隔，`#` 开头为注释）：

```
friend1@example.com
friend2@example.com
friend3@example.com, friend4@example.com
```

`recipientsFile` 与 `to` 自动合并去重。注意：Resend 单次发送 `to` 上限 50 人。

## 多模板

```bash
pnpm templates     # 查看可用模板
```

front matter 中用 `template: <名称>` 切换：

| 模板 | 风格 |
|------|------|
| `personal`（默认） | 个人使用：浅灰主色，简洁大方 |
| `business` | 公事公办：商务蓝主题，正式规范 |

自定义模板：在 `assets/templates/` 下新增 `.html` 文件，使用占位符 `{{subject}}` `{{date}}` `{{content}}` `{{signatureBlock}}`。

## 命令行

```bash
pnpm send                        # 批量发送（默认逐一）
pnpm preview                     # 只渲染不发送
pnpm group                       # 群发
pnpm templates                   # 列出模板
pnpm usage                       # 查看用法（pnpm help 为内置命令，故用 usage）

# 传参示例
pnpm send -- content/a.md                    # 发送指定文件
pnpm preview -- content/a.md                 # 预览指定文件
node bin/send-email.js --to test@example.com # 覆盖收件人（测试用）
```

## front matter 字段

完整字段说明见 [docs/front-matter.md](docs/front-matter.md)，速览如下：

| 字段 | 说明 |
|------|------|
| `to` | 收件人（多个逗号分隔） |
| `cc` / `bcc` / `replyTo` | 抄送 / 密送 / 回复地址 |
| `recipientsFile` | 收件人列表文件 |
| `subject` / `title` | 主题（缺省用 title） |
| `from` | 发件邮箱（须已验证域名） |
| `fromName` | 发件人显示名 |
| `date` | 邮件日期（缺省当天） |
| `signatureName` / `signatureTitle` / `signatureUrl` / `signatureContact` | 署名信息 |
| `template` | 模板名（personal / business） |
| `group` | `true` 时群发（默认逐一） |
| `send` | `false` 时跳过发送（默认 `true`） |
| `scheduledAt` | 定时发送（ISO 8601） |
| `tags` | 标签（Dashboard 筛选） |

配置优先级：`front matter > 内置默认值`。唯一例外：`RESEND_API_KEY` 只能写 `.env`。

## 项目结构

```
resend-mailer/
├── bin/send-email.js            # 入口脚本
├── lib/                         # 核心模块
│   ├── config.js                #   路径 / 环境变量 / 参数解析
│   ├── markdown.js              #   Markdown 解析渲染
│   ├── template.js              #   模板管理
│   ├── recipients.js            #   收件人处理
│   └── mailer.js                #   邮件发送
├── assets/templates/            # 邮件模板
│   ├── personal.html            #   个人（浅灰）
│   └── business.html            #   商务（商务蓝）
├── content/                     # 邮件内容（每个 .md 一封）
├── docs/
│   ├── front-matter.md          # 配置解读
│   └── architecture.md          # 工作原理
├── recipients.txt               # 收件人列表示例
├── .env                         # 环境变量（仅 API Key）
├── .gitignore
├── LICENSE
├── CHANGELOG.md
└── package.json
```

## 文档

- [front-matter.md](docs/front-matter.md)：front matter 字段完整说明
- [architecture.md](docs/architecture.md)：程序工作原理

## 贡献

欢迎提交 Issue 与 Pull Request。请遵循以下原则：

- 保持模块化结构，新增功能写入 `lib/` 对应模块
- 模板占位符约定不变（`{{subject}}` `{{date}}` `{{content}}` `{{signatureBlock}}`）
- 提交前运行 `node --check` 检查语法

## 许可证

[MIT](LICENSE)
