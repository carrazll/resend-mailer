# 安全设计

本文说明 resend-mailer 的安全模型与防护措施。

## 安全模型

- 本地模式：默认监听 `127.0.0.1`，仅本机可访问，无鉴权。适用于个人使用。
- 网络模式：监听 `0.0.0.0`，访问令牌 + 服务端会话鉴权。适用于局域网共享。
- 不鼓励公网部署。如需公网访问，应配合 HTTPS 反向代理与额外访问控制。

## 认证与会话

### 访问令牌

- 令牌用于登录校验，不写入 Cookie
- 未配置 `ACCESS_TOKEN` 时使用 `crypto.randomBytes` 自动生成
- 令牌比对使用恒定时间比较（`crypto.timingSafeEqual`），避免时序侧信道
- 登录限流：同一 IP 连续失败 5 次锁定 1 分钟

### 服务端会话

- 登录成功后生成随机会话 ID（64 位十六进制）存入 HttpOnly Cookie
- 会话保存在服务端内存，24 小时滑动过期，登出即销毁，服务重启失效
- Cookie 属性：`HttpOnly`、`SameSite=Strict`、`Path=/`，HTTPS 下附加 `Secure`

### Cookie 解析

- 畸形 Cookie（非法百分号编码）被忽略，不导致服务端错误

## 输入与路径安全

- 文件名校验：仅字母数字、下划线、连字符、点，且以 `.md` 结尾
- 路径穿越防护：附件路径、收件人列表文件路径强制限制在项目根目录内
- 邮件内容清理：移除 `<script>`、`javascript:`、事件属性，降低 XSS 风险
- 模板转义：subject、署名等纯文本字段插入模板前转义

## 网络安全

- 安全响应头：`X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy: no-referrer`
- 同源请求：前端统一 `credentials: 'same-origin'`
- API Key 仅通过 `.env` 配置，`.env` 已加入 `.gitignore`

## 环境变量

```env
NODE_ENV=production   # 启用 Cookie Secure 属性
ACCESS_TOKEN=xxx      # 网络模式访问令牌
HOST=127.0.0.1        # 覆盖监听地址
```

## 安全检查清单

- [x] 访问令牌复杂度校验
- [x] 密码学安全随机数生成令牌与会话 ID
- [x] 服务端会话（过期 / 注销 / 滑动续期）
- [x] 登录限流（防暴力破解）
- [x] 恒定时间令牌比较
- [x] Cookie 安全属性（HttpOnly / SameSite=Strict / Secure）
- [x] 路径穿越防护
- [x] 安全响应头
- [x] 输入校验与内容清理
- [x] 统一错误处理（生产环境不暴露内部细节）
