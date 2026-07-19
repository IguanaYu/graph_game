/**
 * qa.js — Q&A 流程（平台核心层）
 *
 * 流程：缓存命中 → 关键词模板 → LLM 服务兜底
 *
 * 平台层只负责流程编排。具体怎么"解析问题"、"算称谓"、"描述节点"
 * 都委托给 manifest 的钩子（app.parser / app.resolver / app.describeNode）。
 *
 * 暴露：
 *   window.GRAPH_QA.init(app)              初始化（绑定事件）
 *   window.GRAPH_QA.ask(question)          提问入口
 *   window.GRAPH_QA.renderNodeDetail(d)    节点详情（被 GRAPH 调用）
 */
(function () {
  let currentApp = null;
  let INPUT, BTN, ANSWER_CARD, HISTORY_LIST, EXAMPLES, STATUS;

  const history = [];

  function init(app) {
    currentApp = app;
    INPUT = document.getElementById('qaInput');
    BTN = document.getElementById('btnAsk');
    ANSWER_CARD = document.getElementById('answerCard');
    HISTORY_LIST = document.getElementById('historyList');
    EXAMPLES = document.getElementById('examplesList');
    STATUS = document.getElementById('statusBanner');
    bindEvents();
  }

  // ===== 关键词解析：遍历 app.parser.templates =====
  function parseByKeyword(question) {
    const templates = (currentApp.parser && currentApp.parser.templates) || [];
    const q = (question || '').trim();
    for (const t of templates) {
      if (t.re.test(q)) {
        return { path: t.path.map(s => ({ ...s })), target_gender: t.gender, source: 'keyword' };
      }
    }
    return null;
  }

  // ===== LLM 兜底：调本地服务，prompt 由 app.parser.systemPrompt 提供 =====
  function getLLMBase() {
    if (typeof window !== 'undefined' && window.GRAPH_LLM_URL) return window.GRAPH_LLM_URL;
    return location.protocol === 'file:' ? 'http://localhost:3000' : '';
  }

  async function parseByLLM(question) {
    try {
      const base = getLLMBase();
      const params = new URLSearchParams({ q: question });
      if (currentApp.meta && currentApp.meta.name) params.set('app', currentApp.meta.name);
      const res = await fetch(`${base}/qa?${params}`);
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !data.path) return null;
      return { ...data, source: 'llm' };
    } catch (e) {
      return null;
    }
  }

  // ===== 主入口：提问 =====
  async function ask(question) {
    if (!currentApp) return;
    question = (question || (INPUT && INPUT.value) || '').trim();
    if (!question) return;

    if (BTN) BTN.disabled = true;
    showStatus('正在解析问题...');

    let result = parseByKeyword(question);
    if (!result) result = await parseByLLM(question);

    if (BTN) BTN.disabled = false;

    if (!result) {
      const errMsg = (currentApp.parser && currentApp.parser.parseErrorMessage)
        ? currentApp.parser.parseErrorMessage.replace('{{q}}', question)
        : `暂时无法解析："${question}"`;
      renderError(errMsg);
      hideStatus();
      return;
    }

    const nodeIds = window.GRAPH.navigatePath(result.path);
    if (!nodeIds) {
      renderError(`路径走不通——可能是模板数据中缺失该节点（"${question}"）`);
      hideStatus();
      return;
    }

    const title = currentApp.resolver ? currentApp.resolver.title(result.path, result.target_gender) : null;
    const formalTitle = title;
    const colloquialTitle = title && currentApp.resolver && currentApp.resolver.colloquial
      ? currentApp.resolver.colloquial(title) : title;

    renderAnswer({
      question, title, formalTitle, colloquialTitle,
      gender: result.target_gender,
      path: result.path,
      nodeIds,
      source: result.source,
    });

    window.GRAPH.highlightPath(nodeIds);
    addHistory(question, title || '(未识别)');
    hideStatus();
  }

  // ===== 渲染答案卡片 =====
  function renderAnswer(data) {
    const path = data.path;
    const nodeIds = data.nodeIds;
    const nodes = currentApp.data.nodes;
    const edges = currentApp.data.edges;

    // 路径节点：nodeIds 可能含 via 节点（比 path 长）
    let pathIdx = -1;
    const pathSteps = nodeIds.map((id, i) => {
      const nodeData = nodes.find(n => n.id === id);
      const name = nodeData ? nodeData.name : id;
      let rel = '';
      let isVia = false;
      if (i === 0) {
        rel = '';
      } else {
        const prev = nodeIds[i - 1];
        const hasDirectEdge = edges.some(e =>
          (e.source === prev && e.target === id) || (e.source === id && e.target === prev)
        );
        if (hasDirectEdge) {
          pathIdx++;
          rel = path[pathIdx] ? path[pathIdx].rel : '';
        } else {
          isVia = true;
          rel = '中间连接';
        }
      }
      const isTarget = (i === nodeIds.length - 1);
      return `<div class="path-step ${isTarget ? 'target' : ''} ${isVia ? 'via' : ''}">
        <span class="step-num">${i + 1}</span>
        <span class="step-name">${escapeHtml(name)}</span>
        ${rel ? `<span class="step-rel">${isVia ? escapeHtml(rel) : 'via ' + escapeHtml(rel)}</span>` : '<span class="step-rel">起点</span>'}
      </div>`;
    }).join('');

    const titleDisplay = data.colloquialTitle && data.colloquialTitle !== data.formalTitle
      ? `${escapeHtml(data.formalTitle)}<small style="font-weight:400;color:var(--text-soft);margin-left:6px;">(${escapeHtml(data.colloquialTitle)})</small>`
      : escapeHtml(data.title || '未识别');

    ANSWER_CARD.innerHTML = `
      <div class="answer-title">${titleDisplay}</div>
      <div class="answer-meta">
        <div class="answer-stat">
          <div class="label">性别</div>
          <div class="value">${data.gender === 'male' ? '男' : '女'}</div>
        </div>
        <div class="answer-stat">
          <div class="label">辈分差</div>
          <div class="value">${computeGenDiff(path) > 0 ? '+' : ''}${computeGenDiff(path)}</div>
        </div>
      </div>
      <div class="answer-path-label">路径（${nodeIds.length} 节点 · 来源: ${data.source === 'llm' ? 'AI' : '关键词'}）</div>
      <div class="answer-path">${pathSteps}</div>
    `;
  }

  // ===== 节点详情（被 GRAPH.showNodeDetail 调用）=====
  function renderNodeDetail(nodeData) {
    if (currentApp.describeNode) {
      const d = currentApp.describeNode(nodeData) || {};
      ANSWER_CARD.innerHTML = `
        <div class="answer-title">${escapeHtml(d.title || nodeData.name)}${d.isSelf ? '<span class="answer-gender male" style="background:var(--gold-soft);color:var(--gold);">★ 自己</span>' : ''}</div>
        <div class="answer-meta">
          <div class="answer-stat">
            <div class="label">${escapeHtml(d.primaryLabel || '属性')}</div>
            <div class="value">${escapeHtml(d.primary || '')}</div>
          </div>
          ${d.secondary !== undefined ? `<div class="answer-stat">
            <div class="label">${escapeHtml(d.secondaryLabel || '对比')}</div>
            <div class="value">${escapeHtml(String(d.secondary))}</div>
          </div>` : ''}
        </div>
        ${d.subtitle ? `<div class="answer-path-label">关系</div><div class="answer-path"><div class="path-step"><span class="step-num">·</span><span class="step-name">${escapeHtml(d.subtitle)}</span></div></div>` : ''}
      `;
      return;
    }
    // 默认：只显示 name
    ANSWER_CARD.innerHTML = `
      <div class="answer-title">${escapeHtml(nodeData.name || '')}</div>
    `;
  }

  // ===== 辈分差计算（按 path 的 rel 标签推断）=====
  // 默认逻辑：father/mother +1，son/daughter -1
  // app 可通过 app.genDiff(path) 覆盖
  function computeGenDiff(path) {
    if (currentApp.genDiff) return currentApp.genDiff(path);
    let diff = 0;
    for (const s of path) {
      if (s.rel === 'father' || s.rel === 'mother') diff++;
      else if (s.rel === 'son' || s.rel === 'daughter') diff--;
    }
    return diff;
  }

  function renderError(msg) {
    if (ANSWER_CARD) ANSWER_CARD.innerHTML = `<div class="answer-error">${escapeHtml(msg)}</div>`;
  }

  function showStatus(msg, isError) {
    if (!STATUS) return;
    STATUS.textContent = msg;
    STATUS.classList.add('show');
    if (isError) STATUS.classList.add('error');
    else STATUS.classList.remove('error');
  }

  function hideStatus() {
    if (STATUS) STATUS.classList.remove('show');
  }

  function addHistory(q, a) {
    history.unshift({ q, a });
    if (history.length > 5) history.pop();
    renderHistory();
  }

  function renderHistory() {
    if (!HISTORY_LIST) return;
    if (history.length === 0) {
      HISTORY_LIST.innerHTML = '<li class="history-empty">还没有提问记录</li>';
      return;
    }
    HISTORY_LIST.innerHTML = history.map(h =>
      `<li data-q="${escapeAttr(h.q)}"><span class="h-q">${escapeHtml(h.q)}</span><span class="h-a">${escapeHtml(h.a)}</span></li>`
    ).join('');
    HISTORY_LIST.querySelectorAll('li[data-q]').forEach(li => {
      li.onclick = () => ask(li.dataset.q);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }
  function escapeAttr(s) { return escapeHtml(s); }

  // ===== 事件绑定 =====
  function bindEvents() {
    if (BTN) BTN.onclick = () => ask();
    if (INPUT) INPUT.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') ask();
    });
    if (EXAMPLES) EXAMPLES.querySelectorAll('li').forEach(li => {
      li.onclick = () => {
        if (INPUT) INPUT.value = li.dataset.q;
        ask(li.dataset.q);
      };
    });
  }

  // ===== 暴露 =====
  window.GRAPH_QA = { init, ask, renderNodeDetail };
})();
