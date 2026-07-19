/**
 * qa.js — 前端 Q&A 入口
 *
 * 流程：缓存命中 → 本地服务（D3 接入）→ 关键词兜底
 *
 * 暴露：
 *   window.BG_QA.ask(question)              主入口
 *   window.BG_QA.renderNodeDetail(nodeData) 显示节点详情（被 graph.js 调用）
 */
(function () {
  const INPUT = document.getElementById('qaInput');
  const BTN = document.getElementById('btnAsk');
  const ANSWER_CARD = document.getElementById('answerCard');
  const HISTORY_LIST = document.getElementById('historyList');
  const EXAMPLES = document.getElementById('examplesList');
  const STATUS = document.getElementById('statusBanner');

  const history = [];

  // ===== 关键词兜底解析（v1 主路径，D3 接入 LLM 后变为兜底）=====
  // 模板：正则 → 路径
  // 同义词集合（构造正则时复用）：
  //   F = (?:爸|爸爸|父亲|老子)   M = (?:妈|妈妈|母亲|老妈)
  const F = '(?:爸|爸爸|父亲|老子)';
  const M = '(?:妈|妈妈|母亲|老妈)';

  const TEMPLATES = [
    // ===== 直系长辈（单代）含叠词同义词 =====
    { re: new RegExp(`^我?${F}$`),  path: [{ rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${M}$`),  path: [{ rel: 'mother' }], gender: 'female' },

    // ===== 直系祖辈（整体词）=====
    { re: /^我?(?:爷|爷爷|祖父)$/,  path: [{ rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:奶|奶奶|祖母)$/,  path: [{ rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: /^我?(?:外公|姥爷)$/,     path: [{ rel: 'mother' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:外婆|姥姥)$/,     path: [{ rel: 'mother' }, { rel: 'mother' }], gender: 'female' },

    // ===== 组合问法：X 的 Y（直系长辈）=====
    { re: new RegExp(`^我?${F}(?:的)?${F}$`), path: [{ rel: 'father' }, { rel: 'father' }], gender: 'male' },   // 爸的爸 = 爷爷
    { re: new RegExp(`^我?${F}(?:的)?${M}$`), path: [{ rel: 'father' }, { rel: 'mother' }], gender: 'female' }, // 爸的妈 = 奶奶
    { re: new RegExp(`^我?${M}(?:的)?${F}$`), path: [{ rel: 'mother' }, { rel: 'father' }], gender: 'male' },   // 妈的爸 = 外公
    { re: new RegExp(`^我?${M}(?:的)?${M}$`), path: [{ rel: 'mother' }, { rel: 'mother' }], gender: 'female' }, // 妈的妈 = 外婆

    // 三层组合：爸的爸的爸 = 曾祖父
    { re: new RegExp(`^我?${F}(?:的)?${F}(?:的)?${F}$`), path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${F}(?:的)?${F}(?:的)?${M}$`), path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: new RegExp(`^我?${M}(?:的)?${F}(?:的)?${F}$`), path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${M}(?:的)?${F}(?:的)?${M}$`), path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },

    // 四层组合：妈的太爷 = 外高祖父
    { re: new RegExp(`^我?${M}(?:的)?(?:太爷|太爷爷|曾祖父)$`), path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: new RegExp(`^我?${M}(?:的)?(?:太奶|太奶奶|曾祖母)$`), path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },

    // 整体词：曾祖 / 高祖
    { re: /^我?(?:曾祖父|太爷|太爷爷)$/,   path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:曾祖母|太奶|太奶奶)$/,   path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: /^我?(?:外曾祖父)$/,             path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:外曾祖母)$/,             path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: /^我?(?:高祖父)$/,               path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:高祖母)$/,               path: [{ rel: 'father' }, { rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },
    { re: /^我?(?:外高祖父)$/,             path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }, { rel: 'father' }], gender: 'male' },
    { re: /^我?(?:外高祖母)$/,             path: [{ rel: 'mother' }, { rel: 'father' }, { rel: 'father' }, { rel: 'mother' }], gender: 'female' },

    // ===== 父母的兄弟姐妹（整体词）=====
    { re: /^我?(?:伯伯|伯父)$/,    path: [{ rel: 'father' }, { rel: 'brother.older' }], gender: 'male' },
    { re: /^我?(?:叔叔|叔父)$/,    path: [{ rel: 'father' }, { rel: 'brother.younger' }], gender: 'male' },
    { re: /^我?(?:姑姑|姑母)$/,    path: [{ rel: 'father' }, { rel: 'sister.older' }], gender: 'female' },
    { re: /^我?(?:舅舅|舅父)$/,    path: [{ rel: 'mother' }, { rel: 'brother.older' }], gender: 'male' },
    { re: /^我?(?:姨妈|姨母)$/,    path: [{ rel: 'mother' }, { rel: 'sister.younger' }], gender: 'female' },

    // ===== 组合问法：X 的兄弟姐妹 =====
    { re: new RegExp(`^我?${F}(?:的)?(?:哥|哥哥|兄)$`),        path: [{ rel: 'father' }, { rel: 'brother.older' }], gender: 'male' },   // 爸的哥 = 伯伯
    { re: new RegExp(`^我?${F}(?:的)?(?:弟|弟弟)$`),          path: [{ rel: 'father' }, { rel: 'brother.younger' }], gender: 'male' }, // 爸的弟 = 叔叔
    { re: new RegExp(`^我?${F}(?:的)?(?:姐|姐姐|妹|妹妹)$`),  path: [{ rel: 'father' }, { rel: 'sister.older' }], gender: 'female' }, // 爸的姐/妹 = 姑姑
    { re: new RegExp(`^我?${M}(?:的)?(?:哥|哥哥|兄)$`),        path: [{ rel: 'mother' }, { rel: 'brother.older' }], gender: 'male' },   // 妈的哥 = 舅舅
    { re: new RegExp(`^我?${M}(?:的)?(?:姐|姐姐|妹|妹妹)$`),  path: [{ rel: 'mother' }, { rel: 'sister.younger' }], gender: 'female' }, // 妈的姐/妹 = 姨妈

    // ===== 父母的兄弟姐妹的配偶（整体词）=====
    { re: /^我?(?:伯母|伯娘)$/,   path: [{ rel: 'father' }, { rel: 'brother.older' }, { rel: 'spouse' }], gender: 'female' },
    { re: /^我?(?:婶婶|婶母)$/,   path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'spouse' }], gender: 'female' },
    { re: /^我?(?:姑父)$/,        path: [{ rel: 'father' }, { rel: 'sister.older' }, { rel: 'spouse' }], gender: 'male' },
    { re: /^我?(?:舅妈|舅母)$/,   path: [{ rel: 'mother' }, { rel: 'brother.older' }, { rel: 'spouse' }], gender: 'female' },
    { re: /^我?(?:姨父|姨丈)$/,   path: [{ rel: 'mother' }, { rel: 'sister.younger' }, { rel: 'spouse' }], gender: 'male' },

    // ===== 父母的兄弟姐妹的子女（堂表）=====
    { re: /^我?(?:伯伯|伯父)(?:的)?(?:儿子)$/,    path: [{ rel: 'father' }, { rel: 'brother.older' }, { rel: 'son' }], gender: 'male' },     // 堂哥
    { re: /^我?(?:伯伯|伯父)(?:的)?(?:女儿)$/,    path: [{ rel: 'father' }, { rel: 'brother.older' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:叔叔|叔父)(?:的)?(?:儿子)$/,    path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'son' }], gender: 'male' },   // 堂哥/堂弟
    { re: /^我?(?:叔叔|叔父)(?:的)?(?:女儿)$/,    path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:姑姑|姑母)(?:的)?(?:儿子)$/,    path: [{ rel: 'father' }, { rel: 'sister.older' }, { rel: 'son' }], gender: 'male' },     // 表哥
    { re: /^我?(?:姑姑|姑母)(?:的)?(?:女儿)$/,    path: [{ rel: 'father' }, { rel: 'sister.older' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:舅舅|舅父)(?:的)?(?:儿子)$/,    path: [{ rel: 'mother' }, { rel: 'brother.older' }, { rel: 'son' }], gender: 'male' },     // 表哥
    { re: /^我?(?:舅舅|舅父)(?:的)?(?:女儿)$/,    path: [{ rel: 'mother' }, { rel: 'brother.older' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:姨妈|姨母)(?:的)?(?:儿子)$/,    path: [{ rel: 'mother' }, { rel: 'sister.younger' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:姨妈|姨母)(?:的)?(?:女儿)$/,    path: [{ rel: 'mother' }, { rel: 'sister.younger' }, { rel: 'daughter' }], gender: 'female' },

    // ===== 堂表直查 =====
    { re: /^我?(?:堂哥|堂兄|堂弟)$/,   path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:堂姐|堂妹)$/,        path: [{ rel: 'father' }, { rel: 'brother.younger' }, { rel: 'daughter' }], gender: 'female' },
    { re: /^我?(?:表哥|表兄|表弟)$/,   path: [{ rel: 'mother' }, { rel: 'brother.older' }, { rel: 'son' }], gender: 'male' },
    { re: /^我?(?:表姐|表妹)$/,        path: [{ rel: 'mother' }, { rel: 'sister.younger' }, { rel: 'daughter' }], gender: 'female' },

    // ===== 自己的兄弟姐妹 =====
    { re: /^我?(?:哥|哥哥)$/,  path: [{ rel: 'brother.older' }], gender: 'male' },
    { re: /^我?(?:姐|姐姐)$/,  path: [{ rel: 'sister.older' }], gender: 'female' },
    { re: /^我?(?:弟|弟弟)$/,  path: [{ rel: 'brother.younger' }], gender: 'male' },
    { re: /^我?(?:妹|妹妹)$/,  path: [{ rel: 'sister.younger' }], gender: 'female' },

    // ===== 兄弟姐妹的配偶 =====
    { re: /^我?(?:哥|哥哥)(?:的)?(?:老婆|妻子|媳妇)$/,  path: [{ rel: 'brother.older' }, { rel: 'spouse' }], gender: 'female' },  // 嫂子
    { re: /^我?(?:弟|弟弟)(?:的)?(?:老婆|妻子|媳妇)$/,  path: [{ rel: 'brother.younger' }, { rel: 'spouse' }], gender: 'female' }, // 弟妹
    { re: /^我?(?:姐|姐姐)(?:的)?(?:老公|丈夫)$/,        path: [{ rel: 'sister.older' }, { rel: 'spouse' }], gender: 'male' },    // 姐夫
    { re: /^我?(?:妹|妹妹)(?:的)?(?:老公|丈夫)$/,        path: [{ rel: 'sister.younger' }, { rel: 'spouse' }], gender: 'male' },   // 妹夫

    // ===== 兄弟姐妹的子女（侄甥）=====
    { re: /^我?(?:哥|哥哥|弟|弟弟)(?:的)?(?:儿子)$/,  path: [{ rel: 'brother.older' }, { rel: 'son' }], gender: 'male' },    // 侄子
    { re: /^我?(?:哥|哥哥|弟|弟弟)(?:的)?(?:女儿)$/,  path: [{ rel: 'brother.older' }, { rel: 'daughter' }], gender: 'female' }, // 侄女
    { re: /^我?(?:姐|姐姐|妹|妹妹)(?:的)?(?:儿子)$/,  path: [{ rel: 'sister.older' }, { rel: 'son' }], gender: 'male' },    // 外甥
    { re: /^我?(?:姐|姐姐|妹|妹妹)(?:的)?(?:女儿)$/,  path: [{ rel: 'sister.older' }, { rel: 'daughter' }], gender: 'female' }, // 外甥女
  ];

  // ===== 关键词解析 =====
  function parseByKeyword(question) {
    const q = (question || '').trim();
    for (const t of TEMPLATES) {
      if (t.re.test(q)) {
        return { path: t.path.map(s => ({ ...s })), target_gender: t.gender, source: 'keyword' };
      }
    }
    return null;
  }

  // ===== 通过本地服务调 LLM（D3 接入）=====
  // URL 解析：
  //   - 同源访问（http://localhost:3000/index.html）→ 用相对路径 /qa
  //   - file:// 协议打开 → 默认走 http://localhost:3000/qa
  //   - 可手动覆盖：window.BG_LLM_URL = 'http://...'
  const LLM_BASE = typeof window !== 'undefined' && window.BG_LLM_URL
    ? window.BG_LLM_URL
    : (location.protocol === 'file:' ? 'http://localhost:3000' : '');

  async function parseByLLM(question) {
    try {
      const res = await fetch(`${LLM_BASE}/qa?q=${encodeURIComponent(question)}`);
      if (!res.ok) return null;
      const data = await res.json();
      if (!data || !data.path) return null;
      return { ...data, source: 'llm' };
    } catch (e) {
      return null;  // 服务未启动或无网
    }
  }

  // ===== 主入口：提问 =====
  async function ask(question) {
    question = (question || INPUT.value).trim();
    if (!question) return;

    BTN.disabled = true;
    showStatus('正在解析问题...');

    // 1. 关键词优先（v1 主路径，响应快、零网络依赖）
    let result = parseByKeyword(question);

    // 2. 关键词失败 → 尝试 LLM
    if (!result) {
      result = await parseByLLM(question);
    }

    BTN.disabled = false;

    if (!result) {
      renderError(`暂时无法解析："${question}"，试试"我妈的太爷爷"或"我爸的哥哥"`);
      hideStatus();
      return;
    }

    // 走图谱
    const nodeIds = window.BG.navigatePath(result.path);
    if (!nodeIds) {
      renderError(`路径走不通——可能是模板家族数据中缺失该亲戚（"${question}"）`);
      hideStatus();
      return;
    }

    // 解析称谓
    const title = window.resolveTitle(result.path, result.target_gender);

    // 渲染答案
    renderAnswer({
      question,
      title,
      formalTitle: title,
      colloquialTitle: title ? window.colloquialTitle(title) : null,
      gender: result.target_gender,
      path: result.path,
      nodeIds,
      source: result.source,
    });

    // 高亮路径
    window.BG.highlightPath(nodeIds);

    // 加入历史
    addHistory(question, title || '(未识别)');
    hideStatus();
  }

  // ===== 渲染答案卡片 =====
  function renderAnswer(data) {
    const path = data.path;
    const nodeIds = data.nodeIds;

    // 路径 HTML（nodeIds 可能含 via 节点，比 path 长；via 节点没对应 path[i-1]，标"中间连接"）
    let pathIdx = -1;  // 跟踪当前已消耗的 path 步骤数
    const pathSteps = nodeIds.map((id, i) => {
      const nodeData = window.FAMILY.nodes.find(n => n.id === id);
      const name = nodeData ? nodeData.name : id;
      let rel = '';
      let isVia = false;
      if (i === 0) {
        rel = '';
      } else {
        // 检查上一节点 → 当前节点是否有直接边（parent_of / spouse_of）
        // 没有直接边 = via 中间节点（sibling 跳跃时插入的共享父母）
        const prev = nodeIds[i - 1];
        const hasDirectEdge = window.FAMILY.edges.some(e =>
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
        <span class="step-name">${name}</span>
        ${rel ? `<span class="step-rel">${isVia ? rel : 'via ' + rel}</span>` : '<span class="step-rel">起点</span>'}
      </div>`;
    }).join('');

    const titleDisplay = data.colloquialTitle && data.colloquialTitle !== data.formalTitle
      ? `${data.formalTitle}<small style="font-weight:400;color:var(--text-soft);margin-left:6px;">(${data.colloquialTitle})</small>`
      : (data.title || '未识别');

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

  // ===== 显示节点详情（被 graph.js 调用）=====
  function renderNodeDetail(nodeData) {
    const self = window.FAMILY.nodes.find(n => n.is_self);
    const relationship = computeRelationshipToSelf(nodeData.id);
    ANSWER_CARD.innerHTML = `
      <div class="answer-title">${nodeData.name}${nodeData.is_self ? '<span class="answer-gender male" style="background:var(--gold-soft);color:var(--gold);">★ 自己</span>' : ''}</div>
      <div class="answer-meta">
        <div class="answer-stat">
          <div class="label">性别</div>
          <div class="value">${nodeData.gender === 'male' ? '男' : '女'}</div>
        </div>
        <div class="answer-stat">
          <div class="label">辈分</div>
          <div class="value">${5 - (nodeData.generation || 5) > 0 ? '+' : ''}${5 - (nodeData.generation || 5)}</div>
        </div>
      </div>
      ${relationship ? `<div class="answer-path-label">与自己的关系</div><div class="answer-path"><div class="path-step"><span class="step-num">·</span><span class="step-name">${relationship}</span></div></div>` : ''}
    `;
  }

  // 计算节点与自己的关系（简单：用 title-rules 反查困难，这里用 description）
  function computeRelationshipToSelf(id) {
    const node = window.FAMILY.nodes.find(n => n.id === id);
    if (!node) return '';
    if (node.is_self) return '就是你自己';
    return node.name;  // 直接用 name（"妈妈"、"外公" 本身就是称谓）
  }

  function computeGenDiff(path) {
    let diff = 0;
    for (const s of path) {
      if (s.rel === 'father' || s.rel === 'mother') diff++;
      else if (s.rel === 'son' || s.rel === 'daughter') diff--;
    }
    return diff;
  }

  function renderError(msg) {
    ANSWER_CARD.innerHTML = `<div class="answer-error">${msg}</div>`;
  }

  function showStatus(msg, isError) {
    STATUS.textContent = msg;
    STATUS.classList.add('show');
    if (isError) STATUS.classList.add('error');
    else STATUS.classList.remove('error');
  }

  function hideStatus() {
    STATUS.classList.remove('show');
  }

  function addHistory(q, a) {
    history.unshift({ q, a });
    if (history.length > 5) history.pop();
    renderHistory();
  }

  function renderHistory() {
    if (history.length === 0) {
      HISTORY_LIST.innerHTML = '<li class="history-empty">还没有提问记录</li>';
      return;
    }
    HISTORY_LIST.innerHTML = history.map(h =>
      `<li data-q="${escapeHtml(h.q)}"><span class="h-q">${escapeHtml(h.q)}</span><span class="h-a">${escapeHtml(h.a)}</span></li>`
    ).join('');
    HISTORY_LIST.querySelectorAll('li[data-q]').forEach(li => {
      li.onclick = () => ask(li.dataset.q);
    });
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
  }

  // ===== 事件绑定 =====
  BTN.onclick = () => ask();
  INPUT.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') ask();
  });
  EXAMPLES.querySelectorAll('li').forEach(li => {
    li.onclick = () => {
      INPUT.value = li.dataset.q;
      ask(li.dataset.q);
    };
  });

  // ===== 暴露 =====
  window.BG_QA = {
    ask,
    renderNodeDetail,
  };
})();
