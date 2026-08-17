/**
 * validation.js —— 统一输入验证和安全检查
 */
import { isValidApiKey } from './mailer.js';

/**
 * 验证邮箱地址格式
 * @param {string|Array} emails - 邮箱地址或数组
 * @returns {boolean} 是否有效
 */
export function validateEmails(emails) {
  if (!emails) return false;
  
  const emailList = Array.isArray(emails) ? emails : [emails];
  
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
  
  return emailList.every(email => 
    typeof email === 'string' && 
    emailRegex.test(email) && 
    email.length <= 254
  );
}

/**
 * 验证邮件主题
 * @param {string} subject - 邮件主题
 * @returns {boolean} 是否有效
 */
export function validateSubject(subject) {
  if (!subject || typeof subject !== 'string') return false;
  return subject.length > 0 && subject.length <= 200;
}

/**
 * 验证发件人信息
 * @param {string} from - 发件人地址
 * @param {string} [fromName] - 发件人名称
 * @returns {boolean} 是否有效
 */
export function validateFrom(from, fromName) {
  if (!from || typeof from !== 'string') return false;
  
  // 检查邮箱格式
  if (!validateEmails(from)) return false;
  
  // 如果有显示名，检查格式
  if (fromName) {
    if (typeof fromName !== 'string' || fromName.length > 100) return false;
    // 格式应为 "Name <email@example.com>"
    const nameEmailRegex = /^".*" <.+@.+>$|^.* <.+@.+>$/;
    if (!nameEmailRegex.test(from)) return false;
  }
  
  return true;
}

/**
 * 验证文件名安全性
 * @param {string} filename - 文件名
 * @returns {boolean} 是否安全
 */
export function validateFilename(filename) {
  if (!filename || typeof filename !== 'string') return false;
  
  // 只允许字母、数字、下划线、连字符和点
  const safeRegex = /^[a-zA-Z0-9_.-]+$/;
  
  // 必须以 .md 结尾
  return safeRegex.test(filename) && filename.endsWith('.md');
}

/**
 * 验证模板ID
 * @param {string} templateId - 模板ID
 * @returns {boolean} 是否有效
 */
export function validateTemplateId(templateId) {
  if (!templateId || typeof templateId !== 'string') return false;
  
  // 模板ID应该是有效的UUID或别名
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const aliasRegex = /^[a-zA-Z0-9_-]+$/;
  
  return uuidRegex.test(templateId) || aliasRegex.test(templateId);
}

/**
 * 验证变量对象
 * @param {object} variables - 变量对象
 * @returns {boolean} 是否有效
 */
export function validateVariables(variables) {
  if (!variables || typeof variables !== 'object') return false;
  
  for (const [key, value] of Object.entries(variables)) {
    // 检查变量名
    if (!/^[a-zA-Z0-9_]+$/.test(key)) return false;
    if (key.length > 50) return false;
    
    // 检查保留变量名
    const reservedNames = ['FIRST_NAME', 'LAST_NAME', 'EMAIL', 'UNSUBSCRIBE_URL'];
    if (reservedNames.includes(key)) return false;
    
    // 检查变量值
    if (typeof value === 'string') {
      if (value.length > 2000) return false;
    } else if (typeof value === 'number') {
      if (value > Number.MAX_SAFE_INTEGER || value < Number.MIN_SAFE_INTEGER) return false;
    } else {
      return false; // 只允许字符串和数字
    }
  }
  
  return true;
}

/**
 * 验证API Key
 * @param {string} apiKey - API Key
 * @returns {boolean} 是否有效
 */
export function validateApiKey(apiKey) {
  return isValidApiKey(apiKey);
}

/**
 * 验证批量发送参数
 * @param {object[]} payloads - 邮件参数数组
 * @returns {boolean} 是否有效
 */
export function validateBatchPayloads(payloads) {
  if (!Array.isArray(payloads)) return false;
  if (payloads.length > 100) return false;
  
  for (const payload of payloads) {
    if (!payload || typeof payload !== 'object') return false;
    
    // 必需字段
    if (!validateFrom(payload.from) || !validateEmails(payload.to) || !validateSubject(payload.subject)) {
      return false;
    }
    
    // 可选字段验证
    if (payload.cc && !validateEmails(payload.cc)) return false;
    if (payload.bcc && !validateEmails(payload.bcc)) return false;
    if (payload.html && typeof payload.html !== 'string') return false;
    if (payload.text && typeof payload.text !== 'string') return false;
    if (payload.template) {
      if (typeof payload.template !== 'object' || !validateTemplateId(payload.template.id)) return false;
      if (payload.template.variables && !validateVariables(payload.template.variables)) return false;
    }
  }
  
  return true;
}

/**
 * 清理和标准化输入
 * @param {string} input - 输入字符串
 * @returns {string} 清理后的字符串
 */
export function sanitizeInput(input) {
  if (!input || typeof input !== 'string') return '';
  
  // 移除潜在的恶意字符
  return input
    .replace(/[\x00-\x1F\x7F]/g, '') // 移除控制字符
    .trim();
}

/**
 * 验证并清理邮件内容
 * @param {string} content - 邮件内容
 * @returns {string} 清理后的内容
 */
export function sanitizeEmailContent(content) {
  if (!content || typeof content !== 'string') return '';
  
  // 移除潜在的恶意脚本
  return content
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/on\w+\s*=/gi, '');
}