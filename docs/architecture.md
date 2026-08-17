# 程序工作原理

本文档解读 resend-mailer 的架构与核心流程，帮助你理解一份 Markdown 如何变成一封邮件发送出去。

## 1. 整体架构

项目是**命令行（CLI）与 Web 可视化界面双入口**的工具，两者共享同一套核心逻辑（`lib/` 目录）。

```
┌─────────────────┐        ┌──────────────────────────────┐
│  bin/send-email │        │  server.js + public/（Vue）   │
│  （命令行入口）  │        │  （Web 界面）                 │
└────────┬────────┘        └──────────────┬───────────────┘
         │                                │
         └────────────┬───────────────────┘
                      ▼
            ┌──────────────────┐
            │  lib/ 核心模块    │
            │  config/markdown  │
            │  template/recipients│
            │  builder/mailer/storage│
            └────────┬─────────┘
                     ▼
              ┌─────────────┐
              │ Resend API  │
              └─────────────┘
```

### 模块职责

| 模块 | 职责 |
|------|------|
| `lib/config.js` | 路径常量、`.env` 加载、命令行参数解析、帮助文本 |
| `lib/markdown.js` | front matter 解析（gray-matter）、Markdown 转 HTML（marked） |
| `lib/template.js` | 模板列表、缓存读取、占位符填充、署名块生成 |
| `lib/recipients.js` | 收件人数组化、列表文件读取、to/bcc 收集去重 |
| `lib/builder.js` | 邮件构建（解析+渲染+构造 payload），CLI 与 Web 共用 |
| `lib/mailer.js` | 发送（单封 send / 批量 batch）、from 构造、tags 规范化 |
| `lib/storage.js` | 邮件文件读写（content 目录） |
| `lib/validation.js` | 统一输入验证（邮箱格式、主题、文件名安全、XSS 清洗） |

依赖：`resend`（SDK 6.x）、`marked`、`gray-matter`、`dotenv`、`express`（Web）。

## 2. 数据流

一封邮件的生命周期：

```
Markdown 文件（含 front matter）
    │  ① matter() 拆配置与正文
    ▼
front matter（to/cc/bcc/subject/from/署名/...）+ 正文 Markdown
    │  ② marked.parse() 正文转 HTML
    ▼
正文 HTML + 模板（assets/templates/）
    │  ③ fillTemplate() 填充占位符
    ▼
完整邮件 HTML（或托管模板 template: { id, variables }）
    │  ④ buildEmail() 组装 payload
    ▼
payload（from/to/cc/bcc/replyTo/subject/html|template/tags/attachments/headers）
    │  ⑤ sendEmail() / sendBatch() 调用 Resend
    ▼
Resend 服务器 → 收件人邮件服务器 → 收件人
```

## 3. 核心流程（buildEmail）

`lib/builder.js` 的 `buildEmail(raw, opts)` 是核心，CLI 与 Web 都调用它：

1. **解析**：`matter(raw)` 拆出 front matter 配置与正文
2. **send 开关**：`send: false` 时发送模式跳过，预览仍渲染
3. **配置合并**：front matter 直接取值，缺省用默认（如 `template: personal`）
4. **收件人**：`to`（明发）+ `bcc`（密送，含 `recipientsFile` 合并去重）
5. **渲染**：正文转 HTML + 填充模板（或用托管模板 `templateId`，二者互斥）
6. **幂等 key**：`front.key` 优先，否则基于内容哈希自动生成
7. **构造 payload**：标准邮件字段（from/to/cc/bcc/replyTo/subject/html|template/scheduledAt/tags/attachments/headers）

## 4. 发送方式（标准邮件头）

遵循标准邮件头，收件人字段三种：

| 字段 | 语义 | 互见 |
|------|------|:---:|
| `to` | 明发 | 是 |
| `cc` | 抄送 | 是 |
| `bcc` | 密送（专业群发） | 否 |

发送动作两种：
- **单封发送**：`resend.emails.send(payload, { idempotencyKey })`，一次调用
- **批量发送**：`resend.batch.send(payloads, { idempotencyKey })`，≤100 封独立邮件，不支持附件

## 5. 关键设计

### 5.1 配置优先级

```
front matter  >  内置默认值
```

唯一例外：`RESEND_API_KEY` 只能通过 `.env`（密钥不写入内容文件）。

### 5.2 幂等性

不写 `key` 时，基于邮件内容哈希自动生成稳定 key（`auto/<哈希>`）。同一内容 24 小时内重试不重复发送；内容变化则 key 变化。

### 5.3 访问模式与安全

- **本地模式**（默认）：监听 `127.0.0.1`，仅本机可访问
- **局域网模式**（`LOCAL_MODE=false`）：监听 `0.0.0.0`（全部接口），访问令牌存 **HttpOnly Cookie**（不出现在 URL），`/api/login` 校验后种 Cookie，后续请求自动携带
- 监听地址随模式自动切换，两种模式均可用 `HOST` 环境变量显式覆盖
- 不鼓励公网部署（需认证/HTTPS/限流，本项目不做）

### 5.4 API 能力校验

`/api/state` 探测三项能力并展示：
- 域名读取：`domains.list()` 是否成功
- 模板读取：`templates.list()` 是否成功
- 发件：是否有 `verified` 域名（官方规则：域名 verified 才能发件）

## 6. 模板系统

`assets/templates/` 下的 HTML 文件是邮件模板，占位符：

| 占位符 | 含义 |
|--------|------|
| `{{subject}}` | 主题（`<title>`） |
| `{{date}}` | 日期 |
| `{{content}}` | 正文 HTML |
| `{{signatureBlock}}` | 署名区 |

前端 `template` 字段选择本地模板；`templateId` 字段使用 Resend 托管模板（二者互斥）。

## 7. 环境变量

```
RESEND_API_KEY=re_xxx       # 唯一必填
HOST=127.0.0.1             # 可选，覆盖监听地址（默认随模式自动切换：本地 127.0.0.1 / 网络 0.0.0.0）
ACCESS_TOKEN=xxx           # 可选，局域网访问令牌
PORT=3000                  # 可选，端口
```
