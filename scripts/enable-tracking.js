#!/usr/bin/env node
/**
 * 开启 / 查看域名追踪（打开追踪 openTracking、点击追踪 clickTracking）
 *
 * 追踪是域名级配置：配置一次后，该域名发出的所有邮件自动生效，
 * 被追踪的链接将使用你的自定义追踪子域名（如 email.example.com）。
 *
 * 用法:
 *   node scripts/enable-tracking.js --list                    # 列出所有域名及追踪状态
 *   node scripts/enable-tracking.js <域名ID> --click          # 开启点击追踪
 *   node scripts/enable-tracking.js <域名ID> --open           # 开启打开追踪
 *   node scripts/enable-tracking.js <域名ID> --click --open --subdomain email   # 同时开启 + 指定追踪子域名
 *
 * 参考官方文档: https://resend.com/docs/api-reference/domains/update-domain
 */
import dotenv from 'dotenv';
import fsSync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resend } from 'resend';
import { isValidApiKey } from '../lib/mailer.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ENV_PATH = path.join(ROOT, '.env');

if (!fsSync.existsSync(ENV_PATH)) {
  console.error('[ERROR] 未找到 .env 文件，请先配置 RESEND_API_KEY');
  process.exit(1);
}
dotenv.config({ path: ENV_PATH });

const apiKey = process.env.RESEND_API_KEY;
if (!isValidApiKey(apiKey) || /^re_x+$/.test(apiKey)) {
  console.error('[ERROR] RESEND_API_KEY 无效：请在 .env 中填入真实值（以 re_ 开头）');
  process.exit(1);
}

const resend = new Resend(apiKey);
const args = process.argv.slice(2);

// ---------- 列出域名 ----------
if (args.includes('--list')) {
  const { data, error } = await resend.domains.list();
  if (error) {
    console.error('[ERROR]', JSON.stringify(error));
    process.exit(1);
  }
  console.log('域名列表:');
  // 注意：domains.list() 返回 { data: [...], object, has_more }，需取 data.data
  for (const d of data.data) {
    console.log(`  ${d.id}  ${d.name}  状态: ${d.status}  打开追踪: ${d.open_tracking ? '开' : '关'}  点击追踪: ${d.click_tracking ? '开' : '关'}${d.tracking_subdomain ? `  追踪子域名: ${d.tracking_subdomain}` : ''}`);
  }
  console.log('\n开启追踪: node scripts/enable-tracking.js <域名ID> --click --open --subdomain <名称>');
  console.log('关闭追踪: node scripts/enable-tracking.js <域名ID> --click=false --open=false');
  process.exit(0);
}

// ---------- 解析布尔开关（--open / --click，支持 =false 关闭） ----------
function parseBoolFlag(args, name) {
  const idx = args.indexOf(`--${name}`);
  if (idx === -1) return undefined;
  const next = args[idx + 1];
  if (next === 'true' || next === 'false') return next === 'true';
  return true; // 裸 --open 视为 true
}

// ---------- 更新域名追踪 ----------
const domainId = args.find((a) => !a.startsWith('-'));
if (!domainId) {
  console.error('[ERROR] 请提供域名 ID，或用 --list 查看域名列表');
  process.exit(1);
}

const update = { id: domainId };
const openTracking = parseBoolFlag(args, 'open');
const clickTracking = parseBoolFlag(args, 'click');
if (openTracking !== undefined) update.openTracking = openTracking;
if (clickTracking !== undefined) update.clickTracking = clickTracking;
const subIdx = args.indexOf('--subdomain');
if (subIdx !== -1) {
  const sub = args[subIdx + 1];
  if (!sub || sub.startsWith('-')) {
    console.error('[ERROR] --subdomain 后需要跟子域名名称（如 --subdomain email）');
    process.exit(1);
  }
  update.trackingSubdomain = sub;
}

if (openTracking === undefined && clickTracking === undefined) {
  console.error('[ERROR] 请至少指定 --open 或 --click 之一（可加 =false 关闭）');
  process.exit(1);
}

const { data, error } = await resend.domains.update(update);
if (error) {
  console.error('[ERROR] 更新失败:', JSON.stringify(error));
  process.exit(1);
}

console.log('追踪配置已更新:');
console.log(`  域名 ID: ${data.id}`);
console.log(`  打开追踪: ${openTracking === undefined ? '未修改' : (openTracking ? '已开启' : '已关闭')}`);
console.log(`  点击追踪: ${clickTracking === undefined ? '未修改' : (clickTracking ? '已开启' : '已关闭')}`);
if (update.trackingSubdomain) console.log(`  追踪子域名: ${update.trackingSubdomain}`);
console.log('\n注意: 自定义追踪子域名需已验证 DNS 记录（CNAME，可能还需 CAA）。');
console.log('启用后，邮件中的链接将使用你的追踪子域名。');
