import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { once } from 'node:events';
import worker from '../src/worker.js';
import { minionBinding } from '../src/local-bridge.js';
import { startMinionBridge, remoteDB } from '../agent/src/bridge.js';
import { checkLocalReadiness } from '../agent/src/readiness.js';
import { openDB } from '../youtrack/scripts/local-db.mjs';

const token = 'a'.repeat(64);
const operator = 'b'.repeat(64);
const repair = { location: 'formularz/public/locales/pl.json', incorrectText: 'Zgłoś szkodęę', correctText: 'Zgłoś szkodę' };
async function application(t, options = {}) {
  const DB = openDB();
  const env = { DB, LOCAL_MINION_ENABLED: 'true', MINION_BRIDGE_TOKEN: token, MINION_OPERATOR_TOKEN: operator };
  const server = createServer(async (req, res) => {
    try {
      const request = new Request(`http://127.0.0.1:${server.address().port}${req.url}`, {
        method: req.method, headers: req.headers,
        ...(!['GET', 'HEAD'].includes(req.method) ? { body: req, duplex: 'half' } : {})
      });
      const response = await worker.fetch(request, env);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    } catch { res.writeHead(500).end(); }
  });
  server.listen(0, '127.0.0.1'); await once(server, 'listening');
  const origin = `http://127.0.0.1:${server.address().port}`;
  const bridge = await startMinionBridge({ origin, token, env: { OPENAI_API_KEY: 'test-key', MINION_OPERATOR_TOKEN: operator, MINION_PUBLISH_PR: options.publish ? 'true' : 'false' }, minionOptions: {
    checkReady: async () => ({ ready: true, checks: [{ name: 'Test gotowości', ok: true }], publishEnabled: Boolean(options.publish) }),
    executeRepair: options.executeRepair || (async (_, { publishEnabled, onProgress }) => {
      assert.equal(publishEnabled, Boolean(options.publish));
      await onProgress('Sprawdzanie w kopii testowej');
      return { state: publishEnabled ? 'succeeded' : 'verified', attempts: 1, branch: 'minion/agent1-test', checks: [{ name: 'Build', ok: true }], pullRequestUrl: publishEnabled ? 'https://github.com/owner/repo/pull/42' : null };
    })
  } });
  env.MINION_BRIDGE_URL = bridge.url;
  t.after(async () => { await bridge.close(); await new Promise(resolve => server.close(resolve)); DB.close(); });
  return { DB, env, bridge, origin };
}

for (const publish of [false, true]) test(`portal → proces Node → D1: raport, status i PR (publikacja ${publish})`, async t => {
  const { DB, origin, bridge } = await application(t, { publish });
  await bridge.initialize();
  const health = await (await fetch(origin + '/api/minion/status')).json();
  assert.equal(health.ready, true);
  assert.ok(!(JSON.stringify(health).includes(token)));
  const response = await fetch(origin + '/api/tasks/agent1/repair', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + operator }, body: JSON.stringify(repair) });
  assert.equal(response.status, 202);
  await bridge.idle();
  const task = await (await fetch(origin + '/api/tasks/agent1')).json();
  assert.equal(task.status, publish ? 'code_review' : 'open');
  assert.equal(task.pullRequestUrl, publish ? 'https://github.com/owner/repo/pull/42' : '');
  const { run } = await (await fetch(origin + '/api/tasks/agent1/runs')).json();
  assert.equal(run.state, publish ? 'succeeded' : 'verified');
  assert.equal(run.report.attempts, 1);
  const row = await DB.prepare('SELECT input_json FROM minion_runs WHERE id = ?').bind(run.id).first();
  assert.ok(!row.input_json.includes(operator));
  assert.ok(!row.input_json.includes(token));
});

test('wewnętrzne połączenie odrzuca zły klucz, zewnętrzny host, Origin i dowolny SQL', async t => {
  const { env, origin, bridge } = await application(t);
  const path = origin + '/__minion/db';
  const request = body => ({ method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  assert.equal((await fetch(path, { ...request({}), headers: {} })).status, 404);
  assert.equal((await fetch(path, { ...request({}), headers: { ...request({}).headers, Origin: origin } })).status, 404);
  assert.equal((await worker.fetch(new Request('https://tasks.example/__minion/db', request({})), env)).status, 404);
  assert.equal((await fetch(path, request({ query: 'DELETE FROM tasks', mode: 'all', params: [] }))).status, 400);
  assert.equal((await fetch(path, request({ query: 'interrupted', mode: 'all', params: [1] }))).status, 400);
  assert.equal((await fetch(bridge.url + '/health')).status, 404);
  assert.equal((await fetch(bridge.url + '/health', { headers: { Authorization: 'Bearer ' + token, Origin: origin } })).status, 404);
  assert.throws(() => remoteDB({ origin: 'https://example.com', token }));
});

test('restart po przerwanym runie zapisuje human_required przez tę samą bazę D1', async t => {
  const { DB, bridge } = await application(t);
  await DB.prepare("INSERT INTO minion_runs(id,task_number,state,input_json) VALUES('interrupted',1,'running','{}') RETURNING id").first();
  await DB.prepare("UPDATE tasks SET status='in_progress' WHERE number=1 RETURNING number").first();
  await bridge.initialize();
  assert.equal((await DB.prepare("SELECT state FROM minion_runs WHERE id='interrupted'").first()).state, 'human_required');
  assert.equal((await DB.prepare('SELECT status FROM tasks WHERE number=1').first()).status, 'open');
});

test('diagnostyka gotowości rozróżnia brak konfiguracji i działający Docker, bez ujawniania kluczy', async () => {
  const missing = await checkLocalReadiness({}, { run: async () => { throw new Error('test'); } });
  assert.equal(missing.ready, false);
  assert.ok(missing.checks.some(c => c.name.includes('Docker') && !c.ok));
  const env = { OPENAI_API_KEY: 'secret-openai', OPENAI_MODEL: 'test-model', GITHUB_TOKEN: 'secret-github', MINION_OPERATOR_TOKEN: operator, MINION_PUBLISH_PR: 'true' };
  const ready = await checkLocalReadiness(env, { config: { repository: 'owner/repo' }, run: async (_, args) => args[0] === 'info' ? 'linux' : 'ok', fetcher: async () => Response.json({ permissions: { push: true } }) });
  assert.equal(ready.ready, true);
  for (const secret of [env.OPENAI_API_KEY, env.GITHUB_TOKEN, operator]) assert.ok(!JSON.stringify(ready).includes(secret));
});

test('połączenie Workers nie przekazuje klucza przez przekierowania', async () => {
  const binding = minionBinding({ MINION_BRIDGE_URL: 'http://127.0.0.1:1234', MINION_BRIDGE_TOKEN: token }, async (_, options) => {
    assert.equal(options.redirect, 'manual');
    return new Response(null, { status: 302, headers: { Location: 'https://example.com' } });
  });
  await assert.rejects(binding.fetch(new Request('http://minion/health')), /przekierowanie/);
});
