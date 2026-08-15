#!/usr/bin/env node
/**
 * send-email —— 用 Markdown 通过 Resend 发送个人邮件
 *
 * 发送策略（默认「逐一发送」）:
 *   收件人列表中的每个人都会单独收到一封邮件，to 字段只包含他自己，
 *   互相看不到彼此。如需一封邮件群发所有人（收件人互见），
 *   在 front matter 写 group: true，或命令行加 --group。
 *
 * 用法:
 *   node bin/send-email.js                          # 批量发送 content/ 下所有 .md
 *   node bin/send-email.js content/reply.md         # 发送单个
 *   node bin/send-email.js a.md b.md                # 发送多个指定文件
 *   node bin/send-email.js --preview [文件...]       # 只渲染不发送
 *   node bin/send-email.js --group [文件...]         # 群发（收件人互见）
 *   node bin/send-email.js --to you@example.com     # 覆盖所有邮件的收件人（测试用）
 *   node bin/send-email.js --templates              # 列出可用模板
 *
 * 配置:  全部写在 Markdown front matter 中（详见 docs/front-matter.md）
 * 例外:  RESEND_API_KEY 只能通过 .env 配置
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { ROOT, CONTENT_DIR, loadEnv, parseArgs, printHelp } from '../lib/config.js';
import { parseMarkdown, renderMarkdown } from '../lib/markdown.js';
import { listTemplates, getTemplate, fillTemplate, buildSignatureBlock } from '../lib/template.js';
import { collectRecipients, toArray } from '../lib/recipients.js';
import { normalizeTags, buildFromHeader, sendEmails } from '../lib/mailer.js';

loadEnv();
const { preview, group, help, templates, cliTo, positional } = parseArgs(process.argv.slice(2));

if (help) {
  printHelp();
  process.exit(0);
}

// ---------- 工具 ----------
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

async function collectMdFiles(files) {
  const mdArgs = files.filter((f) => /\.(md|markdown)$/.test(f));
  if (mdArgs.length) return mdArgs.map((f) => path.resolve(ROOT, f));
  try {
    const entries = await fs.readdir(CONTENT_DIR);
    return entries.filter((f) => f.endsWith('.md')).map((f) => path.join(CONTENT_DIR, f));
  } catch {
    return [];
  }
}

// ---------- 发送单封 ----------
async function sendOne(mdFile, opts) {
  const rel = path.relative(ROOT, mdFile);

  // 1. 解析 front matter 与正文
  const { data: front, content } = parseMarkdown(await fs.readFile(mdFile, 'utf-8'));

  // send 开关：false 时发送模式跳过，预览模式仍渲染
  if (front.send === false && !opts.preview) {
    return { rel, status: 'skipped', reason: 'send: false' };
  }

  const bodyHtml = await renderMarkdown(content);

  // 2. 配置
  const subject = front.subject ?? front.title ?? '无主题';
  const fromName = front.fromName ?? '发件人';
  const senderEmail = front.from;
  const templateName = front.template ?? 'personal';
  const groupSend = opts.group || front.group === true;

  // 3. 收件人（--to 覆盖，否则 to 与 recipientsFile 合并去重）
  const to = await collectRecipients(front, opts.cliTo);

  // 4. 渲染模板
  const signatureBlock = buildSignatureBlock({
    name: front.signatureName ?? fromName,
    title: front.signatureTitle ?? '',
    url: front.signatureUrl ?? '',
    contact: front.signatureContact ?? senderEmail ?? '',
  });
  const html = fillTemplate(await getTemplate(templateName), {
    subject,
    date: front.date ?? today(),
    content: bodyHtml,
    signatureBlock,
  });

  // 5. 预览模式
  if (opts.preview) {
    const out = path.join(ROOT, `preview-${path.basename(mdFile, path.extname(mdFile))}.html`);
    await fs.writeFile(out, html, 'utf-8');
    return { rel, status: 'preview', out: path.relative(ROOT, out), to, template: templateName, group: groupSend };
  }

  // 6. 校验
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey || apiKey.startsWith('re_xxx')) {
    throw new Error('RESEND_API_KEY 无效：请在 .env 中填入真实值');
  }
  if (!senderEmail) throw new Error('缺少发件邮箱：请在 front matter 写 from:');
  if (!to.length) throw new Error('缺少收件人：请写 to: / recipientsFile:，或用 --to 指定');

  // 7. 发送（默认逐一，group 时群发）
  const { sent, failed } = await sendEmails(
    apiKey,
    {
      from: buildFromHeader(senderEmail, fromName),
      to,
      cc: toArray(front.cc),
      bcc: toArray(front.bcc),
      replyTo: toArray(front.replyTo),
      subject,
      html,
      scheduledAt: front.scheduledAt,
      tags: normalizeTags(front.tags),
    },
    groupSend
  );

  return { rel, status: 'ok', sent, failed, to, subject, template: templateName, group: groupSend };
}

// ---------- 主流程 ----------
async function main() {
  if (templates) {
    const names = await listTemplates();
    console.log('可用模板:');
    names.forEach((n) => console.log(`  - ${n}`));
    console.log('\nfront matter 用 template: <名称> 选择，默认 personal');
    return;
  }

  const mdFiles = await collectMdFiles(positional);
  if (!mdFiles.length) {
    console.error('[ERROR] 未找到任何 Markdown 文件。请在 content/ 下创建 .md，或指定文件路径。');
    process.exit(1);
  }

  console.log(`\n[${preview ? 'PREVIEW' : 'SEND'}] 共 ${mdFiles.length} 封邮件（默认逐一发送）\n`);

  let okCount = 0;
  let errCount = 0;

  for (const f of mdFiles) {
    const rel = path.relative(ROOT, f);
    try {
      const r = await sendOne(f, { preview, cliTo, group });
      if (r.status === 'skipped') {
        console.log(`[SKIP] ${rel} 已跳过（${r.reason}）`);
      } else if (r.status === 'preview') {
        console.log(`[PREVIEW] ${rel} [${r.template}] → ${r.out}  收件人(${r.to.length})${r.group ? ' [群发]' : ''}`);
      } else if (r.status === 'ok') {
        okCount++;
        const mode = r.group ? '群发' : '逐一发送';
        console.log(`[OK] ${rel} [${r.template}] ${mode}`);
        console.log(`  成功 ${r.sent.length} 封${r.failed.length ? ` / 失败 ${r.failed.length} 封` : ''}`);
        if (r.sent.length) console.log(`  成功: ${r.sent.map((s) => `${s.to}(${s.id.slice(0, 8)})`).join('  ')}`);
        r.failed.forEach((x) => console.log(`  [ERROR] ${x.to}: ${x.error.message || JSON.stringify(x.error)}`));
      }
    } catch (err) {
      errCount++;
      console.log(`[ERROR] ${rel}: ${err.message}`);
    }
  }

  console.log(`\n===== 汇总 =====`);
  console.log(`邮件文件: ${mdFiles.length}  成功: ${okCount}  失败: ${errCount}`);
}

main().catch((err) => {
  console.error('[ERROR]', err.message);
  process.exit(1);
});
