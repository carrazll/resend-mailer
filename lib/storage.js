/**
 * storage.js —— 邮件文件读写（content 目录）
 * 供 CLI 与 Web 服务共用
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { CONTENT_DIR } from './config.js';

export async function listEmailFiles() {
  try {
    const entries = await fs.readdir(CONTENT_DIR);
    return entries.filter((f) => f.endsWith('.md'));
  } catch {
    return [];
  }
}

export async function readEmail(name) {
  return fs.readFile(path.join(CONTENT_DIR, path.basename(name)), 'utf-8');
}

export async function writeEmail(name, content) {
  const safe = path.basename(name);
  if (!safe.endsWith('.md')) throw new Error('文件名必须以 .md 结尾');
  await fs.writeFile(path.join(CONTENT_DIR, safe), content, 'utf-8');
}

export async function deleteEmail(name) {
  await fs.unlink(path.join(CONTENT_DIR, path.basename(name)));
}
