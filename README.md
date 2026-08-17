# resend-mailer

用 Markdown（含 YAML front matter）编写邮件，通过 [Resend](https://resend.com) 发送。提供**命令行**与** Web 可视化界面**两种使用方式。

## 功能特性

- **双模式运行**：
  - **本地模式**（默认）：无需登录，适合个人开发测试
  - **网络模式**：需要访问令牌，适合局域网公开访问
- **Web 可视化界面**：基于 Vue 的响应式页面，支持桌面端与移动端，可视化编辑、预览、发送与查询
- **Markdown 编写邮件**：正文用 Markdown 写，配置写在文件顶部的 front matter 中
- **标准收件人字段**：`to`（明发）/ `cc`（抄送）/ `bcc`（密送），遵循标准邮件头，群发用 `bcc` 即可保护隐私
- **批量发送**：扫描 `content/` 目录下所有 `.md`，逐封独立处理，单封失败不影响其他
- **多收件人**：`to` 直接列出，或通过收件人列表文件（`recipientsFile`）批量导入
- **多模板**：内置 `personal`（浅灰个人风）与 `business`（深蓝商务风），支持自定义扩展
- **发送开关**：`send: false` 跳过发送，预览模式仍可渲染查看
- **防重复发送**：幂等性自动生效——front matter 写 `key` 自定义，或自动基于内容生成（24 小时内同内容不重复发送）
- **批量 API**：`--batch` 一次 API 调用发送多封（≤100 封）
- **邮件查询**：`--status <emailId>` 查看邮件送达状态
- **取消定时**：`--cancel <emailId>` 取消已排期邮件
- **发送统计**：`--metrics` 查看发送/送达/打开/点击统计（beta，需账号权限）
- **追踪支持**：脚本开启域名的打开/点击追踪（支持自定义追踪子域名）
- **托管模板**：支持使用 Resend 服务器托管的模板（`templateId` + `variables`）
- **附件**：支持本地文件（自动转 Base64）与远程 URL 附件
- **自定义邮件头**：支持 `List-Unsubscribe`、`X-Entity-Ref-ID` 等
- **定时发送**：支持 `scheduledAt` 与自定义标签 `tags`

## 环境要求

- Node.js ≥ 20
- [Resend](https://resend.com) 账号
- 已验证的发件域名及 API Key

## 安装

```bash
pnpm install
# 或 npm install
```

## 配置

复制环境变量模板并填入 API Key（`.env` 已被 gitignore，不会提交到仓库）：

```bash
cp .env.example .env
# 编辑 .env
RESEND_API_KEY=re_你的key
```

API Key 在 [resend.com/api-keys](https://resend.com/api-keys) 创建。其余配置（收件人、主题、署名、模板等）均写在 Markdown 文件中，无需修改环境变量。

> **注意**：修改 `.env` 后必须重启服务（Ctrl+C 后重新 `pnpm serve`）。服务启动时会打印 `RESEND_API_KEY: 已配置 / 未设置 / 格式无效`，可据此确认 `.env` 是否生效。Key 以 `re_` 开头、可能包含连字符（如 `re_JA7ZA-xxxx-…`），均为合法格式。

## 运行模式

### 1. 本地模式（默认，推荐用于开发测试）
无需登录，直接使用：
```bash
pnpm serve              # 本地模式（默认）
pnpm serve:local        # 显式指定本地模式
```

### 2. 网络模式（适合局域网公开访问）
需要访问令牌，适合团队共享：
```bash
pnpm serve:network      # 网络模式，自动生成访问令牌
```

或手动配置：
```bash
# .env
LOCAL_MODE=false       # 启用网络模式
ACCESS_TOKEN=你的令牌   # 设置访问令牌（至少8位，仅字母数字）
```

**访问模式说明**：

| 模式 | 配置 | 监听地址 | 安全性 | 适用场景 |
|------|------|---------|--------|----------|
| 本地模式 | `LOCAL_MODE=true`（默认） | `127.0.0.1`（仅本机） | 无需认证 | 个人开发、测试 |
| 网络模式 | `LOCAL_MODE=false` + `ACCESS_TOKEN` | `0.0.0.0`（全部接口） | 需要令牌登录 | 局域网团队共享 |

监听地址随模式自动切换：本地模式仅本机可访问，网络模式默认监听全部接口（局域网设备可访问）。两种模式下都可用 `HOST` 环境变量显式覆盖，例如网络模式只想本机访问时设 `HOST=127.0.0.1`。

**网络模式令牌规则**：
- 令牌必须至少8位，仅包含字母和数字
- 未设置 `ACCESS_TOKEN` 时自动生成并显示在终端
- 建议设置固定令牌避免重启后变化

## 快速开始

```bash
pnpm preview      # 预览：渲染 HTML 但不发送，生成 preview-*.html
pnpm send         # 发送 content/ 下所有 .md
pnpm serve        # 启动 Web 可视化界面（本地模式）
pnpm serve:local  # 显式启动本地模式
pnpm serve:network # 启动网络模式（需要访问令牌）
```

## Web 可视化界面

```bash
pnpm serve
# 浏览器打开 http://localhost:3000
```

> 必须通过 `pnpm serve` 启动后访问（`http://localhost:3000`）。直接双击打开 `public/index.html` 会因无法访问 API 而提示"无法连接服务器"。页面首次加载有过渡动画，加载失败时会明确提示原因。

**安全建议**：
- 本地模式适合个人使用，无需登录
- 网络模式必须设置访问令牌，确保局域网访问安全
- **不建议暴露公网**（需认证、HTTPS、限流，安全成本高，本项目不做）

**API 能力校验**：打开页面后，工具面板会探测并显示当前 API Key 的三项能力——发件（是否有已验证域名）、域名读取、模板读取。权限不足时直接提示，无需自行排查。

界面功能：

- **邮件列表**：列出 `content/` 下所有邮件，支持新建、删除、切换
- **可视化编辑器**：表单填写 front matter（收件人、主题、发件人、署名、模板、发送选项等）+ Markdown 正文
- **实时预览**：渲染 Markdown 与邮件模板，展示最终效果
- **发送**：单封发送（标准 to/cc/bcc）、批量发送（batch），支持覆盖收件人测试
- **工具面板**：查询邮件状态、取消定时邮件、发送统计、追踪配置

所有操作（保存、删除、预览、发送、查询、取消、统计、追踪）执行后都会在页面顶部弹出 toast 通知，并在对应区域展示 API 返回的完整结果（含错误信息）。

界面基于 Vue 3（CDN 引入，无需构建），响应式适配桌面端与移动端。后端 `server.js` 复用 `lib/` 模块，提供 REST API。

## 写一封邮件

每封邮件对应 `content/` 目录下的一个 Markdown 文件。文件顶部 `---` 之间为配置（front matter），下方为正文：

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

欢迎加入，以下是开始使用前需要了解的一些信息。

祝好
```

正文支持完整的 Markdown 语法：标题、加粗、代码、链接、列表、表格、引用、代码块等。

## 收件人字段与群发

遵循标准邮件头，三种字段语义如下：

| 字段 | 含义 | 收件人互见？ |
|------|------|:---:|
| `to` | 明发：主要收件人 | 是 |
| `cc` | 抄送：知会某人 | 是 |
| `bcc` | 密送：秘密抄送 | **否** |

### 明发（to）

```markdown
to: a@x.com, b@y.com, c@z.com
```

一封邮件，所有收件人位于 `to` 字段，互相可见。适用于内部通知等场景。

### 密送群发（bcc，专业群发）

```markdown
bcc: a@x.com, b@y.com, c@z.com
```

一封邮件，收件人位于 `bcc` 字段，**互不可见**。这是邮件领域标准的"群发"做法——保护收件人隐私。适用于通知、公告等需要保护收件人地址的场景。

## 批量发送

批量发送（`--batch`）是一次 API 调用提交多封**独立邮件**（每封可有不同收件人/主题/内容），≤100 封：

```bash
pnpm send                          # 单封发送 content/ 下所有 .md
node bin/send-email.js --batch     # 批量发送（一次 API 调用，多封独立）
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
user1@example.com
user2@example.com
user3@example.com, user4@example.com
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

## 追踪与幂等性

### 追踪（打开 / 点击）

追踪是**域名级配置**，配置一次后该域名发出的所有邮件自动生效：

```bash
node scripts/enable-tracking.js --list                                          # 查看域名及追踪状态
node scripts/enable-tracking.js <域名ID> --click --open --subdomain email       # 开启追踪
node scripts/enable-tracking.js <域名ID> --click=false --open=false             # 关闭追踪
```

- 打开追踪：邮件中插入 1px 像素图，记录"谁打开了"
- 点击追踪：改写邮件内链接指向追踪子域名，记录"谁点击了"
- 自定义追踪子域名需已验证 DNS（CNAME，可能还需 CAA）；启用后链接形如 `email.example.com/...`
- 官方建议：打开追踪仅用于营销邮件，事务邮件携带追踪像素可能影响送达率
- 参考：[官方文档](https://resend.com/docs/api-reference/domains/update-domain)

**Web 界面实操**：工具面板 → 追踪配置 → 选择域名 → 勾选「点击追踪」→ 保存。若域名已配置追踪子域名（如 `email`），输入框禁用，直接保存开关即可。复选框会自动同步显示该域名当前的追踪状态，取消勾选后再保存即关闭对应追踪。点击追踪开启后，**无需在邮件中做任何额外配置**——Resend 自动改写邮件 HTML 里的所有链接为 `email.example.com/...`，收件人点击时先记录事件再 302 跳转到原链接，数据在 Dashboard → Emails 查看每封邮件的点击率。

**追踪原理（两种独立机制）**：
- **打开追踪** = 嵌入 1×1 像素透明 GIF，收件人打开邮件时客户端自动加载该图片，Resend 据此记录"谁打开了"。缺点：收件人禁用自动加载图片时统计不到，所以打开率不总是准确。
- **点击追踪** = **不嵌入像素**，而是把邮件 HTML 里每个链接改写为追踪子域名（如 `email.example.com/xxx`），收件人点击时先经过 Resend 记录，再 302 跳回原链接。
- **邮件里没有链接时**：点击追踪没有可改写的链接，不会有任何点击事件，也不产生副作用——邮件照常发送、照常送达，只是点击数据恒为 0。

### 发件失败排查

- **422 / domain not verified**：`from` 邮箱的域名必须在 Resend 验证通过。注意 `send.example.com` 与 `example.com` 是不同域名——用 `you@send.example.com` 发件，需在 Dashboard → Domains 单独添加并验证 `send.example.com`（配置 SPF/DKIM 记录），状态变为 `verified` 后才能发件。
- **401 / 403**：API Key 无效或权限不足（受限 key 只有发送权限时，域名列表、托管模板等读取接口返回 403）。

### 幂等性（防重）

**自动生效**：不写任何配置，发送时自动基于邮件内容生成稳定 key（`auto/<哈希>`）。同一内容 24 小时内重试不会重复发送；修改内容后 key 变化，可正常重新发送。

自定义 key（推荐用于业务语义，如按用户 ID）：

```markdown
---
key: welcome-ucome-user/123456789
---
```

- 24 小时内同 key 的请求只发送一次，重试不会重复发信
- key 建议格式：`<事件类型>/<实体ID>`，长度 1–256 字符
- 幂等性 key 基于邮件内容自动生成，24 小时内同内容不重复发送
- 参考：[官方文档](https://resend.com/docs/dashboard/emails/idempotency-keys)

## 托管模板

Resend 支持把模板托管在服务器上（Dashboard 或 API 创建），发送时只需传模板 ID 和变量，由 Resend 渲染后发出：

```markdown
---
templateId: order-confirmation
variables:
  PRODUCT: 商品A
  PRICE: 499
---
```

- 模板需先在 Resend 发布（publish）才能使用
- 模板内变量用 `{{{变量名}}}` 语法；缺失的变量必须配置 fallback 值，否则发送会验证失败
- 与本地 Markdown 渲染互斥：设置了 `templateId` 后，正文 Markdown 不再渲染
- 参考：[官方文档](https://resend.com/docs/dashboard/emails/email-templates)

## 附件与自定义邮件头

**前端写法（JSON）**：编辑器「附件」字段填 JSON 数组，或 front matter 直接写：

```markdown
---
to: user@example.com
subject: 资料文件
attachments: [{"path":"./files/manual.pdf","filename":"manual.pdf"}]
headers: {"X-Entity-Ref-ID":"doc-2026-001"}
---
```

**YAML 写法（命令行/源码）**：

```markdown
---
attachments:
  - path: ./files/manual.pdf        # 本地文件（相对项目根），自动转 Base64
    filename: manual.pdf            # 可选，缺省用文件名
  - path: https://example.com/terms.pdf   # 远程文件
headers:
  X-Entity-Ref-ID: doc-2026-001     # 防止 Gmail 合并会话
---
```

- 本地附件路径相对于项目根目录（如 `./files/manual.pdf`），脚本自动读取转 Base64
- 附件限制：邮件总大小（含附件 Base64 后）不超过 40MB；批量发送不支持附件
- 参考：[官方文档](https://resend.com/docs/dashboard/emails/attachments) / [Custom Headers](https://resend.com/docs/dashboard/emails/custom-headers)

## 命令行

```bash
# 发送
pnpm send                        # 批量发送（默认逐一）
pnpm preview                     # 只渲染不发送
pnpm batch                       # 批量发送（一次 API 调用发多封独立邮件）
node bin/send-email.js --batch   # 一次 API 调用批量发送（≤100 封）

# 查询与管理
node bin/send-email.js --status <emailId>          # 查询邮件状态
node bin/send-email.js --cancel <emailId>          # 取消定时邮件
node bin/send-email.js --metrics [--start 日期] [--end 日期]   # 发送统计（beta）

# 其他
pnpm templates                   # 列出模板
pnpm usage                       # 查看用法（pnpm help 为内置命令，故用 usage）
pnpm test                        # 运行冒烟测试（无需 API Key）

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
| `send` | `false` 时跳过发送（默认 `true`） |
| `key` | 幂等性 key（24h 内同 key 不重复发送） |
| `templateId` | 托管模板 ID（与本地渲染互斥） |
| `variables` | 托管模板变量（配合 templateId） |
| `scheduledAt` | 定时发送（ISO 8601） |
| `tags` | 标签（Dashboard 筛选） |
| `attachments` | 附件（本地路径自动转 Base64 / 远程 URL） |
| `headers` | 自定义邮件头 |

配置优先级：`front matter > 内置默认值`。唯一例外：`RESEND_API_KEY` 只能写 `.env`。

## 项目结构

```
resend-mailer/
├── bin/send-email.js            # 命令行入口
├── server.js                    # Web 服务（可视化界面后端）
├── public/                      # 前端页面（Vue）
│   ├── index.html
│   └── app.js
├── scripts/
│   └── enable-tracking.js       #   开启域名追踪
├── lib/                         # 核心模块
│   ├── config.js                #   路径 / 环境变量 / 参数解析
│   ├── markdown.js              #   Markdown 解析渲染
│   ├── template.js              #   模板管理
│   ├── recipients.js            #   收件人处理
│   ├── builder.js               #   邮件构建（CLI 与 Web 共用）
│   ├── mailer.js                #   邮件发送
│   ├── storage.js               #   邮件文件读写
│   └── validation.js            #   字段验证
├── assets/templates/            # 邮件模板
│   ├── personal.html            #   个人（浅灰）
│   └── business.html            #   商务（商务蓝）
├── content/                     # 邮件内容（每个 .md 一封）
├── docs/
│   ├── front-matter.md          # 配置解读
│   ├── architecture.md          # 工作原理
│   └── security.md              # 安全加固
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
- [security.md](docs/security.md)：安全加固文档

## 贡献

欢迎提交 Issue 与 Pull Request。请遵循以下原则：

- 保持模块化结构，新增功能写入 `lib/` 对应模块
- 模板占位符约定不变（`{{subject}}` `{{date}}` `{{content}}` `{{signatureBlock}}`）
- 提交前运行 `node --check` 检查语法

## 许可证

[MIT](LICENSE)
