/**
 * server.js —— Web 服务（可视化界面后端）
 * 复用 lib/ 模块提供 REST API，静态托管 public/ 前端页面
 *
 * 启动: node server.js  或  pnpm serve
 */
import express from 'express';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadEnv } from './lib/config.js';
import { parseMarkdown } from './lib/markdown.js';
import { listTemplates } from './lib/template.js';
import { sendEmail, sendBatch, isValidApiKey, getResendInstance } from './lib/mailer.js';
import { validateFilename, sanitizeEmailContent } from './lib/validation.js';
import { buildEmail } from './lib/builder.js';
import { listEmailFiles, readEmail, writeEmail, deleteEmail } from './lib/storage.js';
import {
  generateToken,
  validateTokenComplexity,
  safeEqual,
  createSession,
  validateSession,
  destroySession,
  sessionCookie,
  isLoginBlocked,
  recordLoginFailure,
  clearLoginFailures,
} from './lib/auth.js';
import { Resend } from 'resend';

loadEnv();

// 启动诊断：打印 API Key 状态，便于确认 .env 是否生效（改 .env 后必须重启服务）
{
  const k = process.env.RESEND_API_KEY || '';
  const state = !k ? '未设置' : isValidApiKey(k) ? '已配置' : '格式无效';
  console.log(`[INFO] RESEND_API_KEY: ${state}${k ? `（${k.slice(0, 7)}…）` : ''}`);
}

const app = express();
const PORT = process.env.PORT || 3000;
const LOCAL_MODE = process.env.LOCAL_MODE !== 'false'; // 默认本地模式
// 监听地址：本地模式默认仅本机（127.0.0.1）；网络模式默认监听全部接口（0.0.0.0，局域网可访问）
// 两种模式下都可用 HOST 环境变量显式覆盖
const HOST = process.env.HOST || (LOCAL_MODE ? '127.0.0.1' : '0.0.0.0');
const ACCESS_TOKEN = process.env.ACCESS_TOKEN;       // 局域网模式访问令牌
const PUBLIC_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');

// JSON 请求体解析（登录、保存、预览、发送、追踪等接口均依赖 req.body）
app.use(express.json());

// 安全响应头
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

// ========== 网络模式令牌与运行日志 ==========
// 未设置 ACCESS_TOKEN 时自动生成（会话与限流等安全逻辑见 lib/auth.js）
let currentToken = ACCESS_TOKEN;
if (!LOCAL_MODE && !ACCESS_TOKEN) {
  currentToken = generateToken();
  console.log(`[INFO] 自动生成访问令牌: ${currentToken}`);
  console.log(`[INFO] 请在 .env 中设置 ACCESS_TOKEN=${currentToken} 以避免每次重启都变化`);
}

console.log(`[INFO] 运行模式: ${LOCAL_MODE ? '本地模式（无需登录）' : '网络模式（需要登录）'}`);
if (!LOCAL_MODE) {
  console.log(`[INFO] 访问令牌: ${currentToken}`);
}

// ========== 中间件 ==========
/**
 * Cookie 解析器
 */
function parseCookies(req) {
  const map = {};
  (req.headers.cookie || '').split(';').forEach((p) => {
    const eq = p.indexOf('=');
    if (eq > 0) {
      try {
        map[p.slice(0, eq).trim()] = decodeURIComponent(p.slice(eq + 1).trim());
      } catch {
        // 畸形 Cookie（如非法 % 编码）忽略，避免 500
      }
    }
  });
  return map;
}

/**
 * API 鉴权中间件
 * @param {object} req - Express 请求对象
 * @param {object} res - Express 响应对象
 * @param {function} next - 下一个中间件
 */
function requireAuth(req, res, next) {
  // 登录与模式探测接口无需鉴权（本中间件挂载于 /api，req.path 为相对路径）
  if (req.path === '/login' || req.path === '/mode') return next();
  
  // 本地模式无需鉴权
  if (LOCAL_MODE) return next();
  
  // 从 Cookie 获取会话 ID 并校验（会话由服务端维护，Cookie 不含访问令牌）
  const sid = parseCookies(req).sid;
  if (!sid) {
    return res.status(401).json({ 
      error: '需要登录',
      code: 'UNAUTHORIZED'
    });
  }
  
  if (validateSession(sid)) {
    return next();
  }
  
  return res.status(401).json({ 
    error: '会话已过期，请重新登录',
    code: 'SESSION_EXPIRED'
  });
}

/**
 * 错误处理中间件
 * @param {Error} err - 错误对象
 * @param {object} req - Express 请求对象
 * @param {object} res - Express 响应对象
 * @param {function} next - 下一个中间件
 */
function errorHandler(err, req, res, next) {
  console.error(`[ERROR] ${err.message}`, err.stack);
  
  const statusCode = err.statusCode || 500;
  const response = {
    error: err.message || '服务器内部错误',
    code: err.code || 'INTERNAL_ERROR'
  };
  
  // 生产环境不暴露详细错误信息
  if (process.env.NODE_ENV === 'production') {
    response.error = '服务器错误';
    delete response.code;
  }
  
  res.status(statusCode).json(response);
}

/**
 * API 错误响应格式化
 * @param {object} res - Express 响应对象
 * @param {number} statusCode - HTTP 状态码
 * @param {string} error - 错误消息
 * @param {string} code - 错误代码
 */
function sendApiError(res, statusCode, error, code) {
  return res.status(statusCode).json({
    error,
    code: code || `ERROR_${statusCode}`
  });
}

/** 校验 RESEND_API_KEY 是否可用，不可用时返回 false 并写出错误响应 */
function requireValidApiKey(res) {
  const key = process.env.RESEND_API_KEY || '';
  if (!isValidApiKey(key)) {
    sendApiError(res, 400, 'RESEND_API_KEY 无效，请在 .env 中填入真实值', 'INVALID_API_KEY');
    return false;
  }
  if (/^re_x+$/.test(key)) {
    sendApiError(res, 400, 'RESEND_API_KEY 仍是占位符（re_xxx…），请在 .env 中填入真实 Key', 'INVALID_API_KEY');
    return false;
  }
  return true;
}

// ========== 路由 ==========
/**
 * 模式探测（公开接口，无需鉴权）
 * 前端在未登录时也需要知道当前是本地还是网络模式，以决定是否显示登录框
 */
app.get('/api/mode', (req, res) => {
  res.json({ LOCAL_MODE });
});

/**
 * 登录接口（网络模式：校验访问令牌，创建服务端会话；Cookie 仅存会话 ID）
 */
app.post('/api/login', (req, res) => {
  // 本地模式无需登录
  if (LOCAL_MODE) {
    return res.json({ ok: true });
  }

  const ip = req.ip || req.socket?.remoteAddress || 'unknown';

  if (isLoginBlocked(ip)) {
    return sendApiError(res, 429, '尝试次数过多，请稍后再试', 'RATE_LIMITED');
  }

  const { token } = req.body || {};

  if (!validateTokenComplexity(token)) {
    return sendApiError(res, 400, '访问令牌格式错误：至少8位，仅包含字母和数字', 'INVALID_TOKEN_FORMAT');
  }

  if (safeEqual(token, currentToken)) {
    clearLoginFailures(ip);
    const sid = createSession();
    res.setHeader('Set-Cookie', sessionCookie(sid));
    return res.json({ ok: true });
  }

  recordLoginFailure(ip);
  return sendApiError(res, 401, '访问令牌无效', 'INVALID_TOKEN');
});

/**
 * 退出登录接口：销毁服务端会话并清除 Cookie
 */
app.post('/api/logout', (req, res) => {
  destroySession(parseCookies(req).sid);
  res.setHeader('Set-Cookie', sessionCookie('', 0));
  res.json({ ok: true });
});

// ========== 鉴权路由 ==========
if (!LOCAL_MODE) {
  app.use('/api', requireAuth);
}

// ========== 静态资源服务 ==========
app.use(express.static(PUBLIC_DIR));

// ========== 工具函数 ==========
// ========== 邮件文件管理 ==========
/**
 * 获取系统状态
 */
app.get('/api/state', async (req, res) => {
  try {
    const files = await listEmailFiles();
    const emails = [];
    
    for (const f of files) {
      try {
        const { data: front } = parseMarkdown(await readEmail(f));
        emails.push({ 
          name: f, 
          subject: front.subject ?? front.title ?? '无主题', 
          to: front.to, 
          send: front.send !== false 
        });
      } catch {
        emails.push({ name: f, subject: '（读取失败）' });
      }
    }

    // API 能力探测
    const capabilities = { domainsReadable: false, templatesReadable: false, sendable: false };
    let domainList = [];

    if (isValidApiKey(process.env.RESEND_API_KEY)) {
      try {
        const resend = getResendInstance();
        const { data: dData, error: dErr } = await resend.domains.list();
        capabilities.domainsReadable = !dErr;
        domainList = dData?.data ?? [];

        const { error: tErr } = await resend.templates.list();
        capabilities.templatesReadable = !tErr;
      } catch (err) {
        console.warn('[API] 能力探测失败:', err.message);
      }
    }

    capabilities.sendable = domainList.some((d) => d.status === 'verified');

    res.json({
      apiKeyOk: isValidApiKey(process.env.RESEND_API_KEY),
      capabilities,
      templates: await listTemplates(),
      emails,
      mode: {
        LOCAL_MODE
      }
    });
  } catch (err) {
    sendApiError(res, 500, '获取系统状态失败', 'STATE_ERROR');
  }
});

/**
 * 获取邮件文件列表
 */
app.get('/api/emails', async (req, res) => {
  try {
    res.json(await listEmailFiles());
  } catch (err) {
    sendApiError(res, 500, '获取邮件列表失败', 'EMAILS_LIST_ERROR');
  }
});

/**
 * 获取单个邮件文件
 */
app.get('/api/emails/:name', async (req, res) => {
  try {
    res.json({ name: req.params.name, content: await readEmail(req.params.name) });
  } catch (err) {
    sendApiError(res, 404, '邮件文件不存在', 'EMAIL_NOT_FOUND');
  }
});

/**
 * 创建邮件文件
 */
app.post('/api/emails', async (req, res) => {
  try {
    const { name, content } = req.body;
    if (!name || content === undefined) {
      return sendApiError(res, 400, '缺少 name 或 content', 'MISSING_PARAMS');
    }
    
    // 验证文件名
    if (!validateFilename(name)) {
      return sendApiError(res, 400, '文件名格式不正确，必须以 .md 结尾，且只包含字母、数字、下划线、连字符和点', 'INVALID_FILENAME');
    }
    
    // 清理内容
    const sanitizedContent = sanitizeEmailContent(content);
    
    await writeEmail(name, sanitizedContent);
    res.json({ ok: true, name });
  } catch (err) {
    sendApiError(res, 400, '创建邮件文件失败', 'EMAIL_CREATE_ERROR');
  }
});

/**
 * 删除邮件文件
 */
app.delete('/api/emails/:name', async (req, res) => {
  try {
    const filename = req.params.name;
    if (!validateFilename(filename)) {
      return sendApiError(res, 400, '文件名格式不正确', 'INVALID_FILENAME');
    }
    await deleteEmail(filename);
    res.json({ ok: true });
  } catch (err) {
    sendApiError(res, 404, '邮件文件不存在', 'EMAIL_NOT_FOUND');
  }
});

// ========== 预览功能 ==========
/**
 * 预览邮件
 */
app.post('/api/preview', async (req, res) => {
  try {
    const r = await buildEmail(req.body?.content ?? '', { preview: true });
    if (r.status === 'skipped') {
      return res.json({ skipped: true, reason: r.reason });
    }
    if (r.status !== 'preview') {
      return res.json({ skipped: true, reason: r.error });
    }
    res.json({ html: r.html, templateId: r.templateId, template: r.template, to: r.to });
  } catch (err) {
    sendApiError(res, 400, '预览生成失败', 'PREVIEW_ERROR');
  }
});

// ========== 发送功能 ==========
/**
 * 发送邮件
 */
app.post('/api/send', async (req, res) => {
  try {
    if (!requireValidApiKey(res)) return;
    
    const { names, batch = false, to } = req.body;
    // 仅接受字符串数组；其余情况（缺省/空/非数组）回退为扫描 content/ 目录
    const targets = Array.isArray(names) && names.length ? names : await listEmailFiles();
    
    const results = [];
    
    if (batch) {
      // 批量发送逻辑
      const payloads = [];
      for (const name of targets) {
        try {
          const built = await buildEmail(await readEmail(name), { cliTo: to || null, autoKey: true, rel: name });
          if (built.status !== 'ok') {
            results.push({ name, skipped: true, reason: built.error ?? built.reason });
            continue;
          }
          if (built.hasAttachments) {
            results.push({ name, skipped: true, reason: '批量发送不支持附件' });
            continue;
          }
          
          const payload = {
            from: built.payload.from,
            to: built.payload.to,
            subject: built.payload.subject
          };
          
          // 可选字段（排除 null/undefined/空数组/空字符串，避免向 API 发送空值；
          // 注意对象字段（template/headers）不能用 .length 判断）
          ['cc', 'bcc', 'html', 'template', 'headers', 'tags', 'replyTo', 'scheduledAt'].forEach(field => {
            const v = built.payload[field];
            if (v == null) return;
            if (Array.isArray(v) && v.length === 0) return;
            if (typeof v === 'string' && v.length === 0) return;
            payload[field] = v;
          });
          
          payloads.push({ ...payload, _name: name, _subject: built.subject });
        } catch (err) {
          results.push({ name, error: err.message });
        }
      }
      
      if (payloads.length) {
        if (payloads.length > 100) {
          return sendApiError(res, 400, `批量发送单次最多 100 封，当前 ${payloads.length} 封`, 'BATCH_TOO_LARGE');
        }
        
        // 基于内容哈希的幂等 key：同一批内容重试不会重复发送（与 CLI 行为一致）
        const batchKey = `batch/${createHash('sha256').update(payloads.map((p) => JSON.stringify(p)).join('|')).digest('hex').slice(0, 24)}`;
        const { ids, error } = await sendBatch(process.env.RESEND_API_KEY,
          payloads.map(({ _name, _subject, ...p }) => p), batchKey);
        
        if (error) {
          return sendApiError(res, 400, `批量发送失败: ${JSON.stringify(error)}`, 'BATCH_SEND_ERROR');
        }
        
        ids.forEach((id, i) => {
          results.push({ name: payloads[i]._name, id, subject: payloads[i]._subject });
        });
      }
      
      return res.json({ results });
    }
    
    // 单个发送逻辑
    for (const name of targets) {
      try {
        const built = await buildEmail(await readEmail(name), { cliTo: to || null, autoKey: true, rel: name });
        if (built.status === 'skipped') {
          results.push({ name, skipped: true, reason: built.reason });
          continue;
        }
        if (built.status === 'error') {
          results.push({ name, errorMessage: built.error });
          continue;
        }
        
        const { data, error } = await sendEmail(process.env.RESEND_API_KEY, built.payload, built.idempotencyKey);
        if (error) {
          results.push({
            name,
            statusCode: error.statusCode ?? null,
            errorName: error.name ?? 'unknown',
            errorMessage: error.message ?? JSON.stringify(error),
          });
          continue;
        }
        
        results.push({ name, id: data.id, subject: built.subject, to: built.to, idempotencyKey: built.idempotencyKey });
      } catch (err) {
        results.push({ name, errorMessage: err.message });
      }
    }
    
    res.json({ results });
  } catch (err) {
    sendApiError(res, 500, '发送邮件失败', 'SEND_ERROR');
  }
});

// ========== 模板管理 ==========
/**
 * 获取模板列表
 */
app.get('/api/templates', async (req, res) => {
  try {
    res.json(await listTemplates());
  } catch (err) {
    sendApiError(res, 500, '获取模板列表失败', 'TEMPLATES_ERROR');
  }
});

// ========== 邮件管理 ==========
/**
 * 获取邮件状态
 */
app.get('/api/status/:id', async (req, res) => {
  try {
    if (!requireValidApiKey(res)) return;
    const resend = getResendInstance();
    const { data, error } = await resend.emails.get(req.params.id);
    if (error) {
      return sendApiError(res, 400, '获取邮件状态失败', 'STATUS_ERROR');
    }
    res.json(data);
  } catch (err) {
    sendApiError(res, 500, '获取邮件状态失败', 'STATUS_ERROR');
  }
});

/**
 * 取消邮件发送
 */
app.post('/api/cancel/:id', async (req, res) => {
  try {
    if (!requireValidApiKey(res)) return;
    const resend = getResendInstance();
    const { data, error } = await resend.emails.cancel(req.params.id);
    if (error) {
      return sendApiError(res, 400, '取消邮件失败', 'CANCEL_ERROR');
    }
    res.json(data);
  } catch (err) {
    sendApiError(res, 500, '取消邮件失败', 'CANCEL_ERROR');
  }
});

/**
 * 获取邮件统计
 */
app.get('/api/metrics', async (req, res) => {
  try {
    if (!requireValidApiKey(res)) return;
    const url = new URL('https://api.resend.com/emails/metrics');
    if (req.query.start) url.searchParams.set('start_date', req.query.start);
    if (req.query.end) url.searchParams.set('end_date', req.query.end);
    url.searchParams.set('metrics', 'sent,delivered,opened,clicked,bounced,delivery_rate,open_rate,click_rate');
    
    const resp = await fetch(url, { 
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}` } 
    });
    const data = await resp.json();
    
    if (!resp.ok) {
      return sendApiError(res, resp.status, '获取统计失败', 'METRICS_ERROR');
    }
    
    res.json(data);
  } catch (err) {
    sendApiError(res, 500, '获取统计失败', 'METRICS_ERROR');
  }
});

// ========== 追踪配置 ==========
/**
 * 获取域名列表
 */
app.get('/api/domains', async (req, res) => {
  try {
    if (!requireValidApiKey(res)) return;
    const resend = getResendInstance();
    const { data, error } = await resend.domains.list();
    if (error) {
      return sendApiError(res, 400, '获取域名列表失败', 'DOMAINS_ERROR');
    }
    res.json(data?.data ?? []);
  } catch (err) {
    sendApiError(res, 500, '获取域名列表失败', 'DOMAINS_ERROR');
  }
});

/**
 * 获取托管模板列表
 */
app.get('/api/templates/hosted', async (req, res) => {
  try {
    if (!requireValidApiKey(res)) return;
    const resend = getResendInstance();
    const { data, error } = await resend.templates.list();
    if (error) {
      return sendApiError(res, 400, '无法获取托管模板，请确认账号已创建模板', 'HOSTED_TEMPLATES_ERROR');
    }
    res.json(data?.data ?? []);
  } catch (err) {
    sendApiError(res, 500, '获取托管模板失败', 'HOSTED_TEMPLATES_ERROR');
  }
});

/**
 * 配置追踪
 */
app.post('/api/tracking', async (req, res) => {
  try {
    if (!requireValidApiKey(res)) return;
    const { domainId, openTracking, clickTracking, trackingSubdomain } = req.body;
    if (!domainId) {
      return sendApiError(res, 400, '缺少 domainId', 'MISSING_DOMAIN_ID');
    }
    
    const resend = getResendInstance();
    const update = { id: domainId };
    
    // 复选框状态即期望状态：显式提交布尔值（未勾选=false 表示关闭，与 CLI --open=false 行为一致）
    if (openTracking !== undefined) update.openTracking = !!openTracking;
    if (clickTracking !== undefined) update.clickTracking = !!clickTracking;
    
    // 追踪子域名处理
    if (trackingSubdomain) {
      const { data: domain } = await resend.domains.get(domainId);
      if (domain?.tracking_subdomain !== trackingSubdomain) {
        update.trackingSubdomain = trackingSubdomain;
      }
    }
    
    const { data, error } = await resend.domains.update(update);
    if (error) {
      return sendApiError(res, 400, '配置追踪失败', 'TRACKING_CONFIG_ERROR');
    }
    
    res.json(data);
  } catch (err) {
    sendApiError(res, 500, '配置追踪失败', 'TRACKING_CONFIG_ERROR');
  }
});

// ========== 错误处理 ==========
app.use(errorHandler);

// ========== 启动服务 ==========
app.listen(PORT, HOST, () => {
  const mode = LOCAL_MODE ? '本地模式（无需登录）' : `局域网模式（需登录）`;
  const auth = !LOCAL_MODE ? '  [需访问令牌]' : '';
  const security = !LOCAL_MODE ? '  [Token 复杂度校验已启用]' : '  [本地模式，无鉴权]';
  const tokenInfo = !LOCAL_MODE ? (currentToken ? `Token: ${currentToken}` : 'Token: 未设置') : '';
  
  console.log(`[SERVER] 已启动: http://${HOST}:${PORT}  ${mode}${auth}${security}`);
  if (tokenInfo) console.log(`[TOKEN] ${tokenInfo}`);
  if (!LOCAL_MODE && HOST === '0.0.0.0') {
    console.log('[LAN] 监听全部接口，局域网设备请使用本机局域网 IP 访问（如 http://192.168.x.x:' + PORT + '）');
  }
  console.log(`[SECURITY] Cookie: HttpOnly, SameSite=Strict${process.env.NODE_ENV === 'production' ? ', Secure' : ''}, Max-Age=86400`);
});