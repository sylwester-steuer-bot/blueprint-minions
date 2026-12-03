import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, mkdir, readFile, writeFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { resetDemo, resetSQL } from '../scripts/reset-demo.mjs';
import { createBranchName } from '../agent/src/sandbox.js';
import worker from '../youtrack/src/worker.js';
import { openDB } from '../youtrack/scripts/local-db.mjs';

const migrationDirectory = new URL('../youtrack/migrations/', import.meta.url);
const seed = await readFile(new URL('0001_tasks.sql', migrationDirectory), 'utf8');
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'minion-reset-'));
  const db = new DatabaseSync(':memory:');
  t.after(async () => { db.close(); await rm(root, { recursive: true, force: true }); });
  for (const name of (await readdir(migrationDirectory)).filter(n => n.endsWith('.sql')).sort()) db.exec(await readFile(new URL(name, migrationDirectory), 'utf8'));
  await mkdir(join(root, 'youtrack/migrations'), { recursive: true });
  await mkdir(join(root, 'formularz/public/locales'), { recursive: true });
  await writeFile(join(root, 'youtrack/migrations/0001_tasks.sql'), seed);
  const dictionary = join(root, 'formularz/public/locales/pl.json');
  await writeFile(dictionary, '{"claim.submit":"Zgłoś szkodę","other":"Zachowaj tekst"}\n');
  const calls = [];
  const invoke = async args => {
    calls.push(args);
    assert.ok(args.includes('--local'));
    assert.ok(!args.includes('--remote'));
    if (args.includes('migrations')) return '';
    if (args.includes('--command')) return JSON.stringify([{ results: [db.prepare(args.at(-1)).get()] }]);
    if (args.includes('export')) { await writeFile(args.at(-1), '-- Kopia danych\n'); return ''; }
    if (args.includes('--file')) { db.exec(await readFile(args.at(-1), 'utf8')); return ''; }
    throw new Error('Nieoczekiwane polecenie');
  };
  return { root, db, dictionary, calls, invoke, checkStopped: async () => {}, build: async () => {}, confirm: async () => true };
}

test('reset przywraca US-01 i literówkę, usuwa raporty i PR, zapisuje kopię; można powtórzyć', async t => {
  const f = await fixture(t);
  f.db.exec("UPDATE tasks SET status='done', pull_request_url='https://github.com/owner/repo/pull/42' WHERE number=1; INSERT INTO minion_runs(id,task_number,state,input_json) VALUES('done',1,'succeeded','{}'); INSERT INTO tasks(title,story,acceptance,service,priority) SELECT title,story,acceptance,service,priority FROM tasks WHERE number=1");
  const result = await resetDemo(f);
  assert.equal(result.cancelled, false);
  const task = f.db.prepare('SELECT * FROM tasks').get();
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM tasks').get().n, 1);
  assert.equal(task.number, 1);
  assert.equal(task.status, 'open');
  assert.equal(task.pull_request_url, '');
  assert.match(task.title, /^US-01:/);
  assert.ok(task.acceptance.includes('Docelowa aplikacja: http://127.0.0.1:3000/formularz/.'));
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM minion_runs').get().n, 0);
  assert.equal(f.db.prepare("SELECT seq FROM sqlite_sequence WHERE name='tasks'").get().seq, 1);
  assert.equal(await readFile(join(result.backup, 'pl.json'), 'utf8'), '{"claim.submit":"Zgłoś szkodę","other":"Zachowaj tekst"}\n');
  const labels = JSON.parse(await readFile(f.dictionary, 'utf8'));
  assert.equal(labels['claim.submit'], 'Zgłoś szkodęę');
  assert.equal(labels.other, 'Zachowaj tekst');
  assert.ok(f.calls.findIndex(a => a.includes('export')) < f.calls.findIndex(a => a.includes('--file')));
  const again = await resetDemo(f);
  assert.notEqual(again.backup, result.backup);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM tasks').get().n, 1);
});

test('anulowanie, działający serwer i aktywny run blokują reset', async t => {
  const f = await fixture(t);
  assert.deepEqual(await resetDemo({ ...f, confirm: async () => false }), { cancelled: true });
  assert.equal(f.calls.length, 0);
  await assert.rejects(resetDemo({ ...f, checkStopped: async () => { throw new Error('Serwer działa'); } }), /Serwer działa/);
  f.db.exec("INSERT INTO minion_runs(id,task_number,state,input_json) VALUES('active',1,'running','{}')");
  await assert.rejects(resetDemo(f), /aktywny lub przerwany/);
  assert.ok(!f.calls.some(a => a.includes('--file')));
  assert.equal(JSON.parse(await readFile(f.dictionary, 'utf8'))['claim.submit'], 'Zgłoś szkodę');
});

test('nieudana kopia zapasowa blokuje usuwanie danych i przywracanie etykiety', async t => {
  const f = await fixture(t);
  await assert.rejects(resetDemo({ ...f, invoke: async args => {
    if (args.includes('export')) throw new Error('Brak kopii');
    return f.invoke(args);
  } }), /Brak kopii/);
  assert.ok(!f.calls.some(a => a.includes('--file')));
  assert.equal(JSON.parse(await readFile(f.dictionary, 'utf8'))['claim.submit'], 'Zgłoś szkodę');
});

test('każda gałąź ma nowy losowy UUID i identyfikator zgłoszenia', () => {
  const branches = new Set(Array.from({ length: 10 }, () => createBranchName('agent1')));
  assert.equal(branches.size, 10);
  for (const branch of branches) assert.match(branch, /^minion\/agent1-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.throws(() => createBranchName('../main'));
});

test('adres PR działa w API, edycji, szczegółach i Markdown; zły URL jest odrzucany', async () => {
  const DB = openDB();
  const req = (path, options) => new Request('http://localhost:3000' + path, options);
  try {
    const task = await (await worker.fetch(req('/api/tasks/agent1'), { DB })).json();
    const url = 'https://github.com/sylwester-steuer-bot/blueprint-minions/pull/42';
    const put = data => ({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    assert.equal((await worker.fetch(req('/api/tasks/agent1', put({ ...task, pullRequestUrl: url })), { DB })).status, 200);
    for (const path of ['/tasks/agent1', '/tasks/agent1/edit', '/api/tasks/agent1.md']) assert.ok((await (await worker.fetch(req(path), { DB })).text()).includes(url));
    for (const bad of ['javascript:alert(1)', 'https://github.com.evil.example/a/b/pull/1', 'https://github.com/a/b/pull/1" onclick="alert(1)', null, []]) {
      assert.equal((await worker.fetch(req('/api/tasks/agent1', put({ ...task, pullRequestUrl: bad })), { DB })).status, 422);
    }
    const { pullRequestUrl, ...omitted } = task;
    await worker.fetch(req('/api/tasks/agent1', put(omitted)), { DB });
    assert.equal((await (await worker.fetch(req('/api/tasks/agent1'), { DB })).json()).pullRequestUrl, url);
    await worker.fetch(req('/api/tasks/agent1', put({ ...task, pullRequestUrl: '' })), { DB });
    const html = await (await worker.fetch(req('/tasks/agent1'), { DB })).text();
    assert.match(html, /Jeszcze nie wystawiono PR/);
  } finally { DB.close(); }
});
