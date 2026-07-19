/**
 * graph.js — Cytoscape 渲染 + 路径导航 + 高亮动画
 *
 * 暴露：
 *   window.BG.init()          初始化图谱
 *   window.BG.navigatePath(p) 按路径数组走图，返回节点 ID 数组
 *   window.BG.highlightPath(ids, opts) 高亮路径动画
 *   window.BG.resetHighlight() 清除高亮
 *   window.BG.showNodeDetail(id) 单独显示某节点详情
 *   window.BG.setMode(mode)   切换显示模式
 */
(function () {
  let cy = null;
  let currentMode = 'full';

  // ===== 节点颜色（与 style.css 变量保持一致）=====
  const COLOR = {
    male: '#3b82f6',
    female: '#ec4899',
    self: '#f59e0b',
    blood: '#ef4444',
    spouse: '#ec4899',
    pathHighlight: '#f59e0b',
  };

  // ===== 初始化 =====
  function init() {
    // 注册 dagre 扩展（CDN 加载后需手动调用 cytoscape.use）
    const hasDagre = typeof cytoscapeDagre !== 'undefined';
    console.log('[BG] cytoscapeDagre loaded:', hasDagre, '| cytoscape.use:', typeof cytoscape.use);
    if (hasDagre && typeof cytoscape.use === 'function') {
      try { cytoscape.use(cytoscapeDagre); } catch (e) { console.warn('[BG] dagre register failed:', e); }
    }

    // 真实可用的 layout：dagre 注册成功则用 dagre，否则回退 breadthfirst
    const layout = hasDagre
      ? { name: 'dagre', rankDir: 'TB', rankSep: 80, nodeSep: 30, edgeSep: 10 }
      : { name: 'breadthfirst', roots: '[is_self]', directed: true, padding: 20, spacingFactor: 1.0 };

    try {
      cy = cytoscape({
        container: document.getElementById('cy'),
        elements: buildElements(),
        style: [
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
          selector: 'node[gender="male"]',
          style: { 'background-color': COLOR.male },
        },
        {
          selector: 'node[gender="female"]',
          style: { 'background-color': COLOR.female },
        },
        {
          selector: 'node[is_self]',
          style: {
            'background-color': COLOR.self,
            'width': 48,
            'height': 48,
            'border-width': 3,
            'border-color': '#fbbf24',
            'font-size': 13,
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
        {
          selector: 'edge[type="parent_of"]',
          style: {
            'line-color': COLOR.blood,
            'target-arrow-color': COLOR.blood,
            'target-arrow-shape': 'triangle',
            'arrow-scale': 0.8,
          },
        },
        {
          selector: 'edge[type="spouse_of"]',
          style: {
            'line-color': COLOR.spouse,
            'line-style': 'dashed',
          },
        },
        // ===== 高亮状态 =====
        {
          selector: '.path-node',
          style: {
            'border-color': COLOR.pathHighlight,
            'border-width': 4,
            'width': 48,
            'height': 48,
            'font-size': 13,
            'z-index': 100,
          },
        },
        {
          selector: '.path-node-target',
          style: {
            'border-color': '#dc2626',
            'border-width': 5,
            'width': 56,
            'height': 56,
            'font-size': 15,
            'z-index': 200,
          },
        },
        {
          selector: '.path-edge',
          style: {
            'width': 4,
            'line-color': COLOR.pathHighlight,
            'target-arrow-color': COLOR.pathHighlight,
          },
        },
        {
          selector: '.dimmed',
          style: {
            'opacity': 0.15,
          },
        },
      ],
      layout,
      minZoom: 0.3,
      maxZoom: 2.5,
      wheelSensitivity: 0.3,
    });
    } catch (e) {
      console.error('[BG] dagre layout failed, retrying with breadthfirst:', e);
      cy = cytoscape({
        container: document.getElementById('cy'),
        elements: buildElements(),
        style: cy ? cy.style().json : undefined,
        layout: { name: 'breadthfirst', directed: true, padding: 20, spacingFactor: 1.0 },
        minZoom: 0.3, maxZoom: 2.5, wheelSensitivity: 0.3,
      });
    }

    // 节点点击 → 显示详情
    cy.on('tap', 'node', (e) => {
      const node = e.target;
      showNodeDetail(node.id());
    });

    // 工具栏按钮
    document.getElementById('btnFit').onclick = () => cy.animate({ fit: { padding: 30 }, duration: 300 });
    document.getElementById('btnZoomIn').onclick = () => cy.zoom({ level: cy.zoom() * 1.2, renderedPosition: { x: cy.width()/2, y: cy.height()/2 } });
    document.getElementById('btnZoomOut').onclick = () => cy.zoom({ level: cy.zoom() / 1.2, renderedPosition: { x: cy.width()/2, y: cy.height()/2 } });

    // 模式切换
    document.querySelectorAll('#modeBar button').forEach(btn => {
      btn.onclick = () => {
        document.querySelectorAll('#modeBar button').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        setMode(btn.dataset.mode);
      };
    });
  }

  // ===== 把 FAMILY 数据转为 Cytoscape elements =====
  function buildElements() {
    const nodes = window.FAMILY.nodes.map(n => {
      const data = {
        id: n.id,
        name: n.name,
        gender: n.gender,
        generation: n.generation,
        birth_year: n.birth_year,
      };
      // 只有 self 节点带 is_self 字段，避免 node[is_self] 选择器匹配到所有节点
      if (n.is_self) data.is_self = true;
      return { data };
    });
    const edges = window.FAMILY.edges.map((e, i) => ({
      data: {
        id: `e${i}_${e.source}_${e.target}`,
        source: e.source,
        target: e.target,
        type: e.type,
      },
    }));
    return [...nodes, ...edges];
  }

  // ===== 路径导航：从 self 出发，按 path 走图，返回节点 ID 数组 =====
  // path: [{ rel: 'mother' }, { rel: 'father' }, ...]
  // 返回：['self', 'mother', 'mother.father'(actual id), ...] 或 null
  // 对于 sibling 步骤，会插入 via 节点（共享父母），让 highlightPath 能画出连续连线
  function navigatePath(path) {
    if (!path || path.length === 0) return null;
    let current = cy.getElementById('self');
    if (!current || current.length === 0) return null;
    const visited = [current.id()];

    for (const step of path) {
      const next = stepFromNode(current, step.rel);
      if (!next) return null;
      // sibling 关系没有直接边，插入 via 节点（共享父母）让路径可视化连续
      if (next.via && !visited.includes(next.via)) {
        visited.push(next.via);
      }
      visited.push(next.id);
      current = cy.getElementById(next.id);
    }
    return visited;
  }

  // 从某节点按一种关系走一步
  // 返回：{ id, via? } 或 null。via 是用于可视化的中间节点 ID（sibling 的共享父母）
  function stepFromNode(node, rel) {
    // 处理复合关系（如 brother.older）
    const parts = rel.split('.');
    const base = parts[0];      // mother / father / brother / sister / spouse / son / daughter
    const modifier = parts[1];  // older / younger (仅 brother/sister)

    if (base === 'father' || base === 'mother') {
      const wantGender = base === 'father' ? 'male' : 'female';
      // parent_of: source → node（即 source 是 node 的父母）
      const parents = node.incomers('edge[type="parent_of"]').sources();
      const matched = parents.filter(p => p.data('gender') === wantGender);
      return matched.length > 0 ? { id: matched.first().id() } : null;
    }

    if (base === 'spouse') {
      const sp = node.neighborhood('edge[type="spouse_of"]').filter(n => n.isNode());
      return sp.length > 0 ? { id: sp.first().id() } : null;
    }

    if (base === 'brother' || base === 'sister') {
      const wantGender = base === 'brother' ? 'male' : 'female';
      // 找共享父母
      const parents = node.incomers('edge[type="parent_of"]').sources();
      if (parents.length === 0) return null;
      const siblings = cy.collection();
      let sharedParent = null;  // 记录第一个共享父母，作为 via
      parents.forEach(p => {
        p.outgoers('edge[type="parent_of"]').targets().forEach(sib => {
          if (sib.id() !== node.id() && sib.data('gender') === wantGender) {
            siblings.merge(sib);
            if (!sharedParent) sharedParent = p.id();
          }
        });
      });
      if (siblings.length === 0) return null;
      // 按 modifier 过滤长幼
      let picked = siblings.first();
      if (modifier === 'older' || modifier === 'younger') {
        const myYear = node.data('birth_year') || 2000;
        const filtered = siblings.filter(s => {
          const y = s.data('birth_year') || 2000;
          return modifier === 'older' ? y < myYear : y > myYear;
        });
        if (filtered.length === 0) return null;
        picked = filtered.first();
      }
      return { id: picked.id(), via: sharedParent };
    }

    if (base === 'son' || base === 'daughter') {
      const wantGender = base === 'son' ? 'male' : 'female';
      const kids = node.outgoers('edge[type="parent_of"]').targets();
      const matched = kids.filter(k => k.data('gender') === wantGender);
      return matched.length > 0 ? { id: matched.first().id() } : null;
    }

    return null;
  }

  // ===== 高亮路径动画 =====
  // nodeIds: ['self', 'mother', 'mfa', 'mgfa', 'mggfa']
  function highlightPath(nodeIds, opts = {}) {
    resetHighlight();
    if (!nodeIds || nodeIds.length === 0) return;

    // 把非路径节点全部淡化
    const pathNodeSet = new Set(nodeIds);
    cy.nodes().forEach(n => {
      if (!pathNodeSet.has(n.id())) n.addClass('dimmed');
    });

    // 找路径边（相邻节点之间的边）
    const pathEdges = [];
    for (let i = 0; i < nodeIds.length - 1; i++) {
      const a = cy.getElementById(nodeIds[i]);
      const b = cy.getElementById(nodeIds[i + 1]);
      const connected = a.edgesWith(b);
      connected.forEach(e => pathEdges.push(e));
    }

    // 逐节点高亮（带延时）
    const stepDelay = opts.stepDelay || 350;
    nodeIds.forEach((id, i) => {
      setTimeout(() => {
        const node = cy.getElementById(id);
        node.removeClass('dimmed');
        node.addClass('path-node');
        if (i === nodeIds.length - 1) {
          node.addClass('path-node-target');
        }
        // 高亮到此节点为止的边
        if (i > 0) {
          const a = cy.getElementById(nodeIds[i - 1]);
          const b = cy.getElementById(id);
          a.edgesWith(b).forEach(e => e.addClass('path-edge'));
        }
      }, i * stepDelay);
    });

    // 全部完成后保持 2 秒（然后清除 dimmed，但路径保持高亮）
    const totalDuration = nodeIds.length * stepDelay + 500;
    return totalDuration;
  }

  // ===== 清除高亮 =====
  function resetHighlight() {
    cy.nodes().forEach(n => {
      n.removeClass('path-node path-node-target dimmed');
    });
    cy.edges().forEach(e => {
      e.removeClass('path-edge');
    });
  }

  // ===== 显示节点详情（在答案卡片位置）=====
  function showNodeDetail(id) {
    const node = cy.getElementById(id);
    if (!node || node.length === 0) return;
    if (window.BG_QA && typeof window.BG_QA.renderNodeDetail === 'function') {
      window.BG_QA.renderNodeDetail(node.data());
    }
  }

  // ===== 切换模式 =====
  function setMode(mode) {
    currentMode = mode;
    if (mode === 'blood') {
      // 隐藏姻亲边
      cy.edges('edge[type="spouse_of"]').style('display', 'none');
    } else {
      cy.edges('edge[type="spouse_of"]').style('display', 'element');
    }
    if (mode === 'path') {
      // 路径模式：所有节点先淡化，等待 Q&A 高亮
      cy.nodes().forEach(n => n.addClass('dimmed'));
    } else if (mode === 'full') {
      cy.nodes().forEach(n => n.removeClass('dimmed'));
    }
  }

  // ===== 暴露 API =====
  window.BG = {
    init,
    navigatePath,
    highlightPath,
    resetHighlight,
    showNodeDetail,
    setMode,
    getCy: () => cy,
  };

  // ===== 自动初始化 =====
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
