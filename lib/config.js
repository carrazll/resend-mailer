/**
 * config.js —— 路径常量、环境变量加载、命令行参数解析
 */
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { isValidApiKey } from './mailer.js';

// ---------- 路径常量 ----------
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const TEMPLATES_DIR = path.join(ROOT, 'assets', 'templates');
export const CONTENT_DIR = path.join(ROOT, 'content');
export const ENV_PATH = path.join(ROOT, '.env');

// ---------- 环境变量 ----------
export function loadEnv() {
  if (!fsSync.existsSync(ENV_PATH)) {
    console.error('[ERROR] 未找到 .env 文件。请在项目根目录创建 .env，并填入 RESEND_API_KEY=re_xxxx');
    process.exit(1);
  }
  // 手动读取并解析（去 BOM），不覆盖已存在的环境变量（保持 dotenv 默认行为，命令行 LOCAL_MODE 优先）
  const parsed = dotenv.parse(fsSync.readFileSync(ENV_PATH, 'utf-8').replace(/^\uFEFF/, ''));
  for (const [k, v] of Object.entries(parsed)) {
    if (process.env[k] === undefined) process.env[k] = v;
  }
  
  // RESEND_API_KEY 兜底：.env 是它的权威来源。
  // 若当前进程值缺失或格式非法（例如 Shell/IDE 里残留了无效的环境变量，dotenv 默认不覆盖），
  // 则用 .env 中解析出的值覆盖；同时对值做 trim / 剥引号清理。
  // 注意：仅当 .env 提供的是真实 key（非 re_xxx… 占位符）时才覆盖，避免把 Shell 里的有效 key 冲掉。
  const rawKey = process.env.RESEND_API_KEY;
  const envKey = typeof parsed.RESEND_API_KEY === 'string' ? parsed.RESEND_API_KEY.trim().replace(/^['"]|['"]$/g, '') : '';
  if (envKey && !/^re_x+$/.test(envKey) && (!rawKey || !isValidApiKey(rawKey))) {
    process.env.RESEND_API_KEY = envKey;
  } else if (typeof rawKey === 'string') {
    process.env.RESEND_API_KEY = rawKey.trim().replace(/^['"]|['"]$/g, '');
  }
  
  // 模式配置
  const LOCAL_MODE = process.env.LOCAL_MODE !== 'false';
  const ACCESS_TOKEN = process.env.ACCESS_TOKEN;
  
  if (!LOCAL_MODE && !ACCESS_TOKEN) {
    console.log('[INFO] 未设置 ACCESS_TOKEN，将自动生成访问令牌');
  }
}

// ---------- 命令行参数解析 ----------
export function parseArgs(argv) {
  const flags = {
    preview: argv.includes('--preview'),
    help: argv.includes('-h') || argv.includes('--help'),
    templates: argv.includes('--templates'),
    batch: argv.includes('--batch'),
    metrics: argv.includes('--metrics'),
  };
  let cliTo = null;
  let cancelId = null;
  let statusId = null;
  let metricsStart = null;
  let metricsEnd = null;
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--to') cliTo = argv[++i];
    else if (a === '--cancel') cancelId = argv[++i];
    else if (a === '--status') statusId = argv[++i];
    else if (a === '--start') metricsStart = argv[++i];
    else if (a === '--end') metricsEnd = argv[++i];
    else if (!a.startsWith('-')) positional.push(a);
  }
  return { ...flags, cliTo, cancelId, statusId, metricsStart, metricsEnd, positional };
}

export function printHelp() {
  console.log(`
send-email —— 用 Markdown 通过 Resend 发送邮件

发送:
  node bin/send-email.js [文件...]                  发送 content/ 下所有 .md（单封，标准 to/cc/bcc 字段）
  node bin/send-email.js content/reply.md           发送单个
  node bin/send-email.js --preview [文件...]         只渲染不发送
  node bin/send-email.js --batch [文件...]           批量发送（一次调用发多封独立邮件，≤100 封，不支持附件）
  node bin/send-email.js --to you@example.com       覆盖所有邮件的收件人

查询与管理:
  node bin/send-email.js --status <emailId>         查询邮件状态
  node bin/send-email.js --cancel <emailId>         取消定时邮件
  node bin/send-email.js --metrics [--start 日期] [--end 日期]   发送统计（beta，需权限）

其他:
  node bin/send-email.js --templates                列出可用模板
  node bin/send-email.js -h, --help                 帮助

收件人字段（标准邮件头）:
  to    明发：主要收件人，互相可见
  cc    抄送：知会某人，互相可见
  bcc   密送：秘密抄送，互不可见（专业群发方式，收件人放 bcc）

配置全部写在 Markdown front matter 中，详见 docs/front-matter.md
唯一例外：RESEND_API_KEY 只能通过 .env 配置
`);
}
