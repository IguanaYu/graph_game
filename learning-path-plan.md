# 计划：学习主题知识图谱 Demo + 泛用 Skill

## Context（为什么做）

用户的演讲主题是**向白领受众科普"图谱是什么"**，用"学习某个技能/学科"作为载体——因为这是白领、家长、兴趣爱好者**三个群体都共鸣**的场景。

明确的目标：
1. **Skill（产出 1，先做）**：把"主题 → 图谱"的工作流封装成 Claude Code Skill，让任何人想学新东西时都能生成自己的图谱。
2. **Demo（产出 2，后做）**：用 skill 实际跑出来的 5 个图谱作为画廊展示。**Demo 本身就是 skill 的产物**——这本身就是 skill 最好的验证和广告。

**关键澄清（用户原话）**：
- **不关心怎么学得更好/更快**，丢弃所有教学法相关的功能（关键路径压缩、学习计划、进度追踪、自测题等）。
- **只关心可视化本身** + **图谱能力展示**——具体就是用图算法去**算**：
  - 哪些是**关键节点**（不学它就断了下游）
  - 哪些节点形成**小社群**（知识关联性高的子图）
  - 以及其他图论意义上的结构特征（PageRank、桥、中介性等）

这个 plan **只覆盖 learning-path**，与现有的 `blood-graph-plan.md`（亲戚称谓计算器）并行存在，但共享渲染基础设施。

---

## 技术选型

| 维度 | 选择 | 理由 |
|---|---|---|
| 输出形态 | **单文件静态 HTML** | 双击即开、可发微信、可嵌 PPT；Skill 产物也是单文件，零外部文件依赖 |
| 可视化库 | **复用 blood-graph 的 vendor/**（cytoscape + dagre + cytoscape-dagre 本地副本）| 项目里已经有可用的本地副本；保持双项目零外部依赖 |
| 渲染器 | **抽 core/renderer.js**（从 blood-graph/assets/graph.js 提炼，保持 blood-graph 外部行为不变）| 一个渲染器两个项目用，避免代码漂移 |
| 社区检测 | **Leiden 优先、Louvain 兜底**（借鉴 graphify 算法选型）| Leiden 比 Louvain 质量更高，但 JS 实现少，准备 graphology-leiden + graphology-communities-louvain 双备份 |
| 边可信度 | 每条边带 `evidence` 字段：`extracted`（硬依赖/客观）/ `inferred`（AI 推测关联）| 借鉴 graphify 的"诚实审计"概念，让用户一眼看出哪些边是教辅书公认 vs 哪些是 AI 拍脑袋 |
| Skill 位置 | **`.claude/skills/learning-path/`**（项目本地） | 用户已确认；跟着项目走 |

---

## 核心架构：基于 blood-graph 抽出共享 `core/`

用户明确指示：「**我们生产的图谱最后通过 blood-graph 的代码来显示，在他的基础上做自己的功能**」。即 blood-graph 已经实现的渲染层我们直接复用，不要重写。

### 现状盘点（blood-graph 已有的）

| 文件 | 作用 | 可复用度 |
|---|---|---|
| `blood-graph/assets/vendor/cytoscape.min.js` | Cytoscape 主库 | ✅ 100% 直接复用 |
| `blood-graph/assets/vendor/dagre.min.js` | DAG 布局算法 | ✅ 100% 直接复用 |
| `blood-graph/assets/vendor/cytoscape-dagre.min.js` | dagre 适配 | ✅ 100% 直接复用 |
| `blood-graph/assets/graph.js` | Cytoscape 初始化 + 模式切换 + 高亮动画 | ⚠️ 70% 复用（QA 路径导航部分不通用） |
| `blood-graph/assets/style.css` | 顶栏 + Q&A 面板 + 画布 + 工具栏 | ⚠️ 60% 复用（Q&A 面板不通用） |
| `blood-graph/assets/qa.js` | LLM QA + 称谓查找 | ❌ blood-graph 专属 |
| `blood-graph/data/family.js` + `title-rules.js` | 家族数据 + 称谓规则 | ❌ blood-graph 专属 |

### 重构方向：抽出 `core/`，blood-graph 和 learning-path 都消费它

```
e:/godot/majiang_tupu/
├── plans/                              # 已存在
├── core/                               # 新增：共享渲染基础设施
│   ├── vendor/                         # ← 从 blood-graph/assets/vendor/ 移过来
│   │   ├── cytoscape.min.js
│   │   ├── dagre.min.js
│   │   └── cytoscape-dagre.min.js
│   ├── renderer.js                     # ← 从 blood-graph/assets/graph.js 提炼通用部分
│   ├── style.css                       # ← 从 blood-graph/assets/style.css 提炼通用部分
│   └── algorithms.js                   # 新增：图算法（PageRank / Articulation / Betweenness / K-core / Louvain）
│
├── blood-graph/                        # 改造：引用 ../core/ 而非本地 vendor
│   ├── index.html
│   ├── assets/
│   │   ├── qa.js                       # blood-graph 专属，保留
│   │   └── blood-style.css             # blood-graph 专属样式（Q&A 面板等），保留
│   └── data/
│       ├── family.js
│       └── title-rules.js
│
├── knowledge-graph/                    # 新增：learning-path demo
│   ├── index.html
│   ├── assets/
│   │   ├── lens.js                     # 7 种 lens 模式定义（learning-path 专属）
│   │   └── kg-style.css                # learning-path 专属样式（算法指标面板等）
│   └── topics/
│       ├── coffee.js
│       ├── badminton.js
│       ├── chemistry.js
│       ├── llm-quant.js
│       └── ruan-kao.js
│
└── .claude/skills/learning-path/
    ├── SKILL.md
    ├── templates/
    │   └── standalone.html             # 内嵌 core/*  + lens.js + topic 数据，单文件输出
    └── prompts/
        └── decompose-topic.md
```

### 提炼 `core/renderer.js` 的边界

从 `blood-graph/assets/graph.js` 抽出**通用部分**到 `core/renderer.js`：

| 通用（搬到 core） | blood-graph 专属（留在 blood-graph） |
|---|---|
| Cytoscape 初始化（container / elements / style / layout）| `navigatePath()`、`stepFromNode()`（QA 路径遍历）|
| 工具栏按钮绑定（fit / zoomIn / zoomOut）| `setMode('blood')` 隐藏 spouse_of 边的领域逻辑 |
| `highlightPath()` / `resetHighlight()`（路径动画）| QA 答案的称谓查找 |
| `tap` 节点 → 触发外部详情回调 | `buildElements()` 中读取 `window.FAMILY`（领域数据）|
| dagre 注册 + breadthfirst 兜底 | `showNodeDetail()` 调用 `window.BG_QA.renderNodeDetail` |
| 模式切换框架（注册模式 → 切换样式）| |

**core/renderer.js 暴露的 API**（让两个项目都能用）：
```js
window.KG = {                              // KG = Knowledge Graph（通用渲染器）
  init({ container, elements, style, layout, onNodeTap }),
  setStyle(cyStyleJson),                   // 动态切换样式（lens 模式用）
  setLayout(layoutOpts),                   // 动态切换布局
  highlightElements(nodeIds, edgeIds),     // 高亮指定元素
  resetHighlight(),
  fit(), zoomIn(), zoomOut(),
  registerMode(name, { apply, reset }),    // 注册一个模式（每个项目自己定义 apply/reset）
  setMode(name),                           // 切换模式
  getCy(),
};
```

### 提炼 `core/style.css` 的边界

| 通用（搬到 core） | blood-graph 专属（留在 blood-graph） |
|---|---|
| `:root` CSS 变量（--bg / --bg-panel / --accent 等）| `.qa-panel` / `.qa-input-wrap` / `.answer-card` |
| `.topbar` / `.brand` / `.modes button` | `.examples` / `.history` / `.path-step` |
| `.layout` 网格 | `.answer-gender.male/.female` |
| `.canvas-wrap` / `#cy` / `.canvas-tools` | `.legend-swatch.male/.female/.self` |
| `.status-banner` | |

learning-path 端再追加 `kg-style.css`：lens-switcher（7 按钮）+ info-panel（跨算法指标）+ overlay-stats + search-wrap。

### blood-graph 改造影响评估

| 改造项 | 风险 | 缓解 |
|---|---|---|
| `vendor/` 从 `blood-graph/assets/vendor/` 移到 `core/vendor/` | 低（只是路径变化）| blood-graph/index.html 的 `<script src>` 改成 `../core/vendor/...` |
| `graph.js` 拆成 `core/renderer.js`（通用）+ `blood-graph/assets/blood-app.js`（专属）| 中（要保证 API 兼容）| 保留 `window.BG` 命名空间作为 facade，blood-graph 内部行为不变 |
| `style.css` 拆成 `core/style.css` + `blood-graph/assets/blood-style.css` | 低 | 视觉上完全不变 |

**关键原则**：blood-graph 改造后**外部行为 100% 一致**——同样的家谱、同样的 QA、同样的高亮动画、同样的视觉。只是底层从"自带 vendor/renderer/style"变成"用 core/vendor + core/renderer"。

---

## 顺序倒过来的核心逻辑

> 用户的关键洞察：**先做 skill，再用 skill 生成 demo 网页，反过来验证 skill 的效果。**
> 再加上：**复用 blood-graph 的渲染代码**，避免重写。

执行顺序变成：

0. **Phase 0（新增）**：从 blood-graph 抽出共享 `core/`（vendor + renderer + style），blood-graph 改造为消费 core，回归验证行为不变
1. **Phase 1**：基于 core 构建 learning-path 的算法 + lens 系统 + 测试数据，跑通 7 个 lens
2. **Phase 2**：把 core/* + lens 内联进 `standalone.html` 模板 + 写 SKILL.md / prompt / example
3. **Phase 3**：**调用 skill 生成 5 个主题**——这 5 个 HTML 文件就是 demo 内容
4. **Phase 4**：写一个 gallery 入口（`index.html`），把 5 个 skill 产物串成画廊
5. **Phase 5**：用一个**新主题**（如「学摄影」「学麻将」）跑一遍 skill，验证 skill 对没见过的主题也能工作

---

## 产出 1：Skill `.claude/skills/learning-path/`

### Skill 文件结构

```
.claude/skills/learning-path/
├── SKILL.md                       # 工作流 + 触发条件 + 数据约定
├── templates/
│   ├── standalone.html            # 单文件输出模板（内联 core/* + lens.js + kg-style.css + 占位符）
│   └── build-template.sh          # 把 core/* + lens.js + kg-style.css 内联进 standalone.html 的脚本
├── prompts/
│   └── decompose-topic.md         # 解构主题用的 LLM prompt 模板
├── examples/
│   └── coffee.example.md          # 一个完整的示例（输入 + 输出 JSON + 解释）
└── reference/
    └── lens-modes.md              # 7 个 lens 模式的说明（用户参考）
```

> **维护方式**：当 `core/renderer.js` / `core/algorithms.js` / `knowledge-graph/assets/lens.js` 有更新时，跑一次 `templates/build-template.sh` 重新生成 `standalone.html`。日常 skill 调用只读 `standalone.html`，不依赖 core/ 源文件。

### standalone.html 模板设计

这是 skill 的**唯一产物模板**，单文件、零外部文件依赖。**所有依赖都内联**（包括从 `core/` 抽出来的 renderer + algorithms + style），打开即可用：

```html
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <title>{{TOPIC_TITLE}} · 知识图谱</title>
  <style>
    /* === 内联：core/style.css（blood-graph 风格基底） === */
    /* === 内联：knowledge-graph/assets/kg-style.css（lens/info-panel/overlay-stats） === */
  </style>
  <script>
    /* === 内联：core/vendor/cytoscape.min.js === */
    /* === 内联：core/vendor/dagre.min.js === */
    /* === 内联：core/vendor/cytoscape-dagre.min.js === */
    /* === 内联：core/vendor/graphology.min.js === */        <!-- 新增，用于 Leiden/Louvain -->
    /* === 内联：core/vendor/graphology-communities-louvain.min.js === */
  </script>
</head>
<body>
  <!-- HTML 骨架：顶栏 + 主画布 + 右侧详情面板（参考"HTML 骨架"小节）-->

  <!-- 嵌入的主题数据（skill 唯一替换的地方）-->
  <script>
    window.TOPIC_DATA = {
      id: "{{TOPIC_ID}}",
      title: "{{TOPIC_TITLE}}",
      description: "{{TOPIC_DESCRIPTION}}",
      graphType: "{{GRAPH_TYPE}}",
      defaultLayout: "{{DEFAULT_LAYOUT}}",
      nodes: /* {{NODES_JSON}} */,
      edges: /* {{EDGES_JSON}} */
    };
  </script>

  <!-- 内联脚本：renderer + algorithms + lens -->
  <script>/* === core/renderer.js 内联 === */</script>
  <script>/* === core/algorithms.js 内联 === */</script>
  <script>/* === knowledge-graph/assets/lens.js 内联 === */</script>
  <script>
    // bootstrap：等 DOM ready 后初始化
    KG.init({
      container: document.getElementById('cy'),
      data: window.TOPIC_DATA,
      onNodeTap: (data) => renderNodeDetail(data)
    });
    // 注册 7 个 lens 模式
    Object.values(LensModes).forEach(m => KG.registerMode(m.name, m));
    KG.setMode('full');
  </script>
</body>
</html>
```

**Skill 的工作就是**：
1. 用 LLM 生成 `nodes` + `edges` JSON
2. 校验无环（拓扑排序）
3. 把 JSON 填进 `window.TOPIC_DATA` 占位符
4. 把 `{{TOPIC_ID}}` / `{{TOPIC_TITLE}}` 等字符串占位符替换掉
5. 输出单文件 HTML

模板本身（vendor / renderer / algorithms / lens / style）是**预渲染好的静态内容**，skill 不需要改它们。

### SKILL.md 核心内容

- **name**: `learning-path`
- **description**: 当用户想可视化某个学习主题的知识结构、生成知识图谱时使用
- **触发关键词**：`learning-path`、`学 XX 图谱`、`知识图谱`、`学习路线可视化`
- **工作流步骤**：
  1. 接收主题（自然语言）
  2. 用 `prompts/decompose-topic.md` 模板生成结构化 JSON 数据
  3. 用拓扑排序校验 `requires` 边无环
  4. 把 JSON 嵌入 `templates/standalone.html` 的 `window.TOPIC_DATA` 占位符处
  5. 输出文件到 `output/<topic-id>.html`（或用户指定路径）
  6. 告诉用户文件路径，并简述这个主题的关键发现（关键节点 / 社群数）
- **数据约定**：
  - 节点 20-40 个
  - 边类型仅 3 种：`requires`（硬依赖）/ `recommends`（软依赖）/ `related_to`（关联）
  - 节点必填字段：`id` / `label` / `description`；可选：`category`
  - 命名：节点 id 用 kebab-case 英文（如 `v60-brew`），label 用中文
- **产物约定**：
  - 单文件 HTML
  - 文件大小 < 500KB
  - 双击即开
  - 不依赖任何本地文件

### 主题数据格式（skill 输出的 JSON）

```js
{
  id: "coffee",
  title: "手冲咖啡",
  icon: "☕",
  category: "lifestyle",            // lifestyle / academic / tech
  graphType: "dag",                 // dag / hierarchical / network
  description: "从豆子到一杯咖啡的所有知识点",
  defaultLayout: "dagre",           // dagre / cose-bilkent / concentric
  nodes: [
    { id: "beans", label: "咖啡豆基础", category: "基础", description: "..." },
    // ...
  ],
  edges: [
    // evidence 字段：extracted（公认/教辅书/客观）/ inferred（AI 推测）
    { source: "beans", target: "grinding", type: "requires", evidence: "extracted" },
    { source: "roast", target: "beans",    type: "related_to", evidence: "inferred" }
  ]
}
```

**边类型 + 可信度组合的视觉表达**：
- `requires` + `extracted`：粗实线（公认的硬依赖）
- `requires` + `inferred`：细实线（AI 推测的硬依赖，让用户判断）
- `recommends` + `extracted`：粗虚线
- `recommends` + `inferred`：细虚线
- `related_to` + `*`：点线（弱关联）

**节点不带** difficulty / hours / verify / resources —— 用户明确说不要教学法相关字段。

---

## 产出 2：Demo Gallery `knowledge-graph/`

### 文件结构（5 个主题都是 skill 跑出来的产物）

```
knowledge-graph/
├── index.html                      # Gallery 入口（topic switcher，可以 iframe 嵌入 5 个产物）
├── topics/                         # ← 全部由 /learning-path 生成
│   ├── coffee.html
│   ├── badminton.html
│   ├── chemistry.html
│   ├── llm-quant.html
│   └── ruan-kao.html
└── README.md                       # 说明"所有图谱均由 /learning-path 生成"
```

### Gallery 入口设计

`index.html` 是一个轻量的导航壳：
- 顶栏：标题 + 简介（"所有图谱均由 /learning-path skill 生成"）
- 左侧：5 个主题卡片（带 icon + 标题 + 节点数 + 关键节点数）
- 主区域：iframe 加载选中的主题 HTML
- 演讲时：既可以单开 topic HTML 全屏演示，也可以在 gallery 里切换

### 主题（5 个，用户已确认）

| # | 主题 | 图谱结构 | 主要边类型 | 预估节点数 |
|---|---|---|---|---|
| 1 | **手冲咖啡** | DAG | `requires` / `recommends` | ~25 |
| 2 | **羽毛球** | DAG（动作递进） | `requires` / `recommends` | ~25 |
| 3 | **初中化学** | 层级树 + 横向关联 | `parent_of` / `related_to` | ~30 |
| 4 | **LLM 量化** | 技术栈汇聚图 | `requires` / `related_to` | ~25 |
| 5 | **软考** | 层级树 | `parent_of` / `requires` | ~35 |

---

## 核心特性：图算法 Lens 系统（在 standalone.html 里）

这是整个项目（skill + demo）的灵魂——**用图算法在同一张图上揭示不同结构**。

| Lens 模式 | 算法 | 视觉表达 | 揭示什么 |
|---|---|---|---|
| **完整图** | 无 | 基线呈现 | 看清整体结构 |
| **🔑 关键节点** | **Articulation Points**（Tarjan）| 红色脉冲 + 警示图标 | 「不学这个节点，下游 N 个节点全断」 |
| **🌐 知识社群** | **Leiden 优先 / Louvain 兜底** | 每个社群一种颜色 + 半透明背景晕 | 「这些节点构成一个知识簇」 |
| **⭐ 重要性** | **PageRank** | 节点大小映射分数 | 「整个图谱的中心是这几个」 |
| **🌉 桥梁节点** | **Betweenness Centrality** | 节点边框粗细映射 | 「连接不同社群的中介」 |
| **🛣️ 关键边** | **Bridges**（Tarjan） | 边红色加粗 | 「去掉这条依赖，社群分裂」 |
| **🎯 核心圈层** | **K-core decomposition** | 同心圆分层布局 | 「核心圈 vs 边缘圈」 |

**交互**：
- 顶部 lens 切换栏 → 一键切换算法视角
- 点击节点 → 右侧面板显示该节点在**所有算法下的指标**（PageRank 分数、所属社群、k-core 层级、是否为关键节点等）
- Hover 节点 → 高亮同社群 + 直接邻居
- 右下角缩放/适配控件
- 可切换布局（依赖视图 dagre / 力导向 cose-bilkent / 同心圆 concentric）

---

## 视觉设计规范（基于 blood-graph + 借鉴 graphify 点缀）

> **重要**：基础视觉**完全继承 blood-graph 的 style.css**（亮色主题、CSS 变量系统、顶栏 + 主画布 + 侧栏布局），不重写。下面只描述**新增的点缀**——主要借鉴 graphify 的几个高级感技巧（渐变标题、分层阴影、半透明浮层），叠在 blood-graph 风格之上。

### 保留 blood-graph 的基底（不改动）

```css
:root {
  --bg: #fafbfc;            /* 主背景 */
  --bg-panel: #ffffff;       /* 面板背景 */
  --bg-soft: #f4f6f8;
  --border: #e4e8ec;
  --text: #1f2937;
  --text-soft: #6b7280;
  --text-mute: #9ca3af;
  --accent: #3b82f6;         /* 主强调蓝 */
  --accent-soft: #dbeafe;
  --shadow: 0 1px 3px rgba(0,0,0,.06), 0 1px 2px rgba(0,0,0,.04);
  --shadow-lg: 0 10px 25px rgba(0,0,0,.08), 0 5px 10px rgba(0,0,0,.04);
  /* blood-graph 的领域色（male/female/self/blood/spouse）保留，learning-path 不用 */
}
```

### 新增的 graphify 风格调色板（叠在 blood-graph 之上）

```css
:root {
  /* 算法 lens 专用色 */
  --warn:         #fbbf24;   /* 关键节点（Articulation Point）：琥珀黄脉冲 */
  --warn-soft:    #fef3c7;
  --err:          #f87171;   /* 危险/桥边 */
  --ok:           #34d399;
  --accent-grad:  #a78bfa;   /* 标题渐变配对色（淡紫）*/

  /* 社群色板（Tableau 10，感知均匀）—— 用于 community lens + 图例 */
  --community-1:  #4E79A7;
  --community-2:  #F28E2B;
  --community-3:  #E15759;
  --community-4:  #76B7B2;
  --community-5:  #59A14F;
  --community-6:  #EDC948;
  --community-7:  #B07AA1;
  --community-8:  #FF9DA7;
  --community-9:  #9C755F;
  --community-10: #BAB0AC;
}
```

### 借鉴 graphify 的 3 个点缀（叠在 blood-graph 之上）

**点缀 1：渐变标题**（让首屏有"高级感"，不破坏 blood-graph 的顶栏结构）
```css
.brand h1 {
  /* blood-graph 原本：font-size: 16px; font-weight: 600; */
  /* learning-path 叠加：渐变文字 */
  background: linear-gradient(135deg, var(--accent) 0%, var(--accent-grad) 100%);
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
  background-clip: text;
}
```

**点缀 2：半透明浮层 + 强阴影**（左上角统计 / 右下角工具栏）
```css
.overlay-stats, .canvas-tools {
  /* blood-graph 已有：background: var(--bg-panel); box-shadow: var(--shadow); */
  /* learning-path 叠加：玻璃质感 */
  background: rgba(255, 255, 255, 0.92);
  backdrop-filter: blur(8px);
  box-shadow: 0 8px 24px rgba(0,0,0,0.10);
}
```

**点缀 3：节点脉冲动画**（关键节点 lens 模式专属，blood-graph 没有）
```css
/* 通过 Cytoscape 的 cy.style().animation() 或 CSS @keyframes 实现 */
@keyframes pulse-warn {
  0%, 100% { box-shadow: 0 0 0 0 rgba(251, 191, 36, 0.6); }
  50%      { box-shadow: 0 0 0 12px rgba(251, 191, 36, 0); }
}
```

### blood-graph 没做、learning-path 要加的视觉元素

| 元素 | 描述 | 在哪个文件 |
|---|---|---|
| **lens-switcher**（7 个算法 lens 按钮）| 顶栏右侧，比 blood-graph 的 3 模式更多 | `kg-style.css` |
| **info-panel**（节点跨算法指标面板）| 右侧栏，显示 PageRank / 社群 / k-core 等 | `kg-style.css` |
| **overlay-stats**（画布左上角统计）| 节点数 / 边数 / 关键节点数 | `kg-style.css` |
| **legend-filter**（社群图例可点击过滤）| 右侧栏底部，复选框样式 | `kg-style.css` |
| **search-wrap**（实时搜索）| 右侧栏顶部 | `kg-style.css` |
| **社群背景晕**（半透明色块圈社群）| 用 Cytoscape compound nodes 实现 | `lens.js` 里动态生成 |

### HTML 骨架（基于 blood-graph，扩展右侧栏）

```html
<!-- 顶栏：blood-graph 风格 + 7 个 lens 按钮 -->
<header class="topbar">
  <div class="brand">
    <span class="logo">◆</span>
    <div>
      <h1>知识图谱 · {{TOPIC_TITLE}}</h1>     <!-- 渐变文字 -->
      <p class="tagline">{{TOPIC_DESCRIPTION}}</p>
    </div>
  </div>
  <nav class="modes lens-switcher">            <!-- 7 个 lens -->
    <button data-lens="full" class="active">完整图</button>
    <button data-lens="articulation">🔑 关键节点</button>
    <button data-lens="community">🌐 知识社群</button>
    <button data-lens="pagerank">⭐ 重要性</button>
    <button data-lens="betweenness">🌉 桥梁节点</button>
    <button data-lens="bridge">🛣️ 关键边</button>
    <button data-lens="kcore">🎯 核心圈层</button>
  </nav>
</header>

<!-- 主体：blood-graph 是 380px Q&A + 画布；learning-path 是画布 + 320px 详情 -->
<main class="layout">
  <section class="canvas-wrap">
    <div id="cy"></div>
    <div class="overlay-stats">                <!-- 新增：左上角统计 -->
      <div>节点 <strong id="stat-nodes">25</strong></div>
      <div>边 <strong id="stat-edges">34</strong></div>
      <div>关键节点 <strong id="stat-articulation">3</strong></div>
    </div>
    <div class="canvas-tools">                 <!-- blood-graph 已有 -->
      <button id="btnFit">⤢</button>
      <button id="btnZoomIn">+</button>
      <button id="btnZoomOut">−</button>
    </div>
  </section>

  <aside class="detail-panel">                 <!-- 新增：右侧详情 -->
    <div class="search-wrap">...</div>
    <div class="info-panel">...</div>
    <div class="legend-filter">...</div>
  </aside>
</main>
```

---

## 实施步骤（Skill-First + 复用 blood-graph）

| Phase | # | 任务 | 关键文件 | 预估 |
|---|---|---|---|---|
| **0** | 1 | **抽 core/**：把 `blood-graph/assets/vendor/` 整个拷贝到 `core/vendor/` | `core/vendor/*` | 10min |
| **0** | 2 | **抽 core/renderer.js**：从 `blood-graph/assets/graph.js` 提炼通用部分（init / setStyle / setLayout / highlight / registerMode / setMode / 工具栏），保留 blood-graph 专属的 navigatePath/stepFromNode 在 `blood-graph/assets/blood-app.js` | `core/renderer.js` + `blood-graph/assets/blood-app.js` | 90min |
| **0** | 3 | **抽 core/style.css**：从 `blood-graph/assets/style.css` 拆出通用部分（topbar / brand / modes / canvas / canvas-tools / status-banner），保留 blood-graph 专属样式（qa-panel / answer-card 等）在 `blood-graph/assets/blood-style.css` | `core/style.css` + `blood-graph/assets/blood-style.css` | 60min |
| **0** | 4 | **改造 blood-graph**：`index.html` 引用 `../core/vendor/` + `../core/renderer.js` + `../core/style.css`，保留 `blood-app.js` + `blood-style.css` + 数据文件 | `blood-graph/index.html` | 30min |
| **0** | 5 | **回归验证 blood-graph**：双击打开，QA、家谱、模式切换、路径动画全部和原来一样 | （验证步骤） | 30min |
| **1** | 6 | 实现 `core/algorithms.js`（PageRank / Articulation / Bridges / Betweenness / K-core + 接入 graphology-leiden/louvain）| `core/algorithms.js` | 90min |
| **1** | 7 | 实现 `knowledge-graph/assets/lens.js`（7 种 lens 模式，每种注册到 core/renderer 的 `registerMode`）| `knowledge-graph/assets/lens.js` | 90min |
| **1** | 8 | 写 `knowledge-graph/assets/kg-style.css`（lens-switcher / info-panel / overlay-stats / legend-filter / 脉冲动画 / 社群背景晕 / 渐变标题）| `knowledge-graph/assets/kg-style.css` | 60min |
| **1** | 9 | 写 `knowledge-graph/index.html`：顶栏 + 主画布 + 右侧栏，引入 `../core/*` + `assets/lens.js` + `assets/kg-style.css` + 一个测试 topic 数据 | `knowledge-graph/index.html` | 60min |
| **1** | 10 | 跑通 7 个 lens + 节点详情面板（用编造的测试数据） | （验证步骤） | 30min |
| **2** | 11 | 把 `core/* + lens.js + kg-style.css` 合并内联到 `templates/standalone.html`，留出 `window.TOPIC_DATA = {{DATA}}` 占位 | `templates/standalone.html` | 60min |
| **2** | 12 | 写 `SKILL.md`（触发词 / 工作流 / 数据约定 / 产物约定） | `SKILL.md` | 30min |
| **2** | 13 | 写 `prompts/decompose-topic.md`（解构主题用的 prompt 模板） | `prompts/decompose-topic.md` | 30min |
| **2** | 14 | 写 `examples/coffee.example.md`（完整示例供 Claude 参考） | `examples/coffee.example.md` | 30min |
| **3** | 15 | **第一次调用 skill**：生成「手冲咖啡」→ `knowledge-graph/topics/coffee.html` | （skill 生成） | 30min |
| **3** | 16 | 在咖啡图谱上人工抽查 7 个 lens 的算法正确性（手算验证关键节点、社群等） | （验证步骤） | 30min |
| **3** | 17 | 调用 skill 生成剩下 4 个主题：羽毛球 / 化学初中 / LLM 量化 / 软考 | `topics/*.html` × 4 | 120min |
| **4** | 18 | 写 gallery 入口 `knowledge-graph/index.html`（topic switcher + iframe 加载 5 个主题）| `knowledge-graph/index.html` | 30min |
| **4** | 19 | 写 README，诚实标注"所有图谱由 /learning-path 生成 + 基于 blood-graph 渲染器" | `README.md` | 15min |
| **5** | 20 | **最终验证**：调用 skill 生成一个新主题（如「学摄影」或「学吉他」） | （skill 生成） | 30min |

总计约 16-17 小时，可分 3-4 天。比之前多了 Phase 0 的 4 小时（提炼 core + 回归验证 blood-graph）。

---

## 验证（如何确认做完了）

### Core 抽取验证（Phase 0 结束，最关键）
- [ ] blood-graph 双击打开无报错
- [ ] blood-graph 的 QA 功能完全和原来一样（试 5 个示例问题）
- [ ] 路径高亮动画、模式切换（完整图/路径/仅血缘）行为一致
- [ ] 视觉上和重构前**像素级一致**（顶栏 / Q&A 面板 / 画布 / 图例）
- [ ] blood-graph 的代码不再有 vendor/renderer/style 副本，全部走 `../core/`

### Standalone 模板验证（Phase 1 结束）
- [ ] 用测试数据能跑通所有 7 个 lens 模式
- [ ] 切换 lens 时只有视觉变化，不重新布局（保留用户视角）
- [ ] 点击节点 → 详情面板正确显示所有算法指标
- [ ] 算法实现正确（手算抽查）：
  - Articulation Points：找到的节点确实"删了就分裂"
  - Leiden/Louvain：社群在视觉上确实聚集
  - PageRank：高分节点确实是结构中心
- [ ] 没有控制台报错

### Skill 验证（Phase 2 结束）
- [ ] 触发 `/learning-path 学 XX`，skill 能识别并执行
- [ ] 生成的 HTML 是单文件，双击在浏览器打开无报错
- [ ] 文件大小 < 500KB
- [ ] 生成的 JSON 通过拓扑排序校验（无环）
- [ ] 数据格式符合 SKILL.md 的约定

### Demo Gallery 验证（Phase 4 结束）
- [ ] 5 个主题都生成成功，双击打开无报错
- [ ] Gallery index.html 能切换主题（iframe 加载）
- [ ] 每个主题至少 20 个节点
- [ ] README 准确描述了 skill 的作用

### 闭环验证（Phase 5 结束）
- [ ] 用一个 skill 没见过的新主题（如「学摄影」）调用 skill
- [ ] 输出的 HTML 在浏览器打开正常
- [ ] 7 个 lens 都工作
- [ ] 这一步是 **skill 真的泛用的最终证明**

---

## 明确不做的事（Out of Scope）

- ❌ 学习进度追踪、勾选"已掌握"、规划学习时间
- ❌ 关键路径算法（CPM）—— 那是"怎么学得快"的范畴
- ❌ 节点的 difficulty / hours / verify / resources 字段
- ❌ 多主题合并、跨主题桥接
- ❌ 后端、数据库、多用户
- ❌ 移动端适配（桌面优先即可）
- ❌ 把 blood-graph 的功能并入 learning-path —— 两个 demo 独立存在
