/**
 * graph.js — Cytoscape 渲染 + 路径导航 + 高亮动画（平台核心层）
 *
 * 平台层不包含任何领域逻辑。所有"图谱怎么走"、"节点怎么染色"、"layout 用什么"
 * 都来自传入的 manifest。
 *
 * 暴露：
 *   window.GRAPH.init(app)           初始化图谱（app = manifest）
 *   window.GRAPH.navigatePath(p)     按路径走图，返回节点 ID 数组
 *   window.GRAPH.highlightPath(ids)  高亮路径动画
 *   window.GRAPH.resetHighlight()    清除高亮
 *   window.GRAPH.showNodeDetail(id)  单独显示某节点详情
 *   window.GRAPH.setMode(mode)       切换显示模式
 *   window.GRAPH.getCy()             取 cy 实例（app/调试用）
 */
(function () {
  let cy = null;
  let currentApp = null;

  // 平台层只保留"高亮状态"的色——这部分是通用渲染层的职责，与领域无关
  const PLATFORM_COLOR = {
    pathHighlight: '#f59e0b',
    pathTarget: '#dc2626',
    dimmedOpacity: 0.15,
  };

  function init(app) {
    currentApp = app;
    if (!window.cytoscape) throw new Error('cytoscape not loaded');
    if (app.schema && app.schema.useDagre !== false) tryRegisterDagre();

    const layout = pickLayout(app);
    try {
      cy = cytoscape({
        container: document.getElementById('cy'),
        elements: buildElements(app),
        style: buildStyle(app),
        layout,
        minZoom: 0.3,
        maxZoom: 2.5,
        wheelSensitivity: 0.3,
      });
    } catch (e) {
      console.error('[GRAPH] layout failed, retrying with breadthfirst:', e);
      cy = cytoscape({
        container: document.getElementById('cy'),
        elements: buildElements(app),
        style: buildStyle(app),
        layout: { name: 'breadthfirst', directed: true, padding: 20, spacingFactor: 1.0 },
        minZoom: 0.3, maxZoom: 2.5, wheelSensitivity: 0.3,
      });
    }

    // 节点点击 → 显示详情
    cy.on('tap', 'node', (e) => {
      showNodeDetail(e.target.id());
    });

    // 工具栏
    bindToolbar();
    bindModeBar();
  }

  function tryRegisterDagre() {
    const hasDagre = typeof cytoscapeDagre !== 'undefined';
    if (hasDagre && typeof cytoscape.use === 'function') {
      try { cytoscape.use(cytoscapeDagre); }
      catch (e) { console.warn('[GRAPH] dagre register failed:', e); }
    }
  }

  function pickLayout(app) {
    if (app.schema && app.schema.layout) {
      // App 自定义 layout（如 dagre 配置）
      return app.schema.layout;
    }
    const hasDagre = typeof cytoscapeDagre !== 'undefined';
    return hasDagre
      ? { name: 'dagre', rankDir: 'TB', rankSep: 80, nodeSep: 30, edgeSep: 10 }
      : { name: 'breadthfirst', directed: true, padding: 20, spacingFactor: 1.0 };
  }

  // ===== 从 app.data 构建 Cytoscape elements =====
  function buildElements(app) {
    const selfField = app.meta.selfField || 'is_self';  // 哪个字段标记"自己"节点
    const nodes = app.data.nodes.map(n => {
      const data = { ...n };  // 浅拷贝所有字段，让 app 可以自由扩展
      // 兼容：只有标记字段为真的节点才带该字段，避免 [field] 选择器匹配所有
      if (!data[selfField]) delete data[selfField];
      return { data };
    });
    const edges = app.data.edges.map((e, i) => ({
      data: {
        id: `e${i}_${e.source}_${e.target}`,
        source: e.source,
        target: e.target,
        type: e.type,
        ...e,  // 允许 app 自定义边字段
      },
    }));
    return [...nodes, ...edges];
  }

  // ===== 从 app.schema 构建样式数组（基础样式 + app 选择器 + 平台高亮）=====
  function buildStyle(app) {
    const selfSelector = app.meta.selfSelector || 'node[is_self]';
    const base = [
      {
        selector: 'node',
        style: {
          'label': 'data(name)',
          'text-valign': 'center',
          'text-halign': 'center',
          'color': '#fff',
          'font-size': '11px',
          'font-weight': 600,
          'width': 38,
          'height': 38,
          'background-color': '#9ca3af',
          'border-width': 2,
          'border-color': '#fff',
          'transition-property': 'background-color, border-color, opacity, width, height',
          'transition-duration': '0.3s',
        },
      },
      {
        selector: selfSelector,
        style: {
          'width': 48, 'height': 48,
          'border-width': 3, 'border-color': '#fbbf24',
          'font-size': 13, 'z-index': 50,
        },
      },
      {
        selector: 'edge',
        style: {
          'width': 1.5,
          'line-color': '#cbd5e1',
          'target-arrow-color': '#cbd5e1',
          'target-arrow-shape': 'none',
          'curve-style': 'bezier',
          'transition-property': 'line-color, width, opacity',
          'transition-duration': '0.2s',
        },
      },
    ];
    const appNodeStyles = (app.schema && app.schema.nodeSelectors) || [];
    const appEdgeStyles = (app.schema && app.schema.edgeSelectors) || [];
    const platformHighlights = [
      { selector: '.path-node', style: {
        'border-color': PLATFORM_COLOR.pathHighlight, 'border-width': 4,
        'width': 48, 'height': 48, 'font-size': 13, 'z-index': 100,
      }},
      { selector: '.path-node-target', style: {
        'border-color': PLATFORM_COLOR.pathTarget, 'border-width': 5,
        'width': 56, 'height': 56, 'font-size': 15, 'z-index': 200,
      }},
      { selector: '.path-edge', style: {
        'width': 4,
        'line-color': PLATFORM_COLOR.pathHighlight,
        'target-arrow-color': PLATFORM_COLOR.pathHighlight,
      }},
      { selector: '.dimmed', style: { 'opacity': PLATFORM_COLOR.dimmedOpacity } },
    ];
    return [...base, ...appNodeStyles, ...appEdgeStyles, ...platformHighlights];
  }

  // ===== 路径导航：从 self 出发，按 path 走图 =====
  // path: [{ rel: 'mother' }, { rel: 'father' }, ...]
  // 返回节点 ID 数组（含 via 中间节点），或 null
  function navigatePath(path) {
    if (!path || path.length === 0) return null;
    if (!currentApp || !currentApp.navigator || !currentApp.navigator.step) {
      console.error('[GRAPH] app.navigator.step missing');
      return null;
    }
    let current = cy.getElementById('self');
    if (!current || current.length === 0) return null;
    const visited = [current.id()];

    for (const step of path) {
      const next = currentApp.navigator.step(cy, current, step.rel);
      if (!next) return null;
      if (next.via && !visited.includes(next.via)) visited.push(next.via);
      visited.push(next.id);
      current = cy.getElementById(next.id);
    }
    return visited;
  }

  // ===== 高亮路径动画 =====
  function highlightPath(nodeIds, opts = {}) {
    resetHighlight();
    if (!nodeIds || nodeIds.length === 0) return 0;

    const pathSet = new Set(nodeIds);
    cy.nodes().forEach(n => { if (!pathSet.has(n.id())) n.addClass('dimmed'); });

    // 收集路径边
    const pathEdges = [];
    for (let i = 0; i < nodeIds.length - 1; i++) {
      const a = cy.getElementById(nodeIds[i]);
      const b = cy.getElementById(nodeIds[i + 1]);
      a.edgesWith(b).forEach(e => pathEdges.push(e));
    }

    const stepDelay = opts.stepDelay || 350;
    nodeIds.forEach((id, i) => {
      setTimeout(() => {
        const node = cy.getElementById(id);
        node.removeClass('dimmed');
        node.addClass('path-node');
        if (i === nodeIds.length - 1) node.addClass('path-node-target');
        if (i > 0) {
          cy.getElementById(nodeIds[i - 1]).edgesWith(node).forEach(e => e.addClass('path-edge'));
        }
      }, i * stepDelay);
    });

    return nodeIds.length * stepDelay + 500;
  }

  function resetHighlight() {
    if (!cy) return;
    cy.nodes().forEach(n => n.removeClass('path-node path-node-target dimmed'));
    cy.edges().forEach(e => e.removeClass('path-edge'));
  }

  function showNodeDetail(id) {
    const node = cy.getElementById(id);
    if (!node || node.length === 0) return;
    if (window.GRAPH_QA && typeof window.GRAPH_QA.renderNodeDetail === 'function') {
      window.GRAPH_QA.renderNodeDetail(node.data());
    }
  }

  // ===== 显示模式 =====
  function setMode(mode) {
    if (!cy) return;
    if (mode === 'blood') {
      cy.edges('edge[type="spouse_of"]').style('display', 'none');
    } else {
      cy.edges('edge[type="spouse_of"]').style('display', 'element');
    }
    if (mode === 'path') {
      cy.nodes().forEach(n => n.addClass('dimmed'));
    } else if (mode === 'full') {
      cy.nodes().forEach(n => n.removeClass('dimmed'));
    }
  }

  // ===== 工具栏 =====
  function bindToolbar() {
    const fit = document.getElementById('btnFit');
    const zi = document.getElementById('btnZoomIn');
    const zo = document.getElementById('btnZoomOut');
    if (fit) fit.onclick = () => cy && cy.animate({ fit: { padding: 30 }, duration: 300 });
    if (zi) zi.onclick = () => cy && cy.zoom({ level: cy.zoom() * 1.2, renderedPosition: { x: cy.width()/2, y: cy.height()/2 } });
    if (zo) zo.onclick = () => cy && cy.zoom({ level: cy.zoom() / 1.2, renderedPosition: { x: cy.width()/2, y: cy.height()/2 } });
  }

  function bindModeBar() {
    const bar = document.getElementById('modeBar');
    if (!bar) return;
    bar.querySelectorAll('button').forEach(btn => {
      btn.onclick = () => {
        bar.querySelectorAll('button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        setMode(btn.dataset.mode);
      };
    });
  }

  // ===== 暴露 API =====
  window.GRAPH = {
    init,
    navigatePath,
    highlightPath,
    resetHighlight,
    showNodeDetail,
    setMode,
    getCy: () => cy,
    getApp: () => currentApp,
  };
})();
