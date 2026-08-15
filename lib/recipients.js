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
  const txt = await fs.readFile(path.resolve(ROOT, relPath), 'utf-8');
  return txt
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .flatMap((l) => l.split(/[,，\s]+/))
    .filter(Boolean);
}

/**
 * 收集收件人：--to 覆盖优先；否则 front matter 的 to + recipientsFile 合并去重
 * @param {object} front front matter 配置
 * @param {string|null} cliTo 命令行 --to 覆盖值
 * @returns {Promise<string[]>} 去重后的收件人数组
 */
export async function collectRecipients(front, cliTo) {
  if (cliTo) return toArray(cliTo);
  const set = new Set(toArray(front.to));
  if (front.recipientsFile) {
    (await readRecipientsFile(front.recipientsFile)).forEach((x) => set.add(x));
  }
  return [...set];
}
