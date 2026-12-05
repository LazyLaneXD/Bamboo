const test = require('node:test');
const assert = require('node:assert/strict');
const panda = require('../api/panda');

function response() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; }
  };
}

function withEnv(t, value) {
  const previous = process.env.AI_API_SECRET;
  process.env.AI_API_SECRET = value;
  t.after(() => {
    if (previous === undefined) delete process.env.AI_API_SECRET;
    else process.env.AI_API_SECRET = previous;
  });
}

function withFetch(t, stub) {
  const previous = global.fetch;
  global.fetch = stub;
  t.after(() => { global.fetch = previous; });
}

test('validates requests and requires the API key', async t => {
  withEnv(t, 'test-key');
  let res = response();
  await panda({ method: 'POST', query: {} }, res);
  assert.equal(res.statusCode, 405);
  assert.equal(res.headers.Allow, 'GET');
  res = response();
  await panda({ method: 'GET', query: { q: ' ' } }, res);
  assert.equal(res.statusCode, 400);
  res = response();
  await panda({ method: 'GET', query: { q: 'a'.repeat(201) } }, res);
  assert.equal(res.statusCode, 400);

  process.env.AI_API_SECRET = '';
  res = response();
  await panda({ method: 'GET', query: { q: 'pandas' } }, res);
  assert.equal(res.statusCode, 503);
  assert.match(res.body.error, /AI_API_SECRET/);
});

test('picks the fastest available model and returns a summary', async t => {
  withEnv(t, 'test-key');
  const calls = [];
  withFetch(t, async (url, options) => {
    calls.push({ url: String(url), options });
    assert.equal(options.headers.Authorization, 'Bearer test-key');
    if (String(url).endsWith('/models')) {
      return { ok: true, json: async () => ({ data: [
        { id: 'mistral-large-latest' },
        { id: 'mistral-small-latest' },
        { id: 'mistral-embed' }
      ] }) };
    }
    return { ok: true, json: async () => ({ choices: [{ message: { content: ' Pandas love bamboo. ' } }] }) };
  });
  const res = response();
  await panda({ method: 'GET', query: { q: ' pandas ' } }, res);
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body, { summary: 'Pandas love bamboo.', model: 'mistral-small-latest' });
  const chat = calls.find(call => call.url.endsWith('/chat/completions'));
  const body = JSON.parse(chat.options.body);
  assert.equal(body.model, 'mistral-small-latest');
  assert.equal(body.messages[0].role, 'user');
  assert.match(body.messages[0].content, /searching about pandas$/);
});

test('prefers ministral over small and falls back to any chat model', async t => {
  withEnv(t, 'test-key');
  let requestedModel;
  withFetch(t, async (url, options) => {
    if (String(url).endsWith('/models')) {
      return { ok: true, json: async () => ({ data: [
        { id: 'ministral-8b-latest' },
        { id: 'mistral-small-latest' }
      ] }) };
    }
    requestedModel = JSON.parse(options.body).model;
    return { ok: true, json: async () => ({ choices: [{ message: { content: 'summary' } }] }) };
  });
  let res = response();
  await panda({ method: 'GET', query: { q: 'pandas' } }, res);
  assert.equal(requestedModel, 'ministral-8b-latest');
  assert.equal(res.body.model, 'ministral-8b-latest');
});

test('handles Mistral failures gracefully', async t => {
  withEnv(t, 'test-key');
  withFetch(t, async () => ({ ok: false, status: 500 }));
  let res = response();
  await panda({ method: 'GET', query: { q: 'pandas' } }, res);
  assert.equal(res.statusCode, 502);
});
