/**
 * mailer.js —— 邮件发送（构造 from、规范化 tags、逐一/群发）
 */
import { Resend } from 'resend';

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
 * 发送邮件
 * @param {string} apiKey Resend API Key
 * @param {object} payload 邮件参数（from/to/cc/bcc/replyTo/subject/html/scheduledAt/tags）
 * @param {boolean} groupSend true=群发（一封邮件所有收件人互见）；false=逐一发送
 * @returns {Promise<{sent:Array, failed:Array}>}
 */
export async function sendEmails(apiKey, payload, groupSend) {
  const resend = new Resend(apiKey);
  const { to, ...rest } = payload;
  const groups = groupSend ? [to] : to.map((x) => [x]);

  const sent = [];
  const failed = [];
  for (const g of groups) {
    const { data, error } = await resend.emails.send({ ...rest, to: g });
    if (error) failed.push({ to: g[0], error });
    else sent.push({ to: g[0], id: data.id });
  }
  return { sent, failed };
}
