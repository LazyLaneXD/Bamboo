const MAX_QUERY_LENGTH = 200;
const MISTRAL_BASE_URL = 'https://api.mistral.ai/v1';
// Prefer Mistral's smallest, lowest-latency models first.
const FASTEST_FIRST = ['ministral-3b-latest', 'ministral-8b-latest', 'mistral-small-latest'];

async function mistral(path, options, apiKey) {
  const response = await fetch(`${MISTRAL_BASE_URL}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...options?.headers
    },
    signal: AbortSignal.timeout(15000)
  });
  if (!response.ok) throw new Error(`Mistral API error (${response.status})`);
  return response.json();
}

function pickFastest(models) {
  const ids = models.map(model => model?.id).filter(id => typeof id === 'string');
  for (const preferred of FASTEST_FIRST) {
    if (ids.includes(preferred)) return preferred;
  }
  return ids.find(id => /ministral|small/i.test(id))
    || ids.find(id => !/embed|moderation|ocr|classifier/i.test(id))
    || null;
}

module.exports = async function panda(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed.' });
  }
  const apiKey = process.env.AI_API_SECRET;
  if (!apiKey) {
    return res.status(503).json({ error: 'Panda is resting — the AI_API_SECRET environment variable is not set.' });
  }
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query || query.length > MAX_QUERY_LENGTH) {
    return res.status(400).json({ error: 'Enter a search of 1–200 characters.' });
  }
  try {
    const models = await mistral('/models', {}, apiKey);
    const model = pickFastest(models.data || []);
    if (!model) throw new Error('No models available');
    const chat = await mistral('/chat/completions', {
      method: 'POST',
      body: JSON.stringify({
        model,
        messages: [{
          role: 'user',
          content: `Give a short but long summary, efficiency written for somebody searching about ${query}`
        }]
      })
    }, apiKey);
    const summary = chat.choices?.[0]?.message?.content?.trim();
    if (!summary) throw new Error('Empty response');
    return res.status(200).json({ summary, model });
  } catch {
    return res.status(502).json({ error: 'Panda could not think right now. Please try again.' });
  }
};
