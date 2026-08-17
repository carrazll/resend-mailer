/**
 * template.js —— 模板管理（列表、读取缓存、占位符填充、署名块）
 */
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import { TEMPLATES_DIR } from './config.js';

/** 列出所有可用模板名（去掉 .html 后缀） */
export async function listTemplates() {
  const entries = await fs.readdir(TEMPLATES_DIR);
  return entries.filter((f) => f.endsWith('.html')).map((f) => f.replace(/\.html$/, ''));
}

// 模板缓存，避免批量发送时重复读盘
const templateCache = new Map();
export async function getTemplate(name) {
  if (!templateCache.has(name)) {
    const p = path.join(TEMPLATES_DIR, `${name}.html`);
    if (!fsSync.existsSync(p)) {
      throw new Error(`模板 "${name}" 不存在。可用模板: ${(await listTemplates()).join(', ')}`);
    }
    templateCache.set(name, await fs.readFile(p, 'utf-8'));
  }
  return templateCache.get(name);
}

/** HTML 转义（用于纯文本字段插入模板，防止破坏结构或属性注入） */
export function htmlEscape(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** 用 vars 替换模板中的 {{占位符}}（subject/date 等纯文本字段自动转义） */
export function fillTemplate(template, vars) {
  return template.replace(/\{\{(\w+)\}\}/g, (m, key) => {
    if (!(key in vars)) return m;
    // content 与 signatureBlock 为已生成的 HTML，其余视为纯文本转义
    return key === 'content' || key === 'signatureBlock' ? vars[key] : htmlEscape(vars[key]);
  });
}

/** 生成署名区 HTML（名字 / 头衔 / 网站 / 联系方式） */
export function buildSignatureBlock(cfg) {
  const parts = [];
  if (cfg.name) parts.push(`<div style="font-size:15px;font-weight:700;color:#1f2328;">${htmlEscape(cfg.name)}</div>`);
  if (cfg.title) parts.push(`<div style="margin-top:4px;font-size:13px;color:#6b7280;">${htmlEscape(cfg.title)}</div>`);
  const links = [];
  if (cfg.url) links.push(`<a href="${htmlEscape(cfg.url)}" style="color:#6b7280;text-decoration:none;">${htmlEscape(cfg.url.replace(/^https?:\/\//, ''))}</a>`);
  if (cfg.contact) links.push(`<a href="mailto:${htmlEscape(cfg.contact)}" style="color:#6b7280;text-decoration:none;">${htmlEscape(cfg.contact)}</a>`);
  if (links.length) parts.push(`<div style="margin-top:8px;font-size:13px;">${links.join(' &nbsp;·&nbsp; ')}</div>`);
  return parts.join('');
}
