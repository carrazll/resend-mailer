# 程序工作原理

本文档解读 `send-email.js` 的内部实现，帮助你理解它是如何把一份 Markdown 变成一封邮件并发送出去的。

---

## 1. 整体架构

程序是一个**模块化 CLI 工具**，入口在 `bin/send-email.js`，核心逻辑拆分到 `lib/` 目录，没有框架，纯函数式流程。依赖四个库：

| 库 | 作用 |
|------|------|
| `gray-matter` | 解析 Markdown 顶部的 YAML front matter |
| `marked` | 把 Markdown 正文转成 HTML |
| `resend` | Resend 官方 SDK，负责真正的发信 |
| `dotenv` | 读取 `.env` 里的 `RESEND_API_KEY` |

```
┌─────────────┐   ┌──────────────┐   ┌─────────────┐   ┌──────────┐
│ content/*.md │ → │ gray-matter  │ → │   marked    │ → │  Resend  │
│ (邮件源文件)  │   │ (拆配置+正文) │   │ (正文→HTML) │   │ (发送)   │
└─────────────┘   └──────────────┘   └─────────────┘   └──────────┘
                                        ↑
                              ┌──────────────────┐
                              │ templates/*.html │
                              │ (HTML 邮件模板)   │
                              └──────────────────┘
```

## 2. 数据流

一封邮件的完整生命周期：

```
Markdown 文件
    │
    │  ① matter() 解析
    ▼
front matter (配置)  +  正文 (Markdown)
    │                      │
    │                      │  ② marked.parse() 转换
    │                      ▼
    │                  正文 HTML
    │                      │
    └──────────┬───────────┘
               │  ③ fillTemplate() 填充模板
               ▼
         完整邮件 HTML
               │
               │  ④ resend.emails.send()
               ▼
          Resend 服务器 → 收件人邮箱
```

## 3. 核心处理流程

主函数 `main()` 的执行顺序：

### 步骤一：解析命令行参数

```js
const argv = process.argv.slice(2);
const PREVIEW = argv.includes('--preview');   // 只渲染不发送
const GROUP = argv.includes('--group');        // 强制群发
// --to 覆盖收件人；其余非 - 开头参数视为 .md 文件路径
```

### 步骤二：收集邮件文件

`collectMdFiles(files)` 决定要处理哪些 Markdown：

- 若命令行指定了 `.md` 文件 → 用指定的
- 否则 → 扫描 `content/` 目录下所有 `.md`

### 步骤三：逐封处理（核心循环）

对每个 Markdown 文件调用 `sendOne()`：

```js
for (const f of mdFiles) {
  const r = await sendOne(f, { preview, cliTo, group });
  // 根据 r.status 打印结果：skipped / preview / ok / error
}
```

每封邮件独立处理，**互不影响**——一封失败不会中断后续发送。

## 4. sendOne() 详解

这是最核心的函数，负责把单个 Markdown 变成邮件并发出：

### 4.1 解析

```js
const { data: front, content } = matter(raw);
```

- `front`：front matter 里的配置对象（to、subject、from…）
- `content`：去掉头部后的正文 Markdown

### 4.2 send 开关判断

```js
if (front.send === false && !preview) {
  return { status: 'skipped', reason: 'send: false' };
}
```

`send: false` 的邮件在**发送模式**下跳过；**预览模式**仍渲染（方便查看草稿效果）。

### 4.3 配置合并

所有配置直接取自 front matter，缺省时用内置默认值：

```js
const subject = front.subject ?? front.title ?? '无主题';
const fromName = front.fromName ?? '发件人';
const senderEmail = front.from;   // 必填，缺失则报错
const templateName = front.template ?? 'personal';
const groupSend = group || front.group === true;
```

### 4.4 收件人收集与去重

```js
const set = new Set(toArray(front.to));          // front matter 的 to
if (front.recipientsFile) {
  (await readRecipientsFile(...)).forEach(x => set.add(x));  // 列表文件
}
to = [...set];                                    // Set 自动去重
```

`to` 支持：单个邮箱、逗号分隔、YAML 数组、收件人列表文件，全部合并去重。

### 4.5 渲染模板

```js
const html = fillTemplate(template, { subject, date, content, signatureBlock });
```

`fillTemplate()` 用正则 `/\{\{(\w+)\}\}/g` 把模板里的 `{{占位符}}` 替换成实际值。模板缓存到 `Map`，避免批量发送时重复读盘。

### 4.6 发送策略（关键）

```js
const groups = groupSend ? [to] : to.map(x => [x]);
for (const g of groups) {
  await resend.emails.send({ to: g, ... });
}
```

这是"逐一发送 vs 群发"的实现核心：

- **默认（逐一发送）**：`to.map(x => [x])` 把收件人列表拆成 `[[a],[b],[c]]`，循环发送 3 次，每次 `to` 只含一个人 → 收件人互不可见
- **群发（group: true）**：`[to]` 只发 1 次，`to` 是完整列表 → 收件人互见

单个收件人发送失败**不会中断**，结果分别记入 `sent[]` 和 `failed[]`，最后汇总。

## 5. 关键设计点

### 5.1 配置优先级

```
front matter  >  内置默认值
```

唯一的例外是 `RESEND_API_KEY`，只能通过 `.env`（安全考虑，密钥不写进内容文件）。

### 5.2 模板缓存

```js
const templateCache = new Map();
```

批量发送多封邮件时，模板文件只读取一次，后续从内存缓存取，减少磁盘 IO。

### 5.3 显示名防重复包装

```js
const fromHeader = /<[^>]+>/.test(senderEmail)
  ? senderEmail                          // 已含 "名称 <邮箱>"，直接用
  : `${fromName} <${senderEmail}>`;      // 否则包装
```

若 front matter 的 `from` 已写成 `张三 <you@example.com>`，不再重复包装成 `发件人 <张三 <...>>`。

### 5.4 错误隔离

两层隔离：
- **文件级**：某封邮件的 md 解析失败，`try/catch` 捕获后继续处理下一封
- **收件人级**：逐一发送时某个收件人失败，记入 `failed[]`，继续发其他人

## 6. 模板系统

模板位于 `assets/templates/`，是带占位符的 HTML 文件。占位符约定：

| 占位符 | 含义 |
|--------|------|
| `{{subject}}` | 邮件主题（用于 `<title>`） |
| `{{date}}` | 邮件日期（可选） |
| `{{content}}` | Markdown 渲染后的正文 HTML |
| `{{signatureBlock}}` | 署名区 HTML（由 `buildSignatureBlock` 生成） |

新增模板只需加一个 `.html` 文件，front matter 用 `template: <文件名>` 引用。脚本对模板的视觉风格无感知——它只负责填充这 5 个占位符，模板长得什么样完全由 HTML/CSS 决定。

## 7. 环境变量

`.env` 只存一个值：

```
RESEND_API_KEY=re_xxxx
```

脚本启动时检测 `.env` 是否存在，不存在则报错退出。`dotenv.config()` 把 key 注入 `process.env.RESEND_API_KEY`，发送前校验是否为占位符 `re_xxx`。

---

## 附：模块与函数索引

代码已按职责拆分到 `lib/` 目录：

| 模块 | 导出 | 职责 |
|------|------|------|
| `lib/config.js` | `ROOT` / `loadEnv` / `parseArgs` / `printHelp` | 路径常量、环境变量加载、参数解析 |
| `lib/markdown.js` | `parseMarkdown` / `renderMarkdown` | front matter 解析、Markdown→HTML |
| `lib/template.js` | `listTemplates` / `getTemplate` / `fillTemplate` / `buildSignatureBlock` | 模板列表、缓存读取、占位符填充、署名块 |
| `lib/recipients.js` | `toArray` / `readRecipientsFile` / `collectRecipients` | 收件人数组化、列表文件、合并去重 |
| `lib/mailer.js` | `normalizeTags` / `buildFromHeader` / `sendEmails` | tags 规范化、from 构造、逐一/群发 |
| `bin/send-email.js` | `main` / `sendOne` / `collectMdFiles` / `today` | 入口、单封编排、文件收集、日期 |
