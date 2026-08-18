# 更新日志

项目采用[语义化版本](https://semver.org/lang/zh-CN/)。主要变更记录如下。

## v2.1.0（2026-08-18）

### 重构

- 鉴权、会话、Cookie、登录限流从 `server.js` 抽离为独立模块 `lib/auth.js`，`server.js` 专注于路由
- API Key 校验收敛为统一的 `requireValidApiKey`，`status`、`cancel`、`metrics`、`domains`、`templates/hosted`、`tracking` 接口在 Key 缺失或为占位符时返回明确的 `400 INVALID_API_KEY`
- CLI（`bin/send-email.js`、`scripts/enable-tracking.js`）增加 API Key 格式校验
- 精简 `lib/validation.js`：移除 8 个无引用的校验函数，保留 `validateFilename`、`validateApiKey`、`sanitizeEmailContent`
- 文档（README、docs/）统一重写

## v2.0.0（2026-08-17）

### 功能

- 收件人字段遵循标准邮件头：`to`（明发）、`cc`（抄送）、`bcc`（密送，群发保护隐私）
- 单封发送与批量发送（`--batch`，一次 API 调用多封独立邮件，≤100 封）
- Markdown 编写邮件，front matter 配置（收件人、主题、署名、模板、定时、标签、附件、自定义邮件头）
- 双模板：`personal`、`business`，支持自定义扩展
- 幂等发送：基于内容哈希自动生成幂等 key，24 小时内同内容不重复发送；支持自定义 `key`
- 托管模板（`templateId` + `variables`）；打开/点击追踪（域名级，可开关）
- 双模式运行：本地模式（默认，免登录）与网络模式（访问令牌 + 服务端会话）
- Web 可视化界面（Vue 3）：邮件列表、编辑器、实时预览、发送、工具面板
- 邮件状态查询、取消定时、发送统计（beta）
- 命令行与 Web 服务共用 `lib/` 核心逻辑

### 修复

**Web 界面：**
- 修复网络模式状态栏错误显示本地模式、登录框无法弹出：新增公开接口 `GET /api/mode`
- 修复缺少 `express.json()` 导致登录、保存、预览、发送等接口无法解析请求体
- 修复点击邮件后白屏：`state.hostedTemplates` 未初始化导致模板渲染崩溃
- 修复登录弹窗 `modal-mask` 缺失闭合标签导致 toast 通知被吞
- 修复前端 front matter 解析不剥离行内注释、`recipientsFile` 字段缺失
- 修复 `/api/state` 回传 `ACCESS_TOKEN` 的令牌泄露

**发送逻辑：**
- 修复 `recipientsFile` 收件人丢失：发送 payload 的 `bcc` 使用合并后的收件人
- 修复批量发送丢失 `template`/`headers` 字段；补齐 `replyTo`/`scheduledAt`；批量幂等 key 改为内容哈希

**API Key：**
- 修复 `.env` 已填 Key 仍提示未配置：`isValidApiKey()` 未传参；增加 `.env` 兜底加载与启动诊断日志
- 修复真实 Key 被判无效：格式正则放宽为 `re_` + 字母数字/连字符/下划线（`RESEND_KEY_REGEX`）
- 占位符 Key（`re_xxx…`）单独检测并给出明确提示

**认证与会话：**
- 令牌规则统一为至少 8 位字母数字；令牌比对使用恒定时间比较（`crypto.timingSafeEqual`）
- 令牌与会话 ID 使用密码学安全随机数（`crypto.randomBytes`）
- 服务端会话机制：令牌不写入 Cookie，Cookie 存随机会话 ID；24 小时滑动过期、登出销毁、重启失效
- 登录限流：同一 IP 连续失败 5 次锁定 1 分钟
- 修复 Set-Cookie 属性不规范（布尔属性带值、属性名错误）导致 Cookie 不被写入
- 畸形 Cookie 不再导致 500；前端请求统一 `credentials: 'same-origin'`

**安全加固：**
- 路径穿越防护：附件路径、收件人列表文件路径限制在项目根目录内
- 模板 HTML 转义：subject、署名等纯文本字段插入模板前转义
- 安全响应头：`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`
- `.gitignore` 忽略 `.env`；新增 `.env.example` 模板
- 监听地址随模式自动切换：本地 `127.0.0.1`，网络 `0.0.0.0`（可用 `HOST` 覆盖）

**其他：**
- 修复 `scripts/enable-tracking.js --list` 崩溃；追踪开关支持关闭
- 新增冒烟测试 `test/smoke.test.js`（`pnpm test`）

## v1.0.0（2026-08-16）

- 初始版本：命令行工具，使用 Markdown（含 YAML front matter）编写邮件，通过 Resend 发送
