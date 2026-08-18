/**
 * validation.js —— 输入校验与清理
 */
import { isValidApiKey } from './mailer.js';

/**
 * 校验邮件文件名安全性：仅字母数字、下划线、连字符、点，且以 .md 结尾
 */
export function validateFilename(filename) {
  if (!filename || typeof filename !== 'string') return false;
  return /^[a-zA-Z0-9_.-]+$/.test(filename) && filename.endsWith('.md');
}

/**
 * 校验 API Key 格式
 */
export function validateApiKey(apiKey) {
  return isValidApiKey(apiKey);
}

/**
 * 清理邮件内容：移除脚本、事件属性与 javascript 协议，降低 XSS 风险
 */
export function sanitizeEmailContent(content) {
  if (!content || typeof content !== 'string') return '';
  return content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '');
}
