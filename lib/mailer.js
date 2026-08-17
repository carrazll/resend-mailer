/**
 * mailer.js —— 邮件发送（单封与批量）
 * 标准化错误处理和响应格式
 */
import { Resend } from 'resend';

// ========== 错误类型定义 ==========
export const ERROR_TYPES = {
  INVALID_API_KEY: 'INVALID_API_KEY',
  NETWORK_ERROR: 'NETWORK_ERROR',
  RATE_LIMIT: 'RATE_LIMIT',
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  SERVER_ERROR: 'SERVER_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR'
};

// ========== 错误处理工具 ==========
/**
 * 标准化错误响应
 * @param {Error|object} error - 原始错误对象
 * @param {string} type - 错误类型
 * @returns {object} 标准化错误对象
 */
export function standardizeError(error, type = ERROR_TYPES.UNKNOWN_ERROR) {
  if (!error) {
    return {
      name: 'UnknownError',
      message: '未知错误',
      code: type,
      statusCode: null
    };
  }

  // 处理 Resend SDK 错误
  if (error.name === 'ResendError' || error.name === 'APIError') {
    return {
      name: error.name,
      message: error.message || 'API 错误',
      code: error.code || type,
      statusCode: error.statusCode || 400
    };
  }

  // 处理网络错误
  if (error.name === 'FetchError' || error.code === 'ENOTFOUND') {
    return {
      name: 'NetworkError',
      message: '网络连接失败',
      code: ERROR_TYPES.NETWORK_ERROR,
      statusCode: null
    };
  }

  // 处理 JSON 解析错误
  if (error.name === 'SyntaxError') {
    return {
      name: 'JSONError',
      message: '响应数据解析失败',
      code: ERROR_TYPES.SERVER_ERROR,
      statusCode: null
    };
  }

  // 默认错误处理
  return {
    name: error.name || 'UnknownError',
    message: error.message || '未知错误',
    code: type,
    statusCode: null
  };
}

/**
 * Resend API Key 合法格式：re_ 前缀 + 字母数字/连字符/下划线，至少 8 位
 * （Resend 真实 key 可能包含连字符等字符，不能只允许纯字母数字）
 */
export const RESEND_KEY_REGEX = /^re_[A-Za-z0-9_-]{8,}$/;

/**
 * 检查 API Key 格式是否合法
 * @param {string} apiKey - API Key
 * @returns {boolean} 是否有效
 */
export function isValidApiKey(apiKey) {
  if (!apiKey || typeof apiKey !== 'string') return false;
  // 检查是否以 re_ 开头，后面为合法 key 字符（字母数字/连字符/下划线）
  return RESEND_KEY_REGEX.test(apiKey);
}

/**
 * 创建 Resend 实例
 * @param {string} apiKey - API Key
 * @returns {Resend} Resend 实例
 * @throws {Error} 当 API Key 无效时抛出错误
 */
export function createResendInstance(apiKey) {
  if (!isValidApiKey(apiKey)) {
    throw new Error('RESEND_API_KEY 无效');
  }
  return new Resend(apiKey);
}

/**
 * 获取 Resend 实例（便捷方法）
 * @param {string} [apiKey] - API Key，默认使用环境变量
 * @returns {Resend} Resend 实例
 * @throws {Error} 当 API Key 无效时抛出错误
 */
export function getResendInstance(apiKey = process.env.RESEND_API_KEY) {
  return createResendInstance(apiKey);
}

/** 规范化 tags（支持字符串数组或 {name,value} 对象数组） */
export function normalizeTags(tags) {
  if (!Array.isArray(tags)) return undefined;
  return tags.map((t) =>
    t && typeof t === 'object'
      ? { name: String(t.name), value: String(t.value) }
      : { name: String(t), value: 'true' }
  );
}

/** 构造 from 头：若发件邮箱已含显示名（"名称 <邮箱>"）直接使用，否则包装 */
export function buildFromHeader(senderEmail, fromName) {
  return /<[^>]+>/.test(senderEmail) ? senderEmail : `${fromName} <${senderEmail}>`;
}

/**
 * 单封发送（标准 to/cc/bcc 字段，一次调用）
 * @param {string} apiKey Resend API Key
 * @param {object} payload 邮件参数（from/to/cc/bcc/replyTo/subject/html|template/scheduledAt/tags/attachments/headers）
 * @param {string} [idempotencyKey] 幂等性 key
 * @returns {Promise<{data: object, error: object|null}>}
 */
export async function sendEmail(apiKey, payload, idempotencyKey) {
  try {
    const resend = createResendInstance(apiKey);
    const options = idempotencyKey ? { idempotencyKey } : {};
    const result = await resend.emails.send(payload, options);
    return result;
  } catch (error) {
    const standardizedError = standardizeError(error);
    return { data: null, error: standardizedError };
  }
}

/**
 * 批量发送（官方 POST /emails/batch，一次调用发多封独立邮件，≤100 封）
 * @param {string} apiKey
 * @param {object[]} payloads 邮件参数数组（每封独立）
 * @param {string} [idempotencyKey] 批级幂等性 key
 * @returns {Promise<{ids: string[], error: object|null}>}
 */
export async function sendBatch(apiKey, payloads, idempotencyKey) {
  try {
    // 验证参数
    if (!Array.isArray(payloads)) {
      throw new Error('payloads 必须是数组');
    }
    
    if (payloads.length > 100) {
      throw new Error('批量发送单次最多 100 封');
    }

    const resend = createResendInstance(apiKey);
    const options = idempotencyKey ? { idempotencyKey } : {};
    const result = await resend.batch.send(payloads, options);
    
    if (result.error) {
      const standardizedError = standardizeError(result.error);
      return { ids: [], error: standardizedError };
    }
    
    // 处理返回的ID数组
    const ids = Array.isArray(result.data) ? result.data : result.data?.data || [];
    return { ids: ids.map(item => item.id), error: null };
  } catch (error) {
    const standardizedError = standardizeError(error);
    return { ids: [], error: standardizedError };
  }
}