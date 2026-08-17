# 更新日志

本项目采用 [语义化版本](https://semver.org/lang/zh-CN/)。所有重要变更都会记录在此文件中。

## v2.0.2（2026-08-17）

**修复网络模式登录 Cookie 写入问题：**
- 根因：`Set-Cookie` 属性拼接不规范——布尔属性带值（`httpOnly=true`、`secure=false`）、属性名错误（`maxAge` 应为 `Max-Age`），严格浏览器会拒绝或忽略这些属性，导致 Cookie 不写入或属性失效（HttpOnly 失效、会话期丢失）
- 修复：`authCookie()` 生成规范 `Set-Cookie`（`Path=/; HttpOnly; SameSite=Strict; Max-Age=86400`，布尔属性不带值，HTTPS 下附加 `Secure`），登录/退出统一使用；启动日志同步
- 前端请求统一显式 `credentials: 'same-origin'`（`api()` 封装及登录/退出请求），保证同源 Cookie 收发

**验证：** 网络模式下登录响应返回规范 `Set-Cookie`；带 Cookie 访问 `/api/state` 返回 200；浏览器 E2E：登录后 Cookie 写入（HttpOnly + Max-Age 生效）、邮件列表加载、退出后 Cookie 清除；测试 10/10 通过。

## v2.0.1（2026-08-17）

**安全加固：**
- 模板 HTML 转义：subject、署名（姓名/头衔/URL/联系方式）等纯文本字段插入模板前转义，防止破坏 HTML 结构或属性注入（`htmlEscape`）
- `.gitignore` 忽略 `.env`（防止 API Key 提交到仓库）；新增 `.env.example` 配置模板，README 更新为 `cp .env.example .env` 流程

**功能细节：**
- `scripts/enable-tracking.js` 输出实际追踪状态（`--open=false` 时正确显示「已关闭」而非「保持原状」）
- Web 界面：登录框支持回车提交；新建邮件文件名前端预校验（与后端规则一致）

**测试与文档：**
- 新增冒烟测试 `test/smoke.test.js`（`pnpm test`，10 个用例）：front matter 解析、邮件构建（bcc 合并/幂等 key/缺字段错误/send 开关）、Key 格式校验、模板转义、署名转义、收件人合并
- `docs/architecture.md`、`docs/security.md` 同步 HOST 监听地址随模式自动切换的说明

## v2.0.0（2026-08-17）

### 功能特性

- 收件人字段遵循标准邮件头：`to`（明发）/ `cc`（抄送）/ `bcc`（密送，群发保护隐私）
- 单封发送与批量发送（`--batch`，一次 API 调用多封独立邮件，≤100 封）
- Markdown 编写邮件，front matter 配置（收件人、主题、署名、模板、定时、标签等）
- 多模板：`personal`（浅灰个人风）/ `business`（深蓝商务风），支持自定义扩展
- 附件（本地文件自动转 Base64 / 远程 URL）、自定义邮件头、回复地址
- 托管模板（Resend 服务器模板，`templateId` + `variables`）
- 发送开关（`send: false` 跳过发送）、收件人列表文件（`recipientsFile`，合并至 bcc）
- 幂等性：自动基于内容哈希生成 key，24 小时内同内容不重复发送；支持自定义 `key`
- 打开/点击追踪（域名级，支持自定义追踪子域名，可开关）
- 邮件状态查询（`--status`）、取消定时（`--cancel`）、发送统计（`--metrics`，beta）
- 双模式运行：本地模式（默认，免登录）与网络模式（`ACCESS_TOKEN` 登录，HttpOnly Cookie）
- Web 可视化界面：Vue 3 响应式前端，邮件列表、编辑器、实时预览、发送、工具面板
- 命令行与 Web 服务共用 `lib/` 核心逻辑

### 修复记录

**Web 界面：**
- 修复网络模式下状态栏错误显示「本地模式」、登录框无法弹出的问题：新增公开接口 `GET /api/mode`，前端先获取真实运行模式再加载状态
- 修复 `server.js` 缺少 `express.json()` 导致登录、保存、预览、发送等接口无法解析请求体
- 修复点击邮件后白屏：`state.hostedTemplates` 未初始化时模板渲染访问 `.length` 抛错，现初始化并兜底置空数组
- 修复前端 front matter 解析不剥离行内注释（如 `template: business # 注释`）；补齐 `recipientsFile` 字段
- 修复登录弹窗 `modal-mask` 缺失闭合标签导致 toast 通知被吞
- 修复 `/api/state` 回传 `ACCESS_TOKEN` 的令牌泄露

**发送逻辑：**
- 修复 `recipientsFile` 收件人丢失：发送 payload 的 `bcc` 使用合并后的收件人
- 修复批量发送丢失 `template`/`headers` 字段（对象无 `.length` 属性被过滤）；补 `replyTo`/`scheduledAt`；批量幂等 key 改为内容哈希（与 CLI 一致）

**API Key 与鉴权：**
- 修复 `.env` 已填 Key 仍提示未配置：`isValidApiKey()` 未传参数恒为 false；增加 `.env` 兜底加载与启动诊断日志
- 修复真实 Key 被判无效：Key 格式正则放宽为 `re_` + 字母数字/连字符/下划线（`RESEND_KEY_REGEX`），占位符（`re_xxx…`）单独检测并提示
- Token 规则统一为至少 8 位字母数字（前后端一致）；`requireAuth` 路径判断修正
- 畸形 Cookie 不再导致 500；`names` 参数仅接受字符串数组

**其他：**
- 修复 `scripts/enable-tracking.js --list` 崩溃（遍历非数组对象、字段名错误）；追踪开关支持关闭（`--open=false` / 前端取消勾选）
- 清理 `lib/config.js` 未使用的 `getMode()` 死代码
- 监听地址随模式自动切换：本地模式默认 `127.0.0.1`（仅本机），网络模式默认 `0.0.0.0`（全部接口，局域网可访问）；两种模式均可用 `HOST` 显式覆盖

### 兼容性

- Node.js ≥ 20，resend SDK 6.x
- 核对 SDK 6.20.0 类型定义：`emails.send` / `batch.send` / `domains` / `templates` / 附件 / 托管模板 / 幂等 key 用法符合最新文档

## v1.0.0（2026-08-16）

首个版本：命令行工具，用 Markdown（含 YAML front matter）编写邮件，通过 Resend 发送。
