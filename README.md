# 图谱平台（Graph Platform）

一个**通用图谱展示 + 自然语言问答**平台。任何领域的图谱只要按 [GraphApp 接口](#graphapp-接口规范)写一份 manifest，就能复用全部 UI、渲染、路径动画、Q&A 流程。

首个接入的应用是 **blood**（中国亲戚称谓计算器），见 `apps/blood/`。

---

## 快速开始

```bash
# 直接打开（默认加载 blood 应用）
open index.html

# 或选择具体应用
open 'index.html?app=blood'

# 启动 LLM 中转服务（可选；不启动时只用关键词解析）
cd server && npm install && npm start
```

---

## 目录结构

```
.
├── index.html                    # 平台入口（?app=<name> 选应用）
├── README.md                     # 本文件（接口规范 + 教程）
├── assets/
│   ├── style.css                 # 通用样式
│   ├── vendor/                   # cytoscape / dagre 库
│   └── core/                     # ★ 平台核心（与领域无关）
│       ├── platform.js           # 应用加载器 + URL 路由
│       ├── graph.js              # Cytoscape 渲染 + 路径动画
│       └── qa.js                 # Q&A 流程编排
├── apps/                         # ★ 所有具体图谱应用
│   └── blood/                    # 首个 app：亲戚图谱
│       ├── manifest.js           # registerApp('blood', { ... })
│       ├── data.js               # 节点 + 边
│       ├── title-rules.js        # 路径 → 称谓
│       └── templates.js          # 中文问句正则 → 路径
└── server/                       # 可选：LLM 中转
    └── index.js
```

---

## GraphApp 接口规范

每个 app 通过 `window.registerApp(name, manifest)` 注册。manifest 必须实现以下字段。

### 必填字段

#### `meta` — UI 元信息（驱动标题、示例、图例等）

```js
meta: {
  name: 'blood',                                        // 内部标识（也用作 LLM ?app= 参数）
  title: '中国亲戚称谓计算器',                            // document.title + 顶部标题
  tagline: '问"我妈的太爷爷"，图谱帮你算关系',            // 顶部副标题
  logo: '族',                                            // 顶部 logo 字
  examples: ['我妈的太爷爷', '我爸爸的爸爸', ...],        // 示例问题
  legend: [                                              // 图例（与 schema 同色）
    { kind: 'node', label: '男',   style: { 'background-color': '#3b82f6' }, className: 'male' },
    { kind: 'edge', label: '血缘', edgeType: 'parent_of', style: { 'line-color': '#ef4444' }, lineStyle: 'solid' },
  ],
  selfField: 'is_self',                                  // 哪个字段标记"自己"节点
  selfSelector: 'node[is_self]',                         // Cytoscape 选择器，匹配 self 节点
}
```

#### `data` — 图谱数据

```js
data: {
  nodes: [
    { id: 'self', name: '自己', gender: 'male', is_self: true, /* 自由字段 */ },
    { id: 'mother', name: '母亲', gender: 'female', /* ... */ },
  ],
  edges: [
    { source: 'mother', target: 'self', type: 'parent_of' },
    { source: 'father', target: 'mother', type: 'spouse_of' },
  ],
}
```

节点/边的字段除 `id` / `source` / `target` / `type` 外完全自由——app 自己的 schema/navigator/resolver 用得上即可。

#### `schema` — Cytoscape 样式与布局

```js
schema: {
  nodeSelectors: [
    { selector: 'node[gender="male"]',   style: { 'background-color': '#3b82f6' } },
    { selector: 'node[gender="female"]', style: { 'background-color': '#ec4899' } },
  ],
  edgeSelectors: [
    { selector: 'edge[type="parent_of"]', style: { 'line-color': '#ef4444', 'target-arrow-shape': 'triangle' } },
    { selector: 'edge[type="spouse_of"]', style: { 'line-color': '#ec4899', 'line-style': 'dashed' } },
  ],
  layout: { name: 'dagre', rankDir: 'TB', rankSep: 80, nodeSep: 30 },
  useDagre: true,   // 是否尝试注册 dagre；false 时直接用 breadthfirst
}
```

平台层会自动附加"基础节点/边样式"和"路径高亮样式"（`.path-node` / `.path-node-target` / `.path-edge` / `.dimmed`）。App 的选择器在基础样式之后注入，可以覆盖默认色。

#### `navigator` — 怎么按关系算子走一步（核心抽象）

```js
navigator: {
  // 参数：cy 实例 + 当前 Cytoscape 节点 + rel 字符串（如 'mother' / 'brother.older'）
  // 返回：{ id: 'xxx' } 或 { id: 'xxx', via: 'yyy' } 或 null
  //   - id：下一步要跳到的节点
  //   - via：可选中间节点（当 source→target 没有直接边时，平台会在可视化中插入它）
  step: (cy, current, rel) => {
    if (rel === 'father') {
      const parents = current.incomers('edge[type="parent_of"]').sources();
      const f = parents.filter(p => p.data('gender') === 'male');
      return f.length > 0 ? { id: f.first().id() } : null;
    }
    if (rel === 'brother.older') {
      // 找共享父母，按 birth_year 过滤年长
      // ...
      return { id: '...', via: 'father' };  // via = 共享父母，让路径连续
    }
    return null;
  },
  supportedRels: ['father', 'mother', 'brother.older', /* ... */],
}
```

**`via` 字段的语义**：当 `current → next` 之间没有直接边（典型：兄弟姐妹），平台会沿 `current → via → next` 渲染路径。`via` 通常是两者的共享祖先（父母）。

#### `parser` — 自然语言 → 路径

```js
parser: {
  // 模板数组：正则 + 路径 + 目标性别
  templates: [
    { re: /^我妈$/, path: [{ rel: 'mother' }], gender: 'female' },
    { re: /^我爸的哥哥$/, path: [{ rel: 'father' }, { rel: 'brother.older' }], gender: 'male' },
    // ...
  ],
  // LLM 兜底的 system prompt（平台调本地服务 /qa 时用）
  systemPrompt: '你是中国亲戚称谓解析器...',
  // 解析失败的提示文案，{{q}} 会替换为用户输入
  parseErrorMessage: '暂时无法解析："{{q}}"，试试"我妈的太爷爷"',
}
```

#### `resolver` — 路径 → 显示标签

```js
resolver: {
  // 路径 + 目标性别 → 正式称谓（"外高祖父"）或 null
  title:      (path, targetGender) => '...',
  // 正式称谓 → 口语称谓（"祖父" → "爷爷"），无映射时原样返回
  colloquial: (formal) => COLLOQUIAL[formal] || formal,
}
```

### 可选字段

#### `describeNode(nodeData)` — 节点详情卡片自定义

点击节点时，平台会把节点 data 传给 `describeNode`，渲染到答案卡片：

```js
describeNode: (nodeData) => ({
  title: nodeData.name,
  isSelf: !!nodeData.is_self,
  primaryLabel: '性别',       primary: '男',
  secondaryLabel: '辈分',     secondary: '+1',
  subtitle: '与自己的关系描述',
})
```

不实现时，平台默认只显示节点 name。

#### `genDiff(path)` — 辈分差自定义

```js
genDiff: (path) => {
  let diff = 0;
  for (const s of path) {
    if (s.rel === 'father' || s.rel === 'mother') diff++;
    else if (s.rel === 'son' || s.rel === 'daughter') diff--;
  }
  return diff;
}
```

不实现时，平台用上面这个默认实现（按 `father/mother` +1、`son/daughter` -1 推断）。

---

## 平台层 API（供 app 调用）

```js
window.GRAPH.init(app)              // 初始化图谱
window.GRAPH.navigatePath(path)     // 按路径走图，返回节点 ID 数组（含 via）
window.GRAPH.highlightPath(ids)     // 高亮路径动画
window.GRAPH.resetHighlight()       // 清除高亮
window.GRAPH.showNodeDetail(id)     // 单独显示某节点详情
window.GRAPH.setMode(mode)          // 切换模式：'full' / 'path' / 'blood'
window.GRAPH.getCy()                // 取 cytoscape 实例

window.GRAPH_QA.init(app)           // 初始化 Q&A
window.GRAPH_QA.ask(question)       // 提问入口
window.GRAPH_QA.renderNodeDetail(d) // 节点详情（被 GRAPH 调用）

window.GRAPH_PLATFORM.apps          // 已注册的 app 字典
```

---

## 教程：从零写一个新 app

以"技能依赖 DAG"为例。

### 1. 建目录

```
apps/skill/
├── manifest.js
├── data.js
├── templates.js        # 可选：自然语言模板
└── rules.js            # 可选：领域专用算法
```

### 2. 写 `data.js`

```js
window.SKILL_DATA = {
  nodes: [
    { id: 'js',     name: 'JavaScript', category: 'lang',   difficulty: 2 },
    { id: 'react',  name: 'React',      category: 'lib',    difficulty: 3 },
    { id: 'nextjs', name: 'Next.js',    category: 'framework', difficulty: 4 },
  ],
  edges: [
    { source: 'js',    target: 'react',  type: 'required_for' },
    { source: 'react', target: 'nextjs', type: 'required_for' },
  ],
};
```

### 3. 写 `manifest.js`

```js
(function () {
  function step(cy, current, rel) {
    if (rel === 'depends_on') {
      const deps = current.incomers('edge[type="required_for"]').sources();
      return deps.length > 0 ? { id: deps.first().id() } : null;
    }
    if (rel === 'enables') {
      const targets = current.outgoers('edge[type="required_for"]').targets();
      return targets.length > 0 ? { id: targets.first().id() } : null;
    }
    return null;
  }

  window.registerApp('skill', {
    meta: {
      name: 'skill',
      title: '技能依赖图谱',
      tagline: '学 JavaScript 之前要会什么？图谱告诉你',
      logo: '技',
      examples: ['学 Next.js 要先学什么', 'JS 能解锁什么'],
      legend: [
        { kind: 'node', label: '语言',     style: { 'background-color': '#3b82f6' } },
        { kind: 'node', label: '框架',     style: { 'background-color': '#10b981' } },
        { kind: 'edge', label: '依赖',     edgeType: 'required_for', style: { 'line-color': '#6366f1' }, lineStyle: 'solid' },
      ],
    },
    data: window.SKILL_DATA,
    schema: {
      nodeSelectors: [
        { selector: 'node[category="lang"]',       style: { 'background-color': '#3b82f6' } },
        { selector: 'node[category="lib"]',        style: { 'background-color': '#f59e0b' } },
        { selector: 'node[category="framework"]',  style: { 'background-color': '#10b981' } },
      ],
      edgeSelectors: [
        { selector: 'edge[type="required_for"]', style: {
          'line-color': '#6366f1', 'target-arrow-color': '#6366f1',
          'target-arrow-shape': 'triangle',
        }},
      ],
      layout: { name: 'dagre', rankDir: 'TB', rankSep: 60, nodeSep: 30 },
    },
    navigator: { step, supportedRels: ['depends_on', 'enables'] },
    parser: {
      templates: [
        { re: /^学\s*(.+?)\s*要先学什么$/, path: [{ rel: 'depends_on' }], /* 自定义 */ },
      ],
      systemPrompt: '你是技能依赖解析器...',
      parseErrorMessage: '听不懂，试试"学 Next.js 要先学什么"',
    },
    resolver: {
      title: (path, targetGender) => '前置技能',  // 简化：固定文案
      colloquial: (s) => s,
    },
  });
})();
```

### 4. 在 `index.html` 加载

```html
<script src="apps/skill/data.js"></script>
<script src="apps/skill/manifest.js"></script>
```

### 5. 访问

```
index.html?app=skill
```

完成。无需改动 `assets/core/` 一行代码。

---

## 设计取舍

- **平台"只调钩子，不写领域逻辑"**——所有亲戚/技能/医疗等专用知识在 app 里。
- **钩子接收 cy 实例和原始数据**，不接收平台内部状态（耦合低，便于测试）。
- **单文件 manifest**——便于演讲场景手抄/复制；不强制 TypeScript，注释规范即可。
- **URL 路由用 `?app=`**——单页足够，不引入 SPA 框架。
- **`describeNode` 是可选的**——不实现时平台走默认（只显示节点 name），降低接入门槛。
