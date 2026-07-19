/**
 * platform.js — 应用加载器（平台核心入口）
 *
 * 通过 URL 参数 ?app=<name> 选择要加载的图谱应用。
 * 每个 app 通过 window.registerApp('name', manifest) 注册自身（见 apps/<name>/manifest.js）。
 *
 * 平台职责（仅做"接"，不做"算"）：
 *   1. 解析 ?app=，选出对应 manifest
 *   2. 把 manifest.meta 注入 DOM（标题、副标题、示例、图例）
 *   3. 把 manifest 传给 GRAPH.init(app) 和 GRAPH_QA.init(app)
 *
 * 平台不包含任何领域逻辑——所有"图谱怎么走、问题怎么解析、称谓怎么算"
 * 都由 manifest 提供的钩子决定。
 */
(function () {
  const apps = {};
  window.registerApp = (name, manifest) => {
    if (!name || typeof name !== 'string') throw new Error('registerApp: name required');
    if (!manifest || !manifest.meta || !manifest.data) {
      throw new Error(`registerApp('${name}'): meta and data required`);
    }
    apps[name] = manifest;
  };
  window.GRAPH_PLATFORM = { apps, start };

  function start() {
    const params = new URLSearchParams(location.search);
    const appName = params.get('app') || Object.keys(apps)[0];
    const app = apps[appName];
    if (!app) {
      renderUnknownApp(appName, Object.keys(apps));
      return;
    }

    injectMeta(app.meta);
    window.GRAPH.init(app);
    window.GRAPH_QA.init(app);
  }

  function injectMeta(meta) {
    document.title = meta.title || '图谱平台';
    const h1 = document.querySelector('.brand h1');
    if (h1) h1.textContent = meta.title || '';
    const tagline = document.querySelector('.brand .tagline');
    if (tagline) tagline.textContent = meta.tagline || '';
    const logo = document.querySelector('.brand .logo');
    if (logo && meta.logo) logo.textContent = meta.logo;

    injectExamples(meta.examples || []);
    injectLegend(meta.legend || []);
  }

  function injectExamples(examples) {
    const list = document.getElementById('examplesList');
    if (!list) return;
    list.innerHTML = examples.map(q => `<li data-q="${escapeAttr(q)}">${escapeHtml(q)}</li>`).join('');
  }

  function injectLegend(legend) {
    const el = document.querySelector('.legend');
    if (!el) return;
    el.innerHTML = legend.map(item => {
      if (item.kind === 'node') {
        const bg = (item.style && item.style['background-color']) || '#9ca3af';
        const cls = item.className || '';
        return `<div class="legend-row"><span class="legend-swatch ${cls}" style="background:${bg};"></span>${escapeHtml(item.label)}</div>`;
      }
      if (item.kind === 'edge') {
        const dashed = item.lineStyle === 'dashed' ? 'dashed' : 'solid';
        const color = (item.style && item.style['line-color']) || '#9ca3af';
        return `<div class="legend-row"><span class="legend-line ${dashed}" style="background:${color};"></span>${escapeHtml(item.label)}</div>`;
      }
      return '';
    }).join('');
  }

  function renderUnknownApp(requested, available) {
    const body = document.body;
    body.innerHTML = `<div style="padding:40px;font-family:sans-serif;color:#333;">
      <h2>未知的应用：<code>${escapeHtml(requested || '')}</code></h2>
      <p>当前已注册的应用：</p>
      <ul>${available.map(n => `<li><a href="?app=${encodeURIComponent(n)}">${escapeHtml(n)}</a></li>`).join('')}</ul>
    </div>`;
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }
  function escapeAttr(s) { return escapeHtml(s); }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
