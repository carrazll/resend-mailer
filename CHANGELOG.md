# 更新日志

本项目采用 [语义化版本](https://semver.org/lang/zh-CN/)。所有重要变更都会记录在此文件中。

## v1.0.0（2026-08-16）

首个开源版本。

**核心功能：**
- 用 Markdown（含 YAML front matter）编写邮件，通过 Resend 发送
- 默认逐一发送：同一内容发送给多个收件人时，每人收到独立邮件，收件人之间互不可见
- 支持群发（`group: true`）
- 批量发送：扫描 `content/` 目录下所有 `.md`，逐封处理、互不影响
- 多收件人：`to` 直接列出，或通过收件人列表文件（`recipientsFile`）
- 多模板：内置 `personal`（浅灰个人风）与 `business`（深蓝商务风），可自定义扩展
- 发送开关：`send: false` 跳过发送（预览仍渲染）
- 定时发送（`scheduledAt`）与标签（`tags`）

**技术：**
- 模块化结构（`lib/` 目录，职责分离）
- 依赖：`resend` / `marked` / `gray-matter` / `dotenv`

**许可：** MIT
