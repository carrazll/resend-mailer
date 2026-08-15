/**
 * config.js —— 路径常量、环境变量加载、命令行参数解析
 */
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

// ---------- 路径常量 ----------
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TEMPLATES_DIR = path.join(ROOT, 'assets', 'templates');
export const CONTENT_DIR = path.join(ROOT, 'content');
export const ENV_PATH = path.join(ROOT, '.env');

// ---------- 环境变量（仅 RESEND_API_KEY） ----------
export function loadEnv() {
  if (!fsSync.existsSync(ENV_PATH)) {
    console.error('[ERROR] 未找到 .env 文件。请在项目根目录创建 .env，并填入 RESEND_API_KEY=re_xxxx');
    process.exit(1);
  }
  dotenv.config({ path: ENV_PATH });
}

// ---------- 命令行参数解析 ----------
export function parseArgs(argv) {
  const flags = {
    preview: argv.includes('--preview'),
    group: argv.includes('--group'),
    help: argv.includes('-h') || argv.includes('--help'),
    templates: argv.includes('--templates'),
  };
  let cliTo = null;
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--to') cliTo = argv[++i];
    else if (!argv[i].startsWith('-')) positional.push(argv[i]);
  }
  return { ...flags, cliTo, positional };
}

export function printHelp() {
  console.log(`
send-email —— 用 Markdown 通过 Resend 发送个人邮件

用法:
  node bin/send-email.js                         批量发送 content/ 下所有 .md（默认逐一发送）
  node bin/send-email.js content/reply.md        发送单个
  node bin/send-email.js a.md b.md               发送多个指定文件
  node bin/send-email.js --preview [文件...]      只渲染不发送
  node bin/send-email.js --group [文件...]        群发（收件人互相可见）
  node bin/send-email.js --to you@example.com    覆盖所有邮件的收件人
  node bin/send-email.js --templates             列出可用模板
  node bin/send-email.js -h, --help              帮助

默认「逐一发送」：每个收件人单独一封、互不可见；需群发时加 --group 或 front matter 写 group: true
配置全部写在 Markdown front matter 中，详见 docs/front-matter.md
唯一例外：RESEND_API_KEY 只能通过 .env 配置
`);
}
