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

/** 用 vars 替换模板中的 {{占位符}} */
export function fillTemplate(template, vars) {
  return template.replace(/\{\{(\w+)\}\}/g, (m, key) => (key in vars ? vars[key] : m));
}

/** 生成署名区 HTML（名字 / 头衔 / 网站 / 联系方式） */
export function buildSignatureBlock(cfg) {
  const parts = [];
  if (cfg.name) parts.push(`<div style="font-size:15px;font-weight:700;color:#1f2328;">${cfg.name}</div>`);
  if (cfg.title) parts.push(`<div style="margin-top:4px;font-size:13px;color:#6b7280;">${cfg.title}</div>`);
  const links = [];
  if (cfg.url) links.push(`<a href="${cfg.url}" style="color:#6b7280;text-decoration:none;">${cfg.url.replace(/^https?:\/\//, '')}</a>`);
  if (cfg.contact) links.push(`<a href="mailto:${cfg.contact}" style="color:#6b7280;text-decoration:none;">${cfg.contact}</a>`);
  if (links.length) parts.push(`<div style="margin-top:8px;font-size:13px;">${links.join(' &nbsp;·&nbsp; ')}</div>`);
  return parts.join('');
}
