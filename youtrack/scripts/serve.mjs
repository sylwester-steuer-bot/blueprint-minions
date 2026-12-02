import { createServer } from 'node:http';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import worker from '../src/worker.js';
import { openDB } from './local-db.mjs';
import { createLocalMinion } from '../../agent/src/local.js';

try { process.loadEnvFile(fileURLToPath(new URL('../../agent/.env', import.meta.url))); }
catch (error) { if (error.code !== 'ENOENT') throw error; }

const local = new URL('../.local/', import.meta.url);
await mkdir(local, { recursive: true });
const DB = openDB(process.argv.includes('--memory') ? ':memory:' : fileURLToPath(new URL('tasks.sqlite', local)));
const MINION = await createLocalMinion(DB);
const publicRoot = fileURLToPath(new URL('../public/', import.meta.url));
const port = Number(process.env.PORT || 4180);
const origin = `http://127.0.0.1:${port}`;
const ASSETS = { async fetch(request) {
  try {
    const file = resolve(publicRoot, `.${decodeURIComponent(new URL(request.url).pathname)}`);
    if (!file.startsWith(publicRoot.endsWith(sep) ? publicRoot : publicRoot + sep)) return new Response('Forbidden', { status: 403 });
    const bytes = await readFile(file);
    return new Response(bytes, { headers: { 'Content-Type': ({ '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' })[extname(file)] || 'application/octet-stream' } });
  } catch { return new Response('Not found', { status: 404 }); }
} };
const server = createServer(async (req, res) => {
  try {
    const hasBody = !['GET', 'HEAD'].includes(req.method);
    const request = new Request(new URL(req.url, origin), { method: req.method, headers: req.headers,
      ...(hasBody ? { body: req, duplex: 'half' } : {}) });
    const response = await worker.fetch(request, { DB, ASSETS, MINION, MINION_CONFIG: MINION.config, MINION_OPERATOR_TOKEN: process.env.MINION_OPERATOR_TOKEN });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(req.method === 'HEAD' ? undefined : Buffer.from(await response.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(500).end('Błąd serwera lokalnego.');
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Local: ${origin}/tasks\nUS-01: ${origin}/tasks/agent1`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { await MINION.idle(); DB.close(); process.exit(0); }));
