# 安全加固文档

## 版本信息
- **版本**: v2.0.0
- **更新日期**: 2026-08-16
- **安全等级**: 高级

## 安全加固概述

本次安全加固针对 resend-mailer 项目进行了全面的安全增强，包括认证机制、Cookie 安全、错误处理标准化和代码重构。

## 主要安全改进

### 1. Token 认证安全

#### Token 复杂度校验
- **要求**: 至少 8 位，仅包含字母和数字
- **正则表达式**: `/^[a-zA-Z0-9]{8,}$/`
- **实现位置**: `server.js` 的 `validateTokenComplexity()` 函数
- **作用**: 防止弱密码攻击，确保访问令牌的复杂度

#### 登录接口改进
- **错误提示**: 详细的 token 格式错误信息
- **状态码分离**: 401 (未授权) 和 403 (禁止访问) 分离处理
- **前端验证**: 登录前进行客户端格式校验

### 2. Cookie 安全增强

#### Cookie 配置
```javascript
const COOKIE_OPTIONS = {
  httpOnly: true,           // 防止 XSS 攻击
  secure: process.env.NODE_ENV === 'production', // 生产环境强制 HTTPS
  sameSite: 'Strict',      // 防止 CSRF 攻击
  maxAge: 86400,          // 1天过期
  path: '/'               // 全站有效
};
```

#### 安全特性
- **HttpOnly**: 防止 JavaScript 访问 Cookie
- **Secure**: 生产环境仅通过 HTTPS 传输
- **SameSite=Strict**: 防止跨站请求伪造
- **过期时间**: 1天后自动失效

### 3. 退出登录功能

#### 退出登录接口
- **端点**: `POST /api/logout`
- **功能**: 清除认证 Cookie，强制重新登录
- **实现**: 设置 Cookie 过期时间为 0

#### 前端退出功能
- **退出按钮**: 在登录弹窗和顶部栏显示
- **状态管理**: 维护登录状态 `hasAuth`
- **自动刷新**: 退出后自动重新检查认证状态

### 4. 错误处理标准化

#### 统一错误格式
```javascript
{
  error: "错误消息",
  code: "ERROR_CODE",
  details: "详细信息（可选）"
}
```

#### 错误类型分类
- **认证错误**: `UNAUTHORIZED`, `INVALID_TOKEN`
- **API 错误**: `INVALID_API_KEY`, `BATCH_TOO_LARGE`
- **系统错误**: `INTERNAL_ERROR`, `NETWORK_ERROR`
- **验证错误**: `VALIDATION_ERROR`, `MISSING_PARAMS`

#### 错误处理中间件
- **全局错误处理器**: 统一错误响应格式
- **生产环境保护**: 不暴露敏感错误信息
- **错误日志**: 记录错误详情便于调试

### 5. 代码重构优化

#### 中间件抽象
- **认证中间件**: `requireAuth()` 统一处理认证
- **错误处理中间件**: `errorHandler()` 标准化错误响应
- **工具函数**: `sendApiError()` 统一 API 错误响应

#### 代码结构优化
- **消除大量 if-else**: 使用函数式编程模式
- **模块化设计**: 将功能分解为独立的工具函数
- **标准化接口**: 统一的 API 响应格式

## 安全配置建议

### 环境变量配置
```env
# 生产环境必须配置
NODE_ENV=production
ACCESS_TOKEN=your_secure_token_here
RESEND_API_KEY=your_resend_api_key

# 开发环境可选
HOST=127.0.0.1             # 可选，覆盖监听地址（默认随模式自动切换：本地 127.0.0.1 / 网络 0.0.0.0）
PORT=3000
```

### 安全最佳实践

1. **Token 管理**
   - 使用足够长度的随机 token
   - 定期更换访问令牌
   - 不要在代码中硬编码 token

2. **HTTPS 配置**
   - 生产环境必须使用 HTTPS
   - 配置 SSL 证书
   - 启用 HSTS 头

3. **访问控制**
   - 限制访问 IP 地址
   - 使用防火墙规则
   - 定期审查访问日志

4. **错误处理**
   - 不要暴露敏感错误信息
   - 记录错误日志用于审计
   - 实施错误监控

### 安全检查清单

- [x] Token 复杂度校验
- [x] Cookie 安全配置
- [x] 退出登录功能
- [x] 错误处理标准化
- [x] 代码重构优化
- [x] 文档更新

## 安全测试

### 认证测试
```bash
# 测试弱密码
curl -X POST http://localhost:3000/api/login \
  -H "Content-Type: application/json" \
  -d '{"token": "weak"}'

# 测试复杂密码
curl -X POST http://localhost:3000/api/login \
  -H "Content-Type: application/json" \
  -d '{"token": "Abc12345"}'
```

### Cookie 安全测试
```bash
# 检查 Cookie 属性
curl -I http://localhost:3000/api/state
```

### 错误处理测试
```bash
# 测试各种错误场景
curl -X POST http://localhost:3000/api/send \
  -H "Content-Type: application/json" \
  -d '{"names": ["nonexistent.md"]}'
```

## 更新日志

### v2.0.0 (2026-08-17)
- Token 复杂度校验（至少 8 位字母数字）
- 退出登录接口与功能
- Cookie 安全配置（HttpOnly + SameSite=Strict）
- 统一错误处理与响应格式
- 修复登录/鉴权相关问题（详见 CHANGELOG.md）

## 维护说明

1. **定期更新**: 定期检查安全漏洞和更新依赖
2. **监控**: 实施安全监控和日志分析
3. **备份**: 定期备份配置和重要数据
4. **培训**: 对开发人员进行安全培训

## 联系方式

如有安全问题或建议，请联系项目维护者。