/**
 * Node 中转服务：前端 → 本服务 → 火山引擎 ARK Coding Plan
 *
 * Coding Plan 走 Anthropic 兼容协议：
 *   base URL: https://ark.cn-beijing.volces.com/api/coding
 *   auth: Authorization Bearer <ARK_AUTH_TOKEN>（不是 x-api-key）
 *
 * 启动：
 *   cd server
 *   cp .env.example .env  (填入 ARK_AUTH_TOKEN)
 *   npm install
 *   npm start
 *
 * 然后浏览器打开 http://localhost:3001/index.html?app=llm-quant
 *
 * 路由：
 *   GET  /qa?q=...        — blood 路径模式：解析为 { path, target_gender }
 *   POST /qa_direct       — 直答模式：基于图谱上下文回答
 *   GET  /health          — 健康检查
 */
const express = require('express');
const cors = require('cors');
require('dotenv').config();
const Anthropic = require('@anthropic-ai/sdk');

const app = express();
const PORT = process.env.PORT || 3000;
const path = require('path');

// 前端是 file:// 或别的 origin，必须开 CORS
app.use(cors());
app.use(express.json());

// 同时托管前端：访问 http://localhost:3001 直接打开 index.html
app.use(express.static(path.join(__dirname, '..')));

// ===== 火山引擎 ARK Coding Plan 客户端（Anthropic 兼容协议）=====
// 关键：Coding Plan 用 authToken（Bearer），不是 apiKey（x-api-key）
const client = new Anthropic({
  authToken: process.env.ARK_AUTH_TOKEN,
  apiKey: null,  // 显式禁用 x-api-key
  baseURL: process.env.ARK_BASE_URL || 'https://ark.cn-beijing.volces.com/api/coding',
});

// 默认模型：Coding Plan 推荐 doubao-seed-2-0-pro
const MODEL = process.env.ARK_MODEL || 'doubao-seed-2-0-pro-260215';

// ===== 系统 prompt：路径模式（blood 用）=====
const SYSTEM_PROMPT_BLOOD = `你是中国亲戚称谓解析器。把用户的自然语言问题解析为图谱路径 JSON。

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

// ===== /qa 路由（blood 路径模式）=====
app.get('/qa', async (req, res) => {
  const q = req.query.q;
  if (!q) return res.status(400).json({ error: 'missing q' });

  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: SYSTEM_PROMPT_BLOOD,
      messages: [{ role: 'user', content: q }],
    });

    const text = message.content
      .filter(b => b.type === 'text')
      .map(b => b.text)
      .join('');

    let parsed;
    try {
      const cleaned = text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (e) {
      return res.status(502).json({ error: 'LLM returned non-JSON', raw: text });
    }

    res.json({ ...parsed, _usage: message.usage });
  } catch (err) {
    console.error('[/qa] error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ===== /qa_direct 路由（直答模式：用于 topic-graph 类应用）=====
//
// 与 /qa 不同：不做路径解析，直接让 LLM 基于图谱上下文回答
// 请求体: { question, context, appName, systemPrompt? }
// 响应体: { answer, relatedNodes, _usage }
app.post('/qa_direct', async (req, res) => {
  const { question, context, appName, systemPrompt } = req.body || {};
  if (!question) return res.status(400).json({ error: 'missing question' });
  if (!context) return res.status(400).json({ error: 'missing context' });

  const sys = systemPrompt || `你是「${appName || '知识图谱'}」的问答助手。

你会收到一份知识图谱的结构化描述（节点清单 + 关系列表）。
请**严格基于图谱内容**回答用户问题。

要求：
- 只用图谱中出现的概念和关系作答，不要编造图谱外的信息
- 如果图谱中没有相关信息，明确说"图谱中未覆盖这个内容"
- 回答尽量简洁，控制在 300 字以内
- 在回答末尾，列出你引用的节点（一行一个，格式："- 节点名"）
- 输出必须是合法 JSON：{"answer": "...", "relatedNodes": ["节点id1", "节点id2"]}
- 不要输出 markdown 代码块包裹，直接输出 JSON`;

  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: sys,
      messages: [
        { role: 'user', content: `# 知识图谱上下文\n\n${context}\n\n# 用户问题\n${question}` },
      ],
    });

    const text = message.content
      .filter(b => b.type === 'text')
      .map(b => b.text)
      .join('');

    let parsed;
    try {
      const cleaned = text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim();
      parsed = JSON.parse(cleaned);
    } catch (e) {
      // 解析失败时把原始文本作为答案返回
      return res.json({
        answer: text,
        relatedNodes: [],
        _usage: message.usage,
        _parse_error: true,
      });
    }

    res.json({ ...parsed, _usage: message.usage });
  } catch (err) {
    console.error('[/qa_direct] error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ===== 健康检查 =====
app.get('/health', (req, res) => res.json({ ok: true, model: MODEL, provider: 'ark-coding-plan' }));

app.listen(PORT, () => {
  console.log(`[graph-game] server on http://localhost:${PORT}`);
  console.log(`  provider: 火山引擎 ARK Coding Plan (Anthropic 兼容)`);
  console.log(`  baseURL:  ${process.env.ARK_BASE_URL || 'https://ark.cn-beijing.volces.com/api/coding'}`);
  console.log(`  model:    ${MODEL}`);
  console.log(`  /qa?q=...         (blood path mode)`);
  console.log(`  /qa_direct POST   (topic-graph direct mode)`);
});
