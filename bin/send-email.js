#!/usr/bin/env node
/**
 * send-email —— 用 Markdown 通过 Resend 发送邮件（命令行）
 *
 * 收件人字段遵循标准邮件头：
 *   to    明发：主要收件人，互相可见
 *   cc    抄送：知会某人，互相可见
 *   bcc   密送：秘密抄送，互不可见（专业群发方式）
 *
 * 用法见 --help。配置全部写在 Markdown front matter 中（详见 docs/front-matter.md），
 * 唯一例外：RESEND_API_KEY 只能通过 .env 配置。
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { ROOT, CONTENT_DIR, loadEnv, parseArgs, printHelp } from '../lib/config.js';
import { listTemplates } from '../lib/template.js';
import { sendEmail, sendBatch, isValidApiKey } from '../lib/mailer.js';
import { buildEmail } from '../lib/builder.js';
import { Resend } from 'resend';

loadEnv();
const { preview, help, templates, batch, metrics, cancelId, statusId, metricsStart, metricsEnd, cliTo, positional } = parseArgs(process.argv.slice(2));

if (help) {
  printHelp();
  process.exit(0);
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

// ---------- 单封发送（标准 to/cc/bcc 字段） ----------
async function sendOne(mdFile, opts) {
  const raw = await fs.readFile(mdFile, 'utf-8');
  const built = await buildEmail(raw, { ...opts, rel: path.relative(ROOT, mdFile) });
  if (built.status !== 'ok') return built;
  const { data, error } = await sendEmail(process.env.RESEND_API_KEY, built.payload, built.idempotencyKey);
  if (error) {
    return {
      ...built, status: 'error',
      statusCode: error.statusCode ?? null,
      errorName: error.name ?? 'unknown',
      errorMessage: error.message ?? JSON.stringify(error),
    };
  }
  return { ...built, status: 'ok', id: data.id, idempotencyKey: built.idempotencyKey };
}

// ---------- 批量发送（官方 POST /emails/batch，一次调用发多封独立邮件） ----------
async function runBatch(mdFiles, opts) {
  const payloads = [];
  const skipped = [];
  for (const f of mdFiles) {
    const built = await buildEmail(await fs.readFile(f, 'utf-8'), { ...opts, rel: path.relative(ROOT, f) });
    if (built.status !== 'ok') {
      skipped.push(built);
      continue;
    }
    if (built.hasAttachments) {
      skipped.push({ rel: built.rel, status: 'skipped', reason: '批量发送不支持附件' });
      continue;
    }
    const p = {
      from: built.payload.from,
      to: built.payload.to,
      subject: built.payload.subject,
    };
    if (built.payload.cc?.length) p.cc = built.payload.cc;
    if (built.payload.bcc?.length) p.bcc = built.payload.bcc;
    if (built.payload.replyTo?.length) p.replyTo = built.payload.replyTo;
    if (built.payload.scheduledAt) p.scheduledAt = built.payload.scheduledAt;
    if (built.payload.html) p.html = built.payload.html;
    if (built.payload.template) p.template = built.payload.template;
    if (built.payload.headers) p.headers = built.payload.headers;
    if (built.payload.tags) p.tags = built.payload.tags;
    payloads.push({ ...p, _rel: built.rel, _subject: built.subject });
  }

  for (const s of skipped) {
    console.log(`[SKIP] ${s.rel} ${s.status === 'skipped' ? `已跳过（${s.reason}）` : `配置错误: ${s.error}`}`);
  }
  if (!payloads.length) {
    console.log('\n没有可批量发送的邮件');
    return;
  }
  if (payloads.length > 100) {
    console.error(`[ERROR] 批量发送单次最多 100 封，当前 ${payloads.length} 封。请分批发送。`);
    process.exit(1);
  }

  const batchKey = `batch/${createHash('sha256').update(payloads.map((p) => JSON.stringify(p)).join('|')).digest('hex').slice(0, 24)}`;
  const { ids, error } = await sendBatch(process.env.RESEND_API_KEY, payloads.map(({ _rel, _subject, ...p }) => p), batchKey);
  if (error) {
    console.error('[ERROR] 批量发送失败:', JSON.stringify(error));
    process.exit(1);
  }
  console.log(`\n[BATCH] 成功发送 ${ids.length} 封（单次 API 调用）`);
  ids.forEach((id, i) => {
    const p = payloads[i];
    console.log(`  [OK] ${id}  ${p._rel}  主题: ${p._subject}`);
  });
}

// ---------- 查询邮件状态 ----------
async function cmdStatus(id) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { data, error } = await resend.emails.get(id);
  if (error) {
    console.error('[ERROR] 查询失败:', JSON.stringify(error));
    process.exit(1);
  }
  console.log(`邮件 ID:   ${data.id}`);
  console.log(`主题:      ${data.subject}`);
  console.log(`收件人:    ${(data.to || []).join(', ')}`);
  console.log(`发件人:    ${data.from}`);
  console.log(`最后事件:  ${data.last_event}`);
  console.log(`创建时间:  ${data.created_at}`);
  if (data.scheduled_at) console.log(`计划发送:  ${data.scheduled_at}`);
  if (data.tags?.length) console.log(`标签:      ${data.tags.map((t) => `${t.name}:${t.value}`).join(', ')}`);
}

// ---------- 取消定时邮件 ----------
async function cmdCancel(id) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  const { data, error } = await resend.emails.cancel(id);
  if (error) {
    console.error('[ERROR] 取消失败:', JSON.stringify(error));
    process.exit(1);
  }
  console.log(`已取消定时邮件: ${data.id}`);
}

// ---------- 发送统计（beta） ----------
async function cmdMetrics(start, end) {
  const url = new URL('https://api.resend.com/emails/metrics');
  if (start) url.searchParams.set('start_date', start);
  if (end) url.searchParams.set('end_date', end);
  url.searchParams.set('metrics', 'sent,delivered,opened,clicked,bounced,delivery_rate,open_rate,click_rate');

  const resp = await fetch(url, {
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
  });
  const data = await resp.json();
  if (!resp.ok) {
    console.error('[ERROR] 获取统计失败:', resp.status, JSON.stringify(data));
    console.error('说明: Metrics 为 Resend 私有测试功能（beta），仅部分账号有权限。');
    process.exit(1);
  }
  const t = data.totals ?? {};
  console.log(`统计区间: ${data.start_date} → ${data.end_date}`);
  console.log('====================');
  console.log(`  发送数: ${t.sent ?? '-'}`);
  console.log(`  送达数: ${t.delivered ?? '-'}`);
  console.log(`  打开数: ${t.opened ?? '-'}`);
  console.log(`  点击数: ${t.clicked ?? '-'}`);
  console.log(`  退信数: ${t.bounced ?? '-'}`);
  console.log(`  送达率: ${t.delivery_rate ?? '-'}%`);
  console.log(`  打开率: ${t.open_rate ?? '-'}%`);
  console.log(`  点击率: ${t.click_rate ?? '-'}%`);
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

  // 预览模式（不需要 API key）
  if (preview) {
    if (!mdFiles.length) {
      console.error('[ERROR] 未找到任何 Markdown 文件。请在 content/ 下创建 .md，或指定文件路径。');
      process.exit(1);
    }
    console.log(`\n[PREVIEW] 共 ${mdFiles.length} 封邮件\n`);
    for (const f of mdFiles) {
      const rel = path.relative(ROOT, f);
      try {
        const r = await buildEmail(await fs.readFile(f, 'utf-8'), { cliTo, preview: true, autoKey: false, rel });
        if (r.status === 'skipped') {
          console.log(`[SKIP] ${rel} 已跳过（${r.reason}）`);
        } else if (r.status === 'preview') {
          if (r.templateId) {
            console.log(`[PREVIEW] ${rel} [${r.template}]  明发(${r.to.length}) 密送(${r.bcc?.length || 0})`);
            console.log(`  托管模板 "${r.templateId}" 无法本地预览，请在 Resend Dashboard 查看`);
          } else {
            const out = path.join(ROOT, `preview-${path.basename(f, path.extname(f))}.html`);
            await fs.writeFile(out, r.html, 'utf-8');
            console.log(`[PREVIEW] ${rel} [${r.template}] → ${path.relative(ROOT, out)}  明发(${r.to.length}) 密送(${r.bcc?.length || 0})`);
          }
        }
      } catch (err) {
        console.log(`[ERROR] ${rel}: ${err.message}`);
      }
    }
    return;
  }

  // 以下命令需要真实 API key
  const apiKey = process.env.RESEND_API_KEY;
  if (!isValidApiKey(apiKey) || /^re_x+$/.test(apiKey)) {
    console.error('[ERROR] RESEND_API_KEY 无效：请在 .env 中填入真实值（以 re_ 开头）');
    process.exit(1);
  }

  if (statusId) {
    await cmdStatus(statusId);
    return;
  }
  if (cancelId) {
    await cmdCancel(cancelId);
    return;
  }
  if (metrics) {
    await cmdMetrics(metricsStart, metricsEnd);
    return;
  }

  if (!mdFiles.length) {
    console.error('[ERROR] 未找到任何 Markdown 文件。请在 content/ 下创建 .md，或指定文件路径。');
    process.exit(1);
  }

  if (batch) {
    await runBatch(mdFiles, { cliTo, preview: false, autoKey: true });
    return;
  }

  // 单封发送
  console.log(`\n[SEND] 共 ${mdFiles.length} 封邮件\n`);
  let okCount = 0;
  let errCount = 0;
  for (const f of mdFiles) {
    const rel = path.relative(ROOT, f);
    try {
      const r = await sendOne(f, { cliTo, preview: false, autoKey: true });
      if (r.status === 'skipped') {
        console.log(`[SKIP] ${rel} 已跳过（${r.reason}）`);
      } else if (r.status === 'error') {
        errCount++;
        console.log(`[ERROR] ${rel}`);
        console.log(`  状态码: ${r.statusCode ?? 'N/A'}  错误: ${r.errorName ?? ''}${r.errorMessage ? ' - ' + r.errorMessage : ''}`);
      } else if (r.status === 'ok') {
        okCount++;
        console.log(`[OK] ${rel} [${r.template}]`);
        console.log(`  邮件ID: ${r.id}`);
        console.log(`  主题: ${r.subject}`);
        console.log(`  明发(${r.to.length}): ${r.to.join(', ') || '-'}`);
        console.log(`  密送(${r.bcc?.length || 0})${r.idempotencyKey ? `  幂等key: ${r.idempotencyKey}` : ''}`);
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
