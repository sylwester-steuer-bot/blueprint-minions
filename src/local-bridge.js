import { queries } from '../agent/src/queries.js';

export function isLocalURL(value) {
  try { const url = new URL(value); return url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) && !url.username && !url.password; }
  catch { return false; }
}

export async function readBoundedJSON(request, limit = 131072) {
  const reader = request.body?.getReader();
  if (!reader) throw new Error('Missing body');
  let size = 0;
  const chunks = [];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) { await reader.cancel(); throw new Error('Body too large'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export function localBridgeEnabled(request, env) {
  return env.LOCAL_MINION_ENABLED === 'true' && isLocalURL(request.url) && isLocalURL(env.MINION_BRIDGE_URL) &&
    typeof env.MINION_BRIDGE_TOKEN === 'string' && env.MINION_BRIDGE_TOKEN.length >= 64;
}

export async function bridgeDatabase(request, env) {
  const denied = () => new Response(null, { status: 404 });
  if (!localBridgeEnabled(request, env) || request.headers.get('Authorization') !== `Bearer ${env.MINION_BRIDGE_TOKEN}` || request.headers.has('Origin')) return denied();
  if (request.method !== 'POST') return new Response(null, { status: 405 });
  try {
    const { query, params, mode } = await readBoundedJSON(request);
    if (!Object.hasOwn(queries, query) || !Array.isArray(params) || !['first', 'all'].includes(mode) ||
      params.length !== (queries[query].match(/\?/g) || []).length ||
      params.some(value => value !== null && !['string', 'number'].includes(typeof value))) return new Response(null, { status: 400 });
    const statement = env.DB.prepare(queries[query]).bind(...params);
    const value = await statement[mode]();
    return Response.json({ value }, { headers: { 'Cache-Control': 'no-store' } });
  } catch { return Response.json({ error: 'Nie udało się wykonać operacji agenta.' }, { status: 503 }); }
}

export function minionBinding(env, fetcher = fetch) {
  return {
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (!['/health', '/runs'].includes(path)) return new Response(null, { status: 404 });
      const response = await fetcher(new URL(path, env.MINION_BRIDGE_URL), {
        method: request.method,
        headers: { Authorization: `Bearer ${env.MINION_BRIDGE_TOKEN}`, 'Content-Type': 'application/json' },
        ...(request.method === 'POST' ? { body: await request.text() } : {}),
        signal: AbortSignal.timeout(20000), redirect: 'manual'
      });
      if (response.status >= 300 && response.status < 400) throw new Error('Niedozwolone przekierowanie agenta.');
      return response;
    }
  };
}
