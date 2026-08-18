# 架构与工作原理

本文说明 resend-mailer 的架构与一封邮件的完整处理流程。

## 架构

项目提供命令行（`bin/send-email.js`）与 Web 界面（`server.js` + `public/`）两个入口，共享 `lib/` 目录下的核心逻辑。

```
┌──────────────┐        ┌───────────────────────────┐
│ CLI          │        │ server.js + public/（Vue） │
└──────┬───────┘        └────────────┬──────────────┘
       └──────────┬──────────────────┘
                  ▼
          ┌───────────────┐
          │ lib/ 核心模块  │
          └───────┬───────┘
                  ▼
            Resend API
```

### 模块职责

| 模块 | 职责 |
|------|------|
| `lib/config.js` | 路径常量、`.env` 加载、命令行参数解析 |
| `lib/markdown.js` | front matter 解析（gray-matter）、Markdown 转 HTML（marked） |
| `lib/template.js` | 模板列表、缓存读取、占位符填充、署名块、HTML 转义 |
| `lib/recipients.js` | 收件人数组化、列表文件读取、to/bcc 合并去重 |
| `lib/builder.js` | 邮件构建（解析 + 渲染 + 组装 payload） |
| `lib/mailer.js` | 发送（单封/批量）、from 构造、tags 规范化 |
| `lib/storage.js` | 邮件文件读写 |
| `lib/validation.js` | 输入校验与清理 |
| `lib/auth.js` | 访问令牌、服务端会话、Cookie、登录限流 |

依赖：`resend`（SDK 6.x）、`marked`、`gray-matter`、`dotenv`、`express`。

## 邮件处理流程

```
Markdown 文件（front matter + 正文）
    │  gray-matter 拆分
    ▼
front matter 配置 + 正文 Markdown
    │  marked 渲染
    ▼
正文 HTML + 模板（assets/templates/）
    │  模板填充（纯文本字段转义）
    ▼
完整邮件 HTML（或托管模板 template: { id, variables }）
    │  buildEmail() 组装
    ▼
payload（from/to/cc/bcc/replyTo/subject/html|template/tags/attachments/headers）
    │  sendEmail() / sendBatch()
    ▼
Resend 服务器 → 收件人
```

## 核心流程（buildEmail）

`lib/builder.js` 的 `buildEmail(raw, opts)` 是 CLI 与 Web 共用的入口：

1. 解析 front matter 与正文
2. 检查 `send: false`（发送模式跳过，预览仍渲染）
3. 收集收件人（to + bcc，`recipientsFile` 合并去重）
4. 渲染正文 HTML + 填充模板（或使用托管模板，二者互斥）
5. 生成幂等 key（自定义 `key` 优先，否则内容哈希 `auto/<hash>`）
6. 解析附件（本地转 Base64 / 远程 URL 透传，路径限制在项目根内）
7. 组装 payload

## 发送方式

| 字段 | 语义 | 互见 |
|------|------|:---:|
| `to` | 明发 | 是 |
| `cc` | 抄送 | 是 |
| `bcc` | 密送 | 否 |

- 单封：`resend.emails.send(payload, { idempotencyKey })`
- 批量：`resend.batch.send(payloads, { idempotencyKey })`，≤100 封，不支持附件

## 关键设计

### 配置优先级

```
front matter > 内置默认值
```

例外：`RESEND_API_KEY` 只能通过 `.env` 配置。

### 幂等性

不写 `key` 时基于内容哈希自动生成 `auto/<hash>`，24 小时内同内容不重复发送；内容变化则 key 变化。

### 访问模式与鉴权

- 本地模式（默认）：监听 `127.0.0.1`，无鉴权
- 网络模式（`LOCAL_MODE=false`）：监听 `0.0.0.0`，访问令牌 + 服务端会话

网络模式登录流程：`POST /api/login` 校验访问令牌（恒定时间比较、限流）→ 服务端生成会话 ID 存入 HttpOnly Cookie → 后续请求校验会话（24 小时滑动过期）。登出销毁会话。详见 `lib/auth.js`。

监听地址随模式自动切换，可用 `HOST` 覆盖。不鼓励公网部署。

### API 能力校验

`GET /api/state` 探测并返回：

- 域名读取：`domains.list()` 是否成功
- 模板读取：`templates.list()` 是否成功
- 发件：是否存在 `verified` 域名

## 环境变量

```
RESEND_API_KEY=re_xxx   # 必填
HOST=127.0.0.1          # 可选，覆盖监听地址（默认随模式切换）
ACCESS_TOKEN=xxx        # 可选，网络模式访问令牌
PORT=3000               # 可选，端口
LOCAL_MODE=true         # 可选，false 启用网络模式
NODE_ENV=production     # 可选，启用 Cookie Secure 属性
```
