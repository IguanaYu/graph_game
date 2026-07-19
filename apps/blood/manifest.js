/**
 * 亲戚图谱接入声明（manifest）
 *
 * 通过 window.registerApp('blood', { ... }) 把亲戚图谱的所有
 * 领域知识注入平台。平台层不包含任何亲戚专用逻辑。
 *
 * 必须在 platform.js / core/graph.js / core/qa.js 之后加载。
 * 依赖：
 *   - window.BLOOD_DATA      (data.js)
 *   - window.BLOOD_TEMPLATES (templates.js)
 *   - window.BLOOD_TITLE_RULES (title-rules.js)
 */
(function () {
  // ===== 关系算子：从 current 节点按 rel 走一步 =====
  // rel 取值：
  //   father / mother / spouse
  //   brother.older / brother.younger / sister.older / sister.younger
  //   son / daughter
  function step(cy, current, rel) {
    const parts = rel.split('.');
    const base = parts[0];
    const modifier = parts[1];

    if (base === 'father' || base === 'mother') {
      const wantGender = base === 'father' ? 'male' : 'female';
      const parents = current.incomers('edge[type="parent_of"]').sources();
      const matched = parents.filter(p => p.data('gender') === wantGender);
      return matched.length > 0 ? { id: matched.first().id() } : null;
    }

    if (base === 'spouse') {
      const sp = current.neighborhood('edge[type="spouse_of"]').filter(n => n.isNode());
      return sp.length > 0 ? { id: sp.first().id() } : null;
    }

    if (base === 'brother' || base === 'sister') {
      const wantGender = base === 'brother' ? 'male' : 'female';
      const parents = current.incomers('edge[type="parent_of"]').sources();
      if (parents.length === 0) return null;
      const siblings = cy.collection();
      let sharedParent = null;
      parents.forEach(p => {
        p.outgoers('edge[type="parent_of"]').targets().forEach(sib => {
          if (sib.id() !== current.id() && sib.data('gender') === wantGender) {
            siblings.merge(sib);
            if (!sharedParent) sharedParent = p.id();
          }
        });
      });
      if (siblings.length === 0) return null;
      let picked = siblings.first();
      if (modifier === 'older' || modifier === 'younger') {
        const myYear = current.data('birth_year') || 2000;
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
      const kids = current.outgoers('edge[type="parent_of"]').targets();
      const matched = kids.filter(k => k.data('gender') === wantGender);
      return matched.length > 0 ? { id: matched.first().id() } : null;
    }

    return null;
  }

  // ===== 自定义节点描述（详情卡片用）=====
  function describeNode(nodeData) {
    const isSelf = !!nodeData.is_self;
    const gender = nodeData.gender === 'male' ? '男' : '女';
    const genDiff = 5 - (nodeData.generation || 5);
    return {
      title: nodeData.name,
      isSelf,
      primaryLabel: '性别',
      primary: gender,
      secondaryLabel: '辈分',
      secondary: (genDiff > 0 ? '+' : '') + genDiff,
      subtitle: isSelf ? '就是你自己' : (nodeData.name),
    };
  }

  // ===== 辈分差（用于答案卡片；可选钩子）=====
  function genDiff(path) {
    let diff = 0;
    for (const s of path) {
      if (s.rel === 'father' || s.rel === 'mother') diff++;
      else if (s.rel === 'son' || s.rel === 'daughter') diff--;
    }
    return diff;
  }

  // ===== LLM 系统 prompt（兜底用，需启动 server）=====
  const SYSTEM_PROMPT = `你是中国亲戚称谓解析器。把用户的自然语言问题解析为图谱路径 JSON。

规则：
- 起点固定为 self
- 关系类型：mother / father / spouse / son / daughter / brother.older / brother.younger / sister.older / sister.younger
- 性别推断：根据最后一步关系，father/brother/son=男，mother/sister/daughter=女
- 辈分差：自己=0，每上走一代父母 +1，每下走一代子女 -1

示例：
用户："我妈的太爷爷"
输出：
{
  "path": [
    {"from": "self", "rel": "mother"},
    {"from": "mother", "rel": "father"},
    {"from": "mother.father", "rel": "father"},
    {"from": "mother.father.father", "rel": "father"}
  ],
  "target_gender": "male",
  "generation_diff": 4
}

注意：
- "表哥"通常指引表兄弟（母亲的兄弟姐妹的孩子，或父亲的姐妹的孩子）
- 若问题与亲戚无关或无法解析，返回 {"path": null, "reason": "..."}
- 输出必须是合法 JSON，无其他文字、无 markdown 代码块`;

  // ===== 注册 =====
  window.registerApp('blood', {
    meta: {
      name: 'blood',
      title: '中国亲戚称谓计算器',
      tagline: '问"我妈的太爷爷"，图谱帮你算关系',
      logo: '族',
      examples: [
        '我妈的太爷爷',
        '我爸爸的爸爸',
        '我爸的哥哥',
        '我舅舅的儿子',
        '我姑姑的儿子',
        '我伯伯的儿子',
      ],
      legend: [
        { kind: 'node', label: '男',   style: { 'background-color': '#3b82f6' }, className: 'male' },
        { kind: 'node', label: '女',   style: { 'background-color': '#ec4899' }, className: 'female' },
        { kind: 'node', label: '自己', style: { 'background-color': '#f59e0b' }, className: 'self' },
        { kind: 'edge', label: '血缘', edgeType: 'parent_of', style: { 'line-color': '#ef4444' }, lineStyle: 'solid' },
        { kind: 'edge', label: '姻亲', edgeType: 'spouse_of', style: { 'line-color': '#ec4899' }, lineStyle: 'dashed' },
      ],
      selfField: 'is_self',
      selfSelector: 'node[is_self]',
    },

    data: window.BLOOD_DATA,

    schema: {
      nodeSelectors: [
        { selector: 'node[gender="male"]',   style: { 'background-color': '#3b82f6' } },
        { selector: 'node[gender="female"]', style: { 'background-color': '#ec4899' } },
        { selector: 'node[is_self]',         style: {
          'background-color': '#f59e0b',
          'width': 48, 'height': 48,
          'border-width': 3, 'border-color': '#fbbf24', 'font-size': 13,
        }},
      ],
      edgeSelectors: [
        { selector: 'edge[type="parent_of"]', style: {
          'line-color': '#ef4444', 'target-arrow-color': '#ef4444',
          'target-arrow-shape': 'triangle', 'arrow-scale': 0.8,
        }},
        { selector: 'edge[type="spouse_of"]', style: {
          'line-color': '#ec4899', 'line-style': 'dashed',
        }},
      ],
      layout: { name: 'dagre', rankDir: 'TB', rankSep: 80, nodeSep: 30, edgeSep: 10 },
      useDagre: true,
    },

    navigator: {
      step,
      supportedRels: [
        'father', 'mother', 'spouse',
        'brother.older', 'brother.younger',
        'sister.older', 'sister.younger',
        'son', 'daughter',
      ],
    },

    parser: {
      templates: window.BLOOD_TEMPLATES,
      systemPrompt: SYSTEM_PROMPT,
      parseErrorMessage: '暂时无法解析："{{q}}"，试试"我妈的太爷爷"或"我爸的哥哥"',
    },

    resolver: {
      title:       window.BLOOD_TITLE_RULES.resolveTitle,
      colloquial:  window.BLOOD_TITLE_RULES.colloquial,
    },

    describeNode,
    genDiff,
  });
})();
