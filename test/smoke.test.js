/**
 * 核心逻辑冒烟测试（node:test，无需网络/API Key）
 * 运行：pnpm test  或  node --test test/
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEmail } from '../lib/builder.js';
import { isValidApiKey } from '../lib/mailer.js';
import { fillTemplate, buildSignatureBlock, htmlEscape } from '../lib/template.js';
import { parseMarkdown } from '../lib/markdown.js';
import { collectRecipients, toArray } from '../lib/recipients.js';

const SAMPLE = `---
to: user@example.com
recipientsFile: recipients.txt
bcc: extra@example.com
from: you@example.com
fromName: 测试
subject: 测试邮件 <script>alert(1)</script>
template: personal
key: test/001
---
# 标题

正文内容
`;

test('parseMarkdown 拆分 front matter 与正文', () => {
  const { data, content } = parseMarkdown(SAMPLE);
  assert.equal(data.subject.includes('<script>'), true);
  assert.equal(data.to, 'user@example.com');
  assert.equal(content.includes('# 标题'), true);
});

test('buildEmail 构造 payload：字段完整、bcc 合并、幂等 key', async () => {
  const r = await buildEmail(SAMPLE, { autoKey: true });
  assert.equal(r.status, 'ok');
  assert.equal(r.payload.to[0], 'user@example.com');
  // bcc 合并 recipients.txt 与显式 bcc
  assert.equal(r.payload.bcc.includes('extra@example.com'), true);
  assert.equal(r.payload.bcc.includes('user1@example.com'), true);
  assert.equal(r.idempotencyKey, 'test/001');
  assert.equal(r.payload.replyTo.length, 0);
  assert.equal(r.hasAttachments, false);
});

test('buildEmail 自动幂等 key 基于内容哈希', async () => {
  const r = await buildEmail(SAMPLE.replace('test/001', ''), { autoKey: true });
  assert.match(r.idempotencyKey, /^auto\/[0-9a-f]{24}$/);
});

test('buildEmail 缺少发件人返回错误', async () => {
  const r = await buildEmail('---\nto: a@b.com\nsubject: t\n---\nhi', {});
  assert.equal(r.status, 'error');
  assert.equal(r.code, 'MISSING_SENDER');
});

test('buildEmail send:false 时跳过', async () => {
  const r = await buildEmail('---\nto: a@b.com\nfrom: x@y.com\nsubject: t\nsend: false\n---\nhi', {});
  assert.equal(r.status, 'skipped');
});

test('isValidApiKey 格式校验（含连字符/下划线）', () => {
  assert.equal(isValidApiKey('re_JA7ZA-abc123'), true);
  assert.equal(isValidApiKey('re_abc_1234'), true);
  assert.equal(isValidApiKey('re_xxx'), false);
  assert.equal(isValidApiKey('abc123'), false);
  assert.equal(isValidApiKey(undefined), false);
});

test('fillTemplate 转义纯文本、保留 HTML 字段', () => {
  const html = fillTemplate('<p>{{subject}}</p>{{content}}', {
    subject: '<b>hi</b> & "q"',
    content: '<strong>内容</strong>',
  });
  assert.equal(html, '<p>&lt;b&gt;hi&lt;/b&gt; &amp; &quot;q&quot;</p><strong>内容</strong>');
});

test('buildSignatureBlock 转义属性与文本', () => {
  const block = buildSignatureBlock({
    name: '张三',
    url: 'https://x.com/" onmouseover="alert(1)',
    contact: 'a@b.com',
  });
  assert.equal(block.includes('&quot; onmouseover=&quot;'), true);
  assert.equal(block.includes('mailto:a@b.com'), true);
});

test('htmlEscape 基础转义', () => {
  assert.equal(htmlEscape(`<a href="x">&'`), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
});

test('toArray 与 collectRecipients 收件人合并', () => {
  assert.deepEqual(toArray('a@x.com, b@y.com'), ['a@x.com', 'b@y.com']);
  assert.deepEqual(toArray(''), []);
});

test('readRecipientsFile 路径穿越防护', async () => {
  const { readRecipientsFile } = await import('../lib/recipients.js');
  await assert.rejects(() => readRecipientsFile('../etc/passwd'), /越界/);
});
