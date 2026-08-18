/**
 * builder.js —— 邮件构建（解析 front matter、渲染模板、构造发送 payload）
 * 供 CLI（bin/send-email.js）与 Web 服务（server.js）共用
 * 标准化错误处理和响应格式
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT } from './config.js';
import { parseMarkdown, renderMarkdown } from './markdown.js';
import { getTemplate, fillTemplate, buildSignatureBlock } from './template.js';
import { collectRecipients, toArray } from './recipients.js';
import { normalizeTags, buildFromHeader } from './mailer.js';

// ========== 错误类型定义 ==========
export const ERROR_TYPES = {
  INVALID_FRONTMATTER: 'INVALID_FRONTMATTER',
  MISSING_SENDER: 'MISSING_SENDER',
  MISSING_RECIPIENTS: 'MISSING_RECIPIENTS',
  TEMPLATE_NOT_FOUND: 'TEMPLATE_NOT_FOUND',
  ATTACHMENT_ERROR: 'ATTACHMENT_ERROR',
  RENDER_ERROR: 'RENDER_ERROR',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR'
};

// ========== 错误处理工具 ==========
/**
 * 标准化错误响应
 * @param {Error|object} error - 原始错误对象
 * @param {string} type - 错误类型
 * @param {string} message - 自定义错误消息
 * @returns {object} 标准化错误对象
 */
export function standardizeError(error, type = ERROR_TYPES.UNKNOWN_ERROR, message = null) {
  if (!error) {
    return {
      name: 'UnknownError',
      message: message || '未知错误',
      code: type,
      details: null
    };
  }

  // 处理文件系统错误
  if (error.code === 'ENOENT') {
    return {
      name: 'FileNotFoundError',
      message: message || '文件不存在',
      code: type,
      details: { path: error.path }
    };
  }

  // 处理 JSON 解析错误
  if (error.name === 'SyntaxError') {
    return {
      name: 'SyntaxError',
      message: message || '语法错误',
      code: type,
      details: null
    };
  }

  // 默认错误处理
  return {
    name: error.name || 'UnknownError',
    message: message || error.message || '未知错误',
    code: type,
    details: error.details || null
  };
}

/**
 * 验证 front matter 必需字段
 * @param {object} front - front matter 对象
 * @param {string[]} requiredFields - 必需字段列表
 * @returns {object} 验证结果 { valid: boolean, errors: string[] }
 */
export function validateFrontMatter(front, requiredFields = []) {
  const errors = [];
  
  for (const field of requiredFields) {
    if (!front[field] || front[field] === '') {
      errors.push(`缺少必需字段: ${field}`);
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
}

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 基于内容哈希生成稳定幂等性 key（24h 内同内容不重复发送） */
export function autoIdempotencyKey(raw) {
  return `auto/${createHash('sha256').update(raw).digest('hex').slice(0, 24)}`;
}

/**
 * 解析附件列表（front matter 的 attachments）
 * - path 为 http(s) URL：透传（官方 path 参数）
 * - path 为本地路径：读文件转 Base64（官方 content 参数），相对项目根
 */
export async function resolveAttachments(list) {
  if (!Array.isArray(list)) return undefined;
  
  const result = [];
  for (const att of list) {
    if (!att?.path) continue;
    
    const filename = att.filename;
    
    try {
      if (/^https?:\/\//.test(att.path)) {
        result.push({ path: att.path, filename: filename ?? att.path.split('/').pop() });
      } else {
        const full = path.resolve(ROOT, att.path);
        // 路径穿越防护：本地附件必须位于项目根目录内
        if (full !== ROOT && !full.startsWith(ROOT + path.sep)) {
          throw new Error(`附件路径越界：${att.path}`);
        }
        const content = (await fs.readFile(full)).toString('base64');
        result.push({ content, filename: filename ?? path.basename(full) });
      }
    } catch (error) {
      const standardizedError = standardizeError(error, ERROR_TYPES.ATTACHMENT_ERROR, `附件处理失败: ${att.path}`);
      throw standardizedError;
    }
  }
  
  return result.length ? result : undefined;
}

/**
 * 构建单封邮件的完整 payload（解析 + 配置 + 渲染）
 * @param {string} raw Markdown 原文（含 front matter）
 * @param {object} opts { rel, cliTo, preview, autoKey }
 * @returns {Promise<object>} { rel, status, payload?, to, subject, template, idempotencyKey?, hasAttachments?, ... }
 */
export async function buildEmail(raw, opts = {}) {
  const { rel = '', cliTo, preview, autoKey } = opts;
  
  try {
    // 解析 Markdown
    const { data: front, content } = parseMarkdown(raw);
    
    // 验证 front matter
    if (!front || typeof front !== 'object') {
      return {
        rel,
        status: 'error',
        error: '无效的 front matter 格式',
        code: ERROR_TYPES.INVALID_FRONTMATTER
      };
    }
    
    // 检查是否停发
    if (front.send === false && !preview) {
      return { rel, status: 'skipped', reason: 'send: false' };
    }
    
    // 提取字段
    const subject = front.subject ?? front.title ?? '无主题';
    const fromName = front.fromName ?? '发件人';
    const senderEmail = front.from;
    const templateName = front.template ?? 'personal';
    const templateId = front.templateId;
    const variables = front.variables ?? {};
    const idempotencyKey = front.key ?? (autoKey ? autoIdempotencyKey(raw) : undefined);
    
    // 收集收件人
    const { to, bcc } = await collectRecipients(front, cliTo);
    
    let html = null;
    if (!templateId) {
      try {
        const bodyHtml = await renderMarkdown(content);
        const signatureBlock = buildSignatureBlock({
          name: front.signatureName ?? fromName,
          title: front.signatureTitle ?? '',
          url: front.signatureUrl ?? '',
          contact: front.signatureContact ?? senderEmail ?? '',
        });
        html = fillTemplate(await getTemplate(templateName), {
          subject,
          date: front.date ?? today(),
          content: bodyHtml,
          signatureBlock,
        });
      } catch (error) {
        const standardizedError = standardizeError(error, ERROR_TYPES.RENDER_ERROR, '模板渲染失败');
        return {
          rel,
          status: 'error',
          error: standardizedError.message,
          code: standardizedError.code,
          details: standardizedError.details
        };
      }
    }
    
    // 预览模式
    if (preview) {
      return { rel, status: 'preview', html, templateId, to, bcc, template: templateName };
    }
    
    // 验证必需字段
    if (!senderEmail) {
      return {
        rel,
        status: 'error',
        error: '缺少发件邮箱：请在 front matter 写 from:',
        code: ERROR_TYPES.MISSING_SENDER
      };
    }
    
    if (!to.length) {
      return {
        rel,
        status: 'error',
        error: '缺少收件人：请写 to: / recipientsFile:，或用 --to 指定',
        code: ERROR_TYPES.MISSING_RECIPIENTS
      };
    }
    
    // 构建 payload
    const attachments = await resolveAttachments(front.attachments);
    const headers = front.headers && typeof front.headers === 'object' ? front.headers : undefined;
    const payload = {
      from: buildFromHeader(senderEmail, fromName),
      to,
      cc: toArray(front.cc),
      bcc, // collectRecipients 已合并 front.bcc 与 recipientsFile（此处不能用 toArray(front.bcc)，否则列表文件收件人丢失）
      replyTo: toArray(front.replyTo),
      subject,
      scheduledAt: front.scheduledAt,
      tags: normalizeTags(front.tags),
    };
    
    if (attachments) payload.attachments = attachments;
    if (headers) payload.headers = headers;
    if (templateId) payload.template = { id: templateId, variables };
    else payload.html = html;
    
    return {
      rel,
      status: 'ok',
      payload,
      to,
      subject,
      template: templateId ? `template:${templateId}` : templateName,
      idempotencyKey,
      hasAttachments: !!attachments,
    };
    
  } catch (error) {
    const standardizedError = standardizeError(error, ERROR_TYPES.UNKNOWN_ERROR, '邮件构建失败');
    return {
      rel,
      status: 'error',
      error: standardizedError.message,
      code: standardizedError.code,
      details: standardizedError.details
    };
  }
}