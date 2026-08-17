# 更新日志

本项目采用 [语义化版本](https://semver.org/lang/zh-CN/)。所有重要变更都会记录在此文件中。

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

### 兼容性

- Node.js ≥ 20，resend SDK 6.x
- 核对 SDK 6.20.0 类型定义：`emails.send` / `batch.send` / `domains` / `templates` / 附件 / 托管模板 / 幂等 key 用法符合最新文档

## v1.0.0（2026-08-16）

首个版本：命令行工具，用 Markdown（含 YAML front matter）编写邮件，通过 Resend 发送。
