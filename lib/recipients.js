/**
 * recipients.js —— 收件人处理（数组化、列表文件、合并去重）
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT } from './config.js';

/** 单个邮箱 / 逗号分隔字符串 / 数组 统一转为数组 */
export function toArray(value) {
  if (!value) return [];
  return Array.isArray(value) ? value : String(value).split(/[,，\s]+/).filter(Boolean);
}

/** 读取收件人列表文件（每行一个邮箱，支持 # 注释与逗号分隔） */
export async function readRecipientsFile(relPath) {
  const full = path.resolve(ROOT, relPath);
  // 路径穿越防护：列表文件必须位于项目根目录内
  if (full !== ROOT && !full.startsWith(ROOT + path.sep)) {
    throw new Error(`收件人列表文件路径越界：${relPath}`);
  }
  const txt = await fs.readFile(full, 'utf-8');
  return txt
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .flatMap((l) => l.split(/[,，\s]+/))
    .filter(Boolean);
}

/**
 * 收集收件人（遵循标准邮件头）
 * - to：明发（--to 覆盖优先，否则 front matter 的 to）
 * - bcc：密送（front matter 的 bcc + recipientsFile 列表文件，合并去重）
 * @param {object} front front matter 配置
 * @param {string|null} cliTo 命令行 --to 覆盖值
 * @returns {Promise<{to: string[], bcc: string[]}>}
 */
export async function collectRecipients(front, cliTo) {
  const to = cliTo ? toArray(cliTo) : toArray(front.to);
  const bccSet = new Set(toArray(front.bcc));
  if (front.recipientsFile) {
    (await readRecipientsFile(front.recipientsFile)).forEach((x) => bccSet.add(x));
  }
  return { to, bcc: [...bccSet] };
}
