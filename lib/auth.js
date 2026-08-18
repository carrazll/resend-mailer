/**
 * auth.js —— 网络模式鉴权与会话管理
 * 令牌生成、会话（内存）、Cookie、登录限流、恒定时间比较
 */
import { randomBytes, timingSafeEqual } from 'node:crypto';

export const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 小时
export const COOKIE_MAX_AGE = 86400;
export const LOGIN_MAX_ATTEMPTS = 5;
export const LOGIN_WINDOW_MS = 60 * 1000;

/** 生成随机访问令牌（密码学安全随机数，64 位十六进制） */
export function generateToken() {
  return randomBytes(32).toString('hex');
}

/** 校验访问令牌复杂度：至少 8 位字母数字 */
export function validateTokenComplexity(token) {
  return typeof token === 'string' && /^[a-zA-Z0-9]{8,}$/.test(token);
}

/** 恒定时间比较，避免时序侧信道 */
export function safeEqual(a, b) {
  const ba = Buffer.from(String(a ?? ''));
  const bb = Buffer.from(String(b ?? ''));
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

// ========== 服务端会话（内存存储） ==========
const sessions = new Map(); // sessionId -> { expiresAt }

export function createSession() {
  const sid = randomBytes(32).toString('hex');
  sessions.set(sid, { expiresAt: Date.now() + SESSION_TTL_MS });
  return sid;
}

export function validateSession(sid) {
  if (!sid || typeof sid !== 'string') return false;
  const s = sessions.get(sid);
  if (!s) return false;
  if (s.expiresAt < Date.now()) {
    sessions.delete(sid);
    return false;
  }
  // 滑动续期：每次有效访问重置过期时间
  s.expiresAt = Date.now() + SESSION_TTL_MS;
  return true;
}

export function destroySession(sid) {
  if (sid) sessions.delete(sid);
}

// ========== Cookie ==========
/** 生成规范 Set-Cookie 头（布尔属性不带值，属性名遵循 RFC） */
export function sessionCookie(sid, maxAge = COOKIE_MAX_AGE) {
  const parts = [`sid=${encodeURIComponent(sid)}`, 'Path=/', 'HttpOnly'];
  if (process.env.NODE_ENV === 'production') parts.push('Secure');
  parts.push('SameSite=Strict', `Max-Age=${maxAge}`);
  return parts.join('; ');
}

// ========== 登录限流（内存实现，防暴力破解） ==========
const loginAttempts = new Map(); // ip -> { count, resetAt }

export function isLoginBlocked(ip) {
  const rec = loginAttempts.get(ip);
  if (!rec) return false;
  if (rec.resetAt < Date.now()) {
    loginAttempts.delete(ip);
    return false;
  }
  return rec.count >= LOGIN_MAX_ATTEMPTS;
}

export function recordLoginFailure(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip);
  if (!rec || rec.resetAt < now) {
    loginAttempts.set(ip, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
  } else {
    rec.count += 1;
  }
}

export function clearLoginFailures(ip) {
  loginAttempts.delete(ip);
}
