const { createApp, reactive, ref, computed, onMounted, watch } = Vue;

createApp({
  setup() {
    const state = reactive({ apiKeyOk: false, templates: [], emails: [], hostedTemplates: [] });
    const current = reactive({ name: '' });
    const fields = reactive({});
    const body = ref('');
    const previewHtml = ref('');
    const result = ref(null);
    const overrideTo = ref('');

    const tab = ref('list');
    const toolsOpen = ref(false);
    const statusId = ref('');
    const statusResult = ref('');
    const cancelId = ref('');
    const mStart = ref('');
    const mEnd = ref('');
    const metricsResult = ref('');
    const domains = ref([]);
    const trackDomain = ref('');
    const trackSubdomain = ref('');
    const trackOpen = ref(false);
    const trackClick = ref(false);
    const toolNote = ref('');

    // 当前选中域名对象（含追踪状态）
    const currentDomain = computed(() => domains.value.find((d) => d.id === trackDomain.value) || null);

    // 切换域名时同步复选框状态（避免未勾选状态被误提交为「关闭」）
    watch(currentDomain, (d) => {
      if (d) {
        trackOpen.value = !!d.open_tracking;
        trackClick.value = !!d.click_tracking;
      } else {
        trackOpen.value = false;
        trackClick.value = false;
      }
    });

    /** 域名验证状态中文显示 */
    function statusText(s) {
      const map = {
        verified: '已验证',
        pending: '验证中',
        failed: '验证失败',
        not_started: '未开始',
        partially_verified: '部分验证',
        partially_failed: '部分失败',
        temporary_failure: '临时失败',
      };
      return map[s] || s || '未知';
    }

    const toastMsg = ref('');
    const toastType = ref('ok');
    let toastTimer = null;
    function toast(msg, type = 'ok') {
      toastMsg.value = msg;
      toastType.value = type;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { toastMsg.value = ''; }, 3200);
    }

    // 全局加载状态（页面初始化与请求期间）
    const loading = ref(true);
    const loadingText = ref('加载中…');

    // 模式检测
    const mode = ref({ LOCAL_MODE: true, ACCESS_TOKEN: '' });
    
    // 访问令牌登录（局域网模式）
    const needAuth = ref(false);
    const hasAuth = ref(false); // 是否已登录
    const loginToken = ref('');
    const authError = ref(''); // 登录错误信息

    const defaultFields = () => ({
      to: '', cc: '', bcc: '', replyTo: '', recipientsFile: '', subject: '', from: '', fromName: '',
      signatureName: '', signatureTitle: '', signatureUrl: '', signatureContact: '',
      template: 'personal', templateId: '', variables: '', send: true,
      key: '', scheduledAt: '', tags: '', attachments: '', headers: '',
    });

    function parseFrontMatter(md) {
      const f = defaultFields();
      let b = md;
      const m = md.match(/^---\s*\n([\s\S]*?)\n---\s*\n?/);
      if (m) {
        b = md.slice(m[0].length);
        for (const line of m[1].split('\n')) {
          const idx = line.indexOf(':');
          if (idx <= 0) continue;
          const k = line.slice(0, idx).trim();
          let v = line.slice(idx + 1).trim();
          // 剥掉行内注释（` # 注释`），与后端 YAML 解析行为一致
          const hashIdx = v.indexOf(' #');
          if (hashIdx > 0) v = v.slice(0, hashIdx).trim();
          if (v === 'true') v = true;
          else if (v === 'false') v = false;
          else if (k === 'tags' && v.startsWith('[') && v.endsWith(']')) v = v.slice(1, -1).replace(/,\s*/g, ', ');
          if (k in f) f[k] = v;
        }
      }
      return { fields: f, body: b };
    }

    function buildMarkdown(f, b) {
      const lines = ['---'];
      const order = ['to', 'cc', 'bcc', 'replyTo', 'recipientsFile', 'subject', 'from', 'fromName', 'signatureName', 'signatureTitle', 'signatureUrl', 'signatureContact', 'template', 'templateId', 'variables', 'send', 'key', 'scheduledAt', 'tags', 'attachments', 'headers'];
      for (const k of order) {
        const v = f[k];
        if (v === undefined || v === null || v === '') continue;
        if (k === 'send') {
          lines.push(`${k}: ${v ? 'true' : 'false'}`);
        } else if (k === 'tags') {
          const arr = String(v).split(/[,，]/).map((s) => s.trim()).filter(Boolean);
          if (arr.length) lines.push(`tags: [${arr.join(', ')}]`);
        } else {
          lines.push(`${k}: ${v}`);
        }
      }
      lines.push('---', '', b);
      return lines.join('\n');
    }

    /** 统一请求封装：返回 { ok, data, error }，错误不抛异常 */
    async function api(path, opts = {}) {
      // 以文件方式打开时无法访问 API
      if (location.protocol === 'file:') {
        return { ok: false, error: '当前以文件方式打开，API 不可用。请运行 pnpm serve 后通过 http://localhost:3000 访问' };
      }
      try {
        const res = await fetch(path, {
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin', // 同源请求携带/接收 Cookie（登录鉴权依赖）
          ...opts,
          body: opts.body ? JSON.stringify(opts.body) : undefined,
        });
        
        // 处理不同类型的错误响应
        const data = await res.json().catch(() => ({}));
        
        if (res.status === 401) {
          // 未授权 - 需要登录
          needAuth.value = true;
          hasAuth.value = false;
          return { ok: false, error: '需要登录', code: 'UNAUTHORIZED', needAuth: true };
        }
        
        if (res.status === 403) {
          // 禁止访问 - token 无效
          hasAuth.value = false;
          return { ok: false, error: '访问令牌无效', code: 'INVALID_TOKEN' };
        }
        
        if (!res.ok) {
          // 其他错误
          const errorMsg = data?.error || data?.note || `请求失败（HTTP ${res.status}）`;
          return { ok: false, error: errorMsg, code: data?.code || `ERROR_${res.status}` };
        }
        
        return { ok: true, data };
      } catch (err) {
        return { ok: false, error: '无法连接服务器，请确认已运行 pnpm serve（node server.js）' };
      }
    }

    /** 登录（输入访问令牌，成功后种 HttpOnly Cookie） */
    async function doLogin() {
      // 本地模式无需登录
      if (mode.value.LOCAL_MODE) {
        needAuth.value = false;
        hasAuth.value = true;
        await loadState();
        toast('本地模式，无需登录', 'ok');
        return;
      }
      
      // 重置错误信息
      authError.value = '';
      
      // 校验 token 复杂度
      if (!/^[a-zA-Z0-9]{8,}$/.test(loginToken.value)) {
        authError.value = '访问令牌格式错误：至少8位，仅包含字母和数字';
        return;
      }
      
      const r = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ token: loginToken.value }),
      });
      
      if (r.ok) {
        needAuth.value = false;
        hasAuth.value = true;
        loginToken.value = '';
        authError.value = '';
        await loadState();
        toast('登录成功', 'ok');
      } else {
        const errorData = await r.json().catch(() => ({}));
        authError.value = errorData?.error || '访问令牌错误';
        toast('登录失败：' + authError.value, 'err');
      }
    }
    
    /** 退出登录 */
    async function doLogout() {
      // 本地模式无需退出登录
      if (mode.value.LOCAL_MODE) {
        needAuth.value = false;
        hasAuth.value = false;
        toast('本地模式，无需登录状态', 'ok');
        return;
      }
      
      try {
        const r = await fetch('/api/logout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'same-origin',
        });
        
        if (r.ok) {
          needAuth.value = true;
          hasAuth.value = false;
          authError.value = '';
          toast('已退出登录', 'ok');
        } else {
          toast('退出登录失败', 'err');
        }
      } catch (err) {
        toast('退出登录失败：' + err.message, 'err');
      }
    }

    /** 获取运行模式（公开接口，未登录也可访问，用于决定是否显示登录框） */
    async function loadMode() {
      const r = await api('/api/mode');
      if (r.ok) {
        mode.value = r.data;
        if (mode.value.LOCAL_MODE) {
          needAuth.value = false;
        }
      }
    }

    async function loadState() {
      loading.value = true;
      loadingText.value = '加载中…';
      
      try {
        const r = await api('/api/state');
        loading.value = false;
        
        if (!r.ok) {
          // 认证失败：显示登录框（needAuth 已由 api() 设置）
          if (r.code === 'UNAUTHORIZED' || r.code === 'INVALID_TOKEN') {
            hasAuth.value = false;
            needAuth.value = true;
          }
          toast(r.error, 'err');
          return;
        }
        
        Object.assign(state, r.data);
        // 更新模式信息（仅 LOCAL_MODE，不含令牌）
        mode.value = r.data.mode || { LOCAL_MODE: true };
        
        if (state.templates.length && !fields.template) fields.template = state.templates[0];
        
        // 加载托管模板（需 API key）
        const h = await api('/api/templates/hosted');
        if (h.ok) {
          state.hostedTemplates = h.data;
        } else {
          state.hostedTemplates = []; // 失败也置空数组，避免模板渲染访问 .length 崩溃
          toast('托管模板加载失败：' + (typeof h.error === 'string' ? h.error : JSON.stringify(h.error)), 'warn');
        }
        
        // 网络模式下能成功加载 state 说明已通过鉴权
        if (!mode.value.LOCAL_MODE) {
          hasAuth.value = true;
        }
        
      } catch (err) {
        loading.value = false;
        toast('加载状态失败：' + err.message, 'err');
      }
    }

    async function loadEmail(name) {
      const r = await api(`/api/emails/${encodeURIComponent(name)}`);
      if (!r.ok) { toast('读取失败：' + r.error, 'err'); return; }
      const parsed = parseFrontMatter(r.data.content);
      Object.keys(fields).forEach((k) => delete fields[k]);
      Object.assign(fields, parsed.fields);
      body.value = parsed.body;
      current.name = name;
      previewHtml.value = '';
      result.value = null;
      tab.value = 'edit';
    }

    async function newEmail() {
      const name = window.prompt('邮件文件名（以 .md 结尾）', 'draft.md');
      if (!name) return;
      // 前端预校验文件名，与后端 validateFilename 规则一致
      if (!/^[a-zA-Z0-9_.-]+\.md$/.test(name.trim())) {
        toast('文件名格式不正确：需以 .md 结尾，且只包含字母、数字、下划线、连字符和点', 'err');
        return;
      }
      Object.keys(fields).forEach((k) => delete fields[k]);
      Object.assign(fields, defaultFields());
      body.value = '';
      current.name = name.trim();
      previewHtml.value = '';
      result.value = null;
      const r = await save();
      if (r?.ok) toast(`已创建 ${name}`);
      await loadState();
      tab.value = 'edit';
    }

    async function save() {
      if (!current.name) { toast('请先选择或新建邮件', 'err'); return { ok: false }; }
      const r = await api('/api/emails', { method: 'POST', body: { name: current.name, content: buildMarkdown(fields, body.value) } });
      if (!r.ok) { toast('保存失败：' + r.error, 'err'); return r; }
      toast('已保存');
      await loadState();
      return r;
    }

    async function del() {
      if (!current.name) return;
      if (!window.confirm(`删除 ${current.name}？`)) return;
      const r = await api(`/api/emails/${encodeURIComponent(current.name)}`, { method: 'DELETE' });
      if (!r.ok) { toast('删除失败：' + r.error, 'err'); return; }
      Object.keys(fields).forEach((k) => delete fields[k]);
      Object.assign(fields, defaultFields());
      body.value = '';
      current.name = '';
      previewHtml.value = '';
      toast('已删除');
      await loadState();
    }

    async function doPreview() {
      const s = await save();
      if (!s?.ok) return;
      const r = await api('/api/preview', { method: 'POST', body: { content: buildMarkdown(fields, body.value) } });
      if (!r.ok) { result.value = [{ name: current.name, error: r.error }]; toast('预览失败', 'err'); return; }
      if (r.data.skipped) { result.value = [{ name: current.name, skipped: true, reason: r.data.reason }]; previewHtml.value = ''; toast('已跳过：' + r.data.reason); return; }
      previewHtml.value = r.data.html;
      result.value = null;
      toast('预览已生成');
      tab.value = 'preview';
    }

    async function doSend(batch = false) {
      const s = await save();
      if (!s?.ok) return;
      
      const r = await api('/api/send', { 
        method: 'POST', 
        body: { names: [current.name], batch: batch, to: overrideTo.value || null } 
      });
      
      if (!r.ok) {
        result.value = [{ name: current.name, errorMessage: r.error }];
        // 根据错误类型显示不同的提示
        if (r.code === 'INVALID_API_KEY') {
          toast('API Key 无效，请检查 .env 配置', 'err');
        } else if (r.code === 'BATCH_TOO_LARGE') {
          toast(r.error, 'err');
        } else {
          toast('发送失败：' + r.error, 'err');
        }
        return;
      }
      
      result.value = r.data.results;
      const okN = r.data.results.filter((x) => x.id).length;
      const errN = r.data.results.filter((x) => x.errorMessage || x.errorName).length;
      
      if (batch) {
        toast(`批量发送完成：成功 ${okN}，失败 ${errN}`, errN ? 'warn' : 'ok');
      } else {
        toast(`发送完成：成功 ${okN}，失败 ${errN}`, errN ? 'warn' : 'ok');
      }
    }
    
    async function doBatch() {
      await doSend(true);
    }

    async function openTools() {
      toolsOpen.value = true;
      await loadDomains();
    }

    async function loadDomains() {
      const r = await api('/api/domains');
      if (r.ok) {
        domains.value = r.data;
        if (!r.data.length) toast('未获取到域名，请确认账号已添加并验证域名', 'warn');
      } else {
        toast('域名列表加载失败：' + (typeof r.error === 'string' ? r.error : JSON.stringify(r.error)), 'err');
      }
    }

    async function queryStatus() {
      if (!statusId.value) { toast('请输入邮件 ID', 'err'); return; }
      const r = await api(`/api/status/${encodeURIComponent(statusId.value)}`);
      statusResult.value = JSON.stringify(r.ok ? r.data : r.error, null, 2);
      toast(r.ok ? '查询完成' : '查询失败', r.ok ? 'ok' : 'err');
    }

    async function doCancel() {
      if (!cancelId.value) { toast('请输入邮件 ID', 'err'); return; }
      const r = await api(`/api/cancel/${encodeURIComponent(cancelId.value)}`, { method: 'POST' });
      toolNote.value = r.ok ? `已取消: ${r.data.id}` : `取消失败: ${JSON.stringify(r.error)}`;
      toast(r.ok ? '已取消' : '取消失败', r.ok ? 'ok' : 'err');
    }

    async function doMetrics() {
      const q = new URLSearchParams();
      if (mStart.value) q.set('start', mStart.value);
      if (mEnd.value) q.set('end', mEnd.value);
      const r = await api(`/api/metrics?${q.toString()}`);
      metricsResult.value = JSON.stringify(r.ok ? r.data : r.error, null, 2);
      toast(r.ok ? '统计已获取' : '统计失败（可能无 beta 权限）', r.ok ? 'ok' : 'err');
    }

    async function doTracking() {
      if (!trackDomain.value) { toast('请选择域名', 'err'); return; }
      const hasExisting = currentDomain.value?.tracking_subdomain;
      const r = await api('/api/tracking', {
        method: 'POST',
        body: {
          domainId: trackDomain.value,
          openTracking: trackOpen.value,
          clickTracking: trackClick.value,
          // 域名已有追踪子域名时不再提交（避免 409 重复创建）
          trackingSubdomain: hasExisting ? undefined : (trackSubdomain.value || undefined),
        },
      });
      toolNote.value = r.ok
        ? `追踪配置已保存${hasExisting ? `（子域名 ${hasExisting} 沿用现有配置）` : ''}`
        : `失败: ${JSON.stringify(r.error)}`;
      toast(r.ok ? '追踪配置已保存' : '追踪配置失败', r.ok ? 'ok' : 'err');
      if (r.ok) await loadDomains();
    }

    onMounted(async () => {
      await loadMode();
      await loadState();
    });

    return {
      state, mode, current, fields, body, previewHtml, result, overrideTo,
      tab, toolsOpen, statusId, statusResult, cancelId, mStart, mEnd, metricsResult,
      domains, currentDomain, trackDomain, trackSubdomain, trackOpen, trackClick, toolNote, statusText,
      toastMsg, toastType, loading, loadingText, needAuth, hasAuth, authError, loginToken,
      doLogin, doLogout,
      loadEmail, newEmail, save, del, doPreview, doSend, doBatch,
      openTools, loadDomains, queryStatus, doCancel, doMetrics, doTracking,
    };
  },
}).mount('#app');
