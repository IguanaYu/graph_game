/**
 * Node 中转服务：前端 → 本服务 → Claude API
 *
 * 启动：
 *   cd server
 *   cp .env.example .env  (填入 ANTHROPIC_API_KEY)
 *   npm install
 *   npm start
 *
 * 然后用浏览器打开 ../index.html（需要在同一 origin 下访问 /qa，或加 CORS）
 *
 * 该服务的 /qa?q=... 返回 { path, target_gender, generation_diff }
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

// 同时托管前端：访问 http://localhost:3000 直接打开 index.html
// 这样 fetch('/qa') 自动同源，避免 file:// 协议下的 CORS 问题
app.use(express.static(path.join(__dirname, '..')));

const client = new Anthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

const MODEL = process.env.CLAUDE_MODEL || 'claude-haiku-4-5-20251001';

// ===== 系统 prompt（带缓存）=====
// 同一个 prompt 反复用，加 cache_control 省钱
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

用户："我表哥的妈"
输出：
{
  "path": [
    {"from": "self", "rel": "father"},
    {"from": "father", "rel": "brother.younger"},
    {"from": "father.brother.younger", "rel": "spouse"}
  ],
  "target_gender": "female",
  "generation_diff": 0
}

注意：
- "表哥"通常指引表兄弟（母亲的兄弟姐妹的孩子，或父亲的姐妹的孩子），路径取决于模板家族数据
- 若问题与亲戚无关或无法解析，返回 {"path": null, "reason": "..."}
- 输出必须是合法 JSON，无其他文字、无 markdown 代码块`;

// ===== /qa 路由 =====
app.get('/qa', async (req, res) => {
  const q = req.query.q;
  if (!q) return res.status(400).json({ error: 'missing q' });

  try {
    const message = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: [{
        type: 'text',
        text: SYSTEM_PROMPT,
        cache_control: { type: 'ephemeral' },
      }],
      messages: [{ role: 'user', content: q }],
    });

    const text = message.content
      .filter(b => b.type === 'text')
      .map(b => b.text)
      .join('');

    let parsed;
    try {
      // 容错：剥掉 ```json 包裹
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

// ===== 健康检查 =====
app.get('/health', (req, res) => res.json({ ok: true, model: MODEL }));

app.listen(PORT, () => {
  console.log(`[blood-graph] server on http://localhost:${PORT}`);
  console.log(`  try: http://localhost:${PORT}/qa?q=${encodeURIComponent('我妈的太爷爷')}`);
});
