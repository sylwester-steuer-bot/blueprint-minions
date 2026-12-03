import { createServer } from 'node:http';
import { timingSafeEqual } from 'node:crypto';
import { queries } from './queries.js';
import { createLocalMinion } from './local.js';
import { isLocalURL, readBoundedJSON } from '../../src/local-bridge.js';

export function remoteDB({ origin, token, fetcher = fetch }) {
  if (!isLocalURL(origin) || token.length < 64) throw new Error('Niepoprawne połączenie z lokalną bazą.');
  return {
    prepare(sql) {
      const key = Object.keys(queries).find(key => queries[key] === sql);
      if (!key) throw new Error('Niedozwolona operacja bazy agenta.');
      let params = [];
      async function execute(mode) {
        const response = await fetcher(new URL('/__minion/db', origin), {
          method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: key, params, mode }), signal: AbortSignal.timeout(10000), redirect: 'error'
        });
        if (!response.ok) throw new Error('Lokalna baza agenta jest niedostępna.');
        return (await response.json()).value;
      }
      return { bind(...values) { params = values; return this; }, first: () => execute('first'), all: () => execute('all') };
    }
  };
}

export async function startMinionBridge({ origin, token, env = process.env, minionOptions = {} }) {
  if (typeof token !== 'string' || token.length < 64 || !isLocalURL(origin)) throw new Error('Niepoprawna konfiguracja mostu agenta.');
  let dispatcher;
  let initializing;
  let closing = false;
  const DB = remoteDB({ origin, token });
  const server = createServer(async (req, res) => {
    try {
      const received = Buffer.from(req.headers.authorization || '');
      const expected = Buffer.from(`Bearer ${token}`);
      if (received.length !== expected.length || !timingSafeEqual(received, expected) || req.headers.origin) { res.writeHead(404).end(); return; }
      const url = new URL(req.url, 'http://127.0.0.1');
      if (!((url.pathname === '/health' && req.method === 'GET') || (url.pathname === '/runs' && req.method === 'POST'))) { res.writeHead(404).end(); return; }
      let request = new Request(url, { method: req.method });
      if (req.method === 'POST') {
        const input = new Request(url, { method: 'POST', body: req, duplex: 'half' });
        request = new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(await readBoundedJSON(input, 8192)) });
      }
      const response = !dispatcher || closing ? Response.json({ ready: false, checks: [{ name: 'Uruchomienie procesu agenta', ok: false }] }, { status: req.method === 'GET' ? 200 : 503 }) : await dispatcher.fetch(request);
      res.writeHead(response.status, { ...Object.fromEntries(response.headers), 'Cache-Control': 'no-store' });
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.writeHead(503, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Proces agenta jest niedostępny.' })); }
  });
  server.requestTimeout = 15000;
  server.headersTimeout = 10000;
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    initialize() { return initializing ||= createLocalMinion(DB, { env, ...minionOptions }).then(value => { dispatcher = value; }).catch(error => { initializing = null; throw error; }); },
    idle: () => dispatcher?.idle() || Promise.resolve(),
    async close() { closing = true; await dispatcher?.idle(); await new Promise(resolve => server.close(resolve)); }
  };
}
