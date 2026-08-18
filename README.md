# resend-mailer

基于 Markdown 与 YAML front matter 编写邮件，通过 [Resend](https://resend.com) 发送。提供命令行与 Web 界面两种使用方式，共用一套核心逻辑。

## 特性

- Markdown 正文 + front matter 配置，支持附件、定时发送、标签、自定义邮件头
- 标准收件人字段：`to`（明发）、`cc`（抄送）、`bcc`（密送）
- 批量发送：单次 API 调用发送多封独立邮件（≤100 封）
- 幂等发送：基于内容哈希自动生成幂等 key，24 小时内同内容不重复发送
- 双模板（`personal` / `business`），支持自定义扩展
- 托管模板（Resend 服务器模板）与打开/点击追踪
- 双模式运行：本地模式（免登录）与网络模式（访问令牌 + 服务端会话）
- 邮件状态查询、取消定时、发送统计（beta）

## 环境要求

- Node.js ≥ 20
- Resend 账号与已验证的发件域名
- pnpm 或 npm

## 安装

```bash
pnpm install
```

## 配置

```bash
cp .env.example .env
```

编辑 `.env` 填入 Resend API Key（在 [resend.com/api-keys](https://resend.com/api-keys) 创建）：

```bash
RESEND_API_KEY=re_xxx
```

其余配置（收件人、主题、署名、模板等）写在邮件 Markdown 文件的 front matter 中。修改 `.env` 后需重启服务；启动日志会输出 API Key 状态（已配置 / 未设置 / 格式无效）。

## 快速开始

```bash
pnpm preview        # 渲染 HTML 不发送，生成 preview-*.html
pnpm send           # 发送 content/ 下所有 .md
pnpm serve          # 启动 Web 界面（本地模式）
pnpm serve:network  # 启动 Web 界面（网络模式）
pnpm test           # 运行测试
```

## 运行模式

| 模式 | 命令 | 监听地址 | 认证 |
|------|------|----------|------|
| 本地模式 | `pnpm serve` | `127.0.0.1` | 无 |
| 网络模式 | `pnpm serve:network` | `0.0.0.0` | 访问令牌 + 会话 |

监听地址随模式自动切换，可用 `HOST` 环境变量覆盖。

网络模式配置（`.env`）：

```bash
LOCAL_MODE=false
ACCESS_TOKEN=至少8位字母数字
```

未设置 `ACCESS_TOKEN` 时自动生成并显示在终端。登录后服务端生成会话 ID 存入 HttpOnly Cookie（令牌不写入 Cookie），会话 24 小时滑动过期、登出即销毁、服务重启失效。

## 编写邮件

`content/` 目录下每个 `.md` 文件对应一封邮件。文件顶部 `---` 之间为 front matter，下方为正文：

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

你好，

欢迎加入。

祝好
```

正文支持完整 Markdown 语法。

## 收件人

| 字段 | 含义 | 收件人互见 |
|------|------|:---:|
| `to` | 明发 | 是 |
| `cc` | 抄送 | 是 |
| `bcc` | 密送 | 否 |

多收件人逗号分隔；群发使用 `bcc` 保护隐私。也可使用收件人列表文件：

```markdown
recipientsFile: recipients.txt
```

列表文件每行一个邮箱，支持逗号分隔与 `#` 注释，与 `to` 合并去重。Resend 单次 `to` 上限 50 人。

## 批量发送

```bash
pnpm send                          # 逐封发送 content/ 下所有 .md
node bin/send-email.js --batch     # 批量发送（一次 API 调用，≤100 封，不支持附件）
```

## 模板

```bash
pnpm templates   # 查看可用模板
```

front matter 的 `template` 字段选择模板。自定义模板：在 `assets/templates/` 新增 `.html`，占位符 `{{subject}}`、`{{date}}`、`{{content}}`、`{{signatureBlock}}`。

## 追踪

追踪为域名级配置，配置一次后该域名所有邮件生效：

```bash
node scripts/enable-tracking.js --list                              # 查看域名与追踪状态
node scripts/enable-tracking.js <域名ID> --click --open             # 开启
node scripts/enable-tracking.js <域名ID> --click=false --open=false # 关闭
```

参考 [Resend 域名配置文档](https://resend.com/docs/api-reference/domains/update-domain)。

## 托管模板

```markdown
---
templateId: order-confirmation
variables:
  PRODUCT: 商品A
---
```

模板需在 Resend 发布后使用；设置 `templateId` 后与本地 Markdown 渲染互斥。

## 附件与自定义邮件头

```markdown
---
attachments:
  - path: ./files/manual.pdf        # 本地文件，自动转 Base64
    filename: manual.pdf
  - path: https://example.com/terms.pdf   # 远程文件
headers:
  X-Entity-Ref-ID: doc-2026-001
  List-Unsubscribe: <https://example.com/unsubscribe>
---
```

附件总大小（含 Base64）不超过 40MB；批量发送不支持附件。

## 命令行

```bash
# 发送与预览
pnpm preview                        # 预览（可接文件路径）
pnpm send -- content/reply.md       # 发送指定文件
node bin/send-email.js --to test@example.com  # 覆盖收件人

# 查询与管理
node bin/send-email.js --status <emailId>          # 查询状态
node bin/send-email.js --cancel <emailId>          # 取消定时
node bin/send-email.js --metrics [--start] [--end] # 统计（beta）

# 其他
pnpm templates   # 列出模板
pnpm usage       # 查看用法
```

## 配置项（front matter）

完整说明见 [docs/front-matter.md](docs/front-matter.md)。

| 字段 | 说明 |
|------|------|
| `to` / `cc` / `bcc` / `replyTo` | 收件人 / 抄送 / 密送 / 回复地址 |
| `recipientsFile` | 收件人列表文件 |
| `subject` / `title` | 主题 |
| `from` / `fromName` | 发件邮箱（须已验证域名）/ 显示名 |
| `signatureName` / `signatureTitle` / `signatureUrl` / `signatureContact` | 署名 |
| `template` | 模板名 |
| `send` | `false` 时跳过发送 |
| `key` | 幂等 key |
| `templateId` / `variables` | 托管模板 / 变量 |
| `scheduledAt` | 定时发送（ISO 8601） |
| `tags` / `attachments` / `headers` | 标签 / 附件 / 自定义头 |

## 项目结构

```
resend-mailer/
├── bin/send-email.js            # 命令行入口
├── server.js                    # Web 服务
├── public/                      # 前端（Vue 3）
├── scripts/enable-tracking.js   # 追踪配置
├── lib/
│   ├── config.js                # 路径、环境变量、参数解析
│   ├── markdown.js              # Markdown 解析与渲染
│   ├── template.js              # 模板管理与填充
│   ├── recipients.js            # 收件人处理
│   ├── builder.js               # 邮件构建
│   ├── mailer.js                # 发送
│   ├── storage.js               # 文件读写
│   ├── validation.js            # 输入校验
│   └── auth.js                  # 会话与鉴权
├── assets/templates/            # 邮件模板
├── content/                     # 邮件内容
├── test/                        # 测试
└── docs/                        # 文档
```

## 安全

网络模式使用访问令牌 + 服务端会话：令牌仅用于登录校验，Cookie 存随机会话 ID；会话 24 小时滑动过期；登录限流防暴力破解；恒定时间比较防时序攻击。详见 [docs/security.md](docs/security.md)。

## 文档

- [docs/front-matter.md](docs/front-matter.md)：front matter 字段说明
- [docs/architecture.md](docs/architecture.md)：架构与工作原理
- [docs/security.md](docs/security.md)：安全设计

## 许可证

[MIT](LICENSE)
