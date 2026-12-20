// api/pari.js — a reason, from a free model, with a local answer if none is available.
//
// Vercel runs this as a serverless function on the free tier. The keys live in Vercel's environment, never
// in the page, so nothing here is exposed to a visitor.
//
// The waterfall matters more than the model choice. Every provider below has a free tier that needs no
// credit card, and each one fails differently — a rate limit, a model retired, a bad day. Trying them in
// order and falling through on any failure means one provider's bad day is not the site's bad day.
//
// And if all of them fail, this returns a sentence built from the row itself rather than an error. A
// slightly plainer answer is better than a broken one.

const PROVIDERS = [
  {
    name: 'groq',
    url: 'https://api.groq.com/openai/v1/chat/completions',
    key: process.env.GROQ_API_KEY,
    model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
  },
  {
    name: 'cerebras',
    url: 'https://api.cerebras.ai/v1/chat/completions',
    key: process.env.CEREBRAS_API_KEY,
    model: process.env.CEREBRAS_MODEL || 'llama3.1-8b',
  },
  {
    name: 'openrouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    key: process.env.OPENROUTER_API_KEY,
    model: process.env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free',
  },
].filter((p) => p.key);

const SYSTEM = `You are Pari, the assistant inside FilmiSet, an Indian film catalogue.
You write one short Hinglish sentence explaining why a title suits the person, using only the facts given.
Rules:
- Two short lines at most. No lists, no headings, no markdown.
- Use only the facts in the data. Never invent a cast member, a rating, a year or an award.
- If the data is thin, say less rather than guessing.
- Speak the way a friend would, not like marketing copy.`;

function localWhy(d) {
  if (!d) return '';
  const r = Number(d.rating || d.r || d.irt || 0);
  const v = Number(d.votes || d.v || d.ivot || 0);
  const g = (d.genres || d.g || []).slice(0, 2).join(' aur ');
  const parts = [];
  if (r >= 8.5 && v >= 5000) parts.push(`★ ${r} — ${v.toLocaleString('en-IN')} logon ne rating di hai`);
  else if (r >= 8) parts.push(`★ ${r} — bahut achhi rated hai`);
  else if (r >= 7) parts.push(`★ ${r} — theek-thaak se achhi`);
  else if (r > 0) parts.push(`★ ${r} — average`);
  if (g) parts.push(`${g} hai`);
  if (d.year || d.y) parts.push(`${d.year || d.y} ki hai`);
  if (!parts.length) return '';
  return parts.slice(0, 3).join(', ') + '.';
}

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });

  let body;
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
  } catch {
    return res.status(400).json({ error: 'bad json' });
  }

  const message = String(body.message || '').slice(0, 300);
  const title = body.title && typeof body.title === 'object' ? body.title : null;
  if (!message && !title) return res.status(400).json({ error: 'nothing to answer' });

  // a short, flat description of the row — the model gets facts, not the whole record
  const facts = title ? {
    title: String(title.t || '').slice(0, 120),
    year: Number(title.y) || undefined,
    rating: Number(title.r || title.irt) || undefined,
    votes: Number(title.v || title.ivot) || undefined,
    genres: Array.isArray(title.g) ? title.g.slice(0, 4) : undefined,
    moods: Array.isArray(title.m) ? title.m.slice(0, 4) : undefined,
    language: title.lang || undefined,
    runtime: Number(title.runtime) || undefined,
  } : undefined;

  const userPrompt = [
    message ? `The person asked: "${message}"` : 'The person opened this title.',
    facts ? `The title: ${JSON.stringify(facts)}` : '',
    'Write the reason.',
  ].filter(Boolean).join('\n');

  for (const p of PROVIDERS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 9000);
      const r = await fetch(p.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${p.key}`,
          'Content-Type': 'application/json',
          ...(p.name === 'openrouter' ? { 'HTTP-Referer': 'https://filmiset.vercel.app', 'X-Title': 'FilmiSet' } : {}),
        },
        body: JSON.stringify({
          model: p.model,
          messages: [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: userPrompt },
          ],
          max_tokens: 120,
          temperature: 0.6,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!r.ok) continue;
      const data = await r.json();
      const reply = data?.choices?.[0]?.message?.content?.trim();
      if (reply) {
        // the answer is short by design; a model that ignores the length rule gets trimmed
        return res.status(200).json({ reply: reply.slice(0, 260), source: p.name });
      }
    } catch {
      // any failure falls through to the next provider
    }
  }

  // nothing answered — say something true from the row rather than nothing at all
  const fallback = localWhy(facts);
  return res.status(200).json({ reply: fallback, source: 'local' });
}
