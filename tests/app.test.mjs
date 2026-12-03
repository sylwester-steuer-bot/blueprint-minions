import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../src/worker.js';
import { openDB } from '../youtrack/scripts/local-db.mjs';

const request = (path, options) => new Request(`http://localhost:3000${path}`, options);

test('wspólny serwer: start, portal, przekierowanie formularza i osobne zasoby', async () => {
  const DB = openDB();
  const paths = [];
  const env = { DB, ASSETS: { fetch: async (req) => {
    paths.push(new URL(req.url).pathname);
    return new Response('asset', { headers: { 'Content-Type': 'text/plain' } });
  } } };
  try {
    const home = await worker.fetch(request('/'), env);
    assert.equal(home.status, 200);
    const html = await home.text();
    assert.match(html, /href="\/tasks"/);
    assert.match(html, /href="\/formularz\/"/);
    const detail = await worker.fetch(request('/tasks/agent1'), env);
    assert.equal(detail.status, 200);
    assert.match(await detail.text(), /US-01/);
    const redirect = await worker.fetch(request('/formularz?demo=1'), env);
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get('Location'), '/formularz/?demo=1');
    for (const path of ['/formularz/', '/formularz/app.js', '/formularz/locales/pl.json', '/assets/styles.css']) {
      assert.equal((await worker.fetch(request(path), env)).status, 200);
    }
    assert.deepEqual(paths, ['/formularz/', '/formularz/app.js', '/formularz/locales/pl.json', '/assets/styles.css']);
    assert.equal((await worker.fetch(request('/formularz/', { method: 'POST' }), env)).status, 405);
    assert.equal(await (await worker.fetch(request('/', { method: 'HEAD' }), env)).text(), '');
    assert.equal((await worker.fetch(request('/nie-istnieje'), env)).status, 404);
    // This fixture intentionally omits the local agent bridge configuration.
    assert.equal((await worker.fetch(request('/api/tasks/agent1/runs'), env)).status, 200);
  } finally { DB.close(); }
});

test('zasoby formularza działają w podkatalogu i zawierają etykietę przycisku', async () => {
  const html = await readFile(new URL('../formularz/public/index.html', import.meta.url), 'utf8');
  for (const path of ['./styles.css', './favicon.svg', './app.js']) assert.ok(html.includes(path));
  const js = await readFile(new URL('../formularz/public/app.js', import.meta.url), 'utf8');
  assert.ok(js.includes("new URL('./locales/pl.json', import.meta.url)"));
  const messages = JSON.parse(await readFile(new URL('../formularz/public/locales/pl.json', import.meta.url), 'utf8'));
  assert.ok(typeof messages['claim.submit'] === 'string' && messages['claim.submit'].trim());
});
