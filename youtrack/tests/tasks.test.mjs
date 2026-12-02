import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import worker from '../src/worker.js';
import { openDB } from '../scripts/local-db.mjs';

const valid = { title: 'Przykładowe zgłoszenie', service: 'polaris-claims', story: 'Jako agent chcę utworzyć zgłoszenie, aby rozpocząć pracę.', acceptance: 'Zgłoszenie jest zapisane i ma własny adres.', priority: 'normal' };
const request = (path, options) => new Request(`https://tasks.e-steuer.cloud${path}`, options);
const post = (body, extra = {}) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(body) });

test('US-01 jest dostępne jako HTML, JSON i Markdown, bez wykonywania JS', async () => {
  const DB = openDB();
  try {
    const env = { DB };
    for (const [path, type] of [['/tasks/agent1', 'text/html'], ['/api/tasks/agent1', 'application/json'], ['/api/tasks/agent1.md', 'text/markdown']]) {
      const response = await worker.fetch(request(path), env);
      assert.equal(response.status, 200);
      assert.ok(response.headers.get('Content-Type').startsWith(type));
      const text = await response.text();
      assert.match(text, /US-01/);
      assert.match(text, /Zgłoś szkodęę/);
      assert.match(text, /regresji wizualnej/);
    }
  } finally { DB.close(); }
});

test('kolejne zgłoszenia otrzymują unikalne numery z bazy i kompletny opis', async () => {
  const DB = openDB();
  try {
    const results = await Promise.all(Array.from({ length: 10 }, () => worker.fetch(request('/api/tasks', post({ ...valid, id: 'agent1', number: 1 })), { DB })));
    const tasks = await Promise.all(results.map(async r => { assert.equal(r.status, 201); return r.json(); }));
    assert.deepEqual(tasks.map(t => t.id).sort(), Array.from({ length: 10 }, (_, n) => `agent${n + 2}`).sort());
    assert.equal(tasks[0].story, valid.story);
    const page = await worker.fetch(request('/api/tasks?limit=3&offset=2&status=open'), { DB });
    const list = await page.json();
    assert.equal(list.total, 11);
    assert.equal(list.tasks.length, 3);
    assert.equal(list.tasks[0].id, 'agent9');
  } finally { DB.close(); }
});

test('formularz zapisuje dane i przekierowuje do stałego adresu, HTML jest escapowany', async () => {
  const DB = openDB();
  try {
    const body = new URLSearchParams({ ...valid, title: '<script>alert(1)</script>', story: `${valid.story} <img src=x onerror=alert(1)>` });
    const response = await worker.fetch(request('/tasks', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://tasks.e-steuer.cloud' }, body }), { DB });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('Location'), '/tasks/agent2');
    const html = await (await worker.fetch(request('/tasks/agent2'), { DB })).text();
    assert.ok(!html.includes('<script>'));
    assert.ok(!html.includes('<img src=x'));
    assert.match(html, /&lt;script&gt;/);
  } finally { DB.close(); }
});

test('walidacja, obce źródło, duży payload, zła metoda i brak zadania', async () => {
  const DB = openDB();
  try {
    for (const [path, options, expected] of [
      ['/api/tasks', post({ ...valid, title: ' ' }), 422],
      ['/api/tasks', post({ ...valid, priority: 'urgent' }), 422],
      ['/api/tasks', post(valid, { Origin: 'https://other.example' }), 403],
      ['/api/tasks', post({ ...valid, story: 'x'.repeat(70000) }), 413],
      ['/api/tasks', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' }, 400],
      ['/api/tasks', { method: 'POST', body: 'hello' }, 415],
      ['/api/tasks', { method: 'DELETE' }, 405],
      ['/api/tasks/agent999', {}, 404],
      ['/api/tasks/agent01', {}, 404],
      ['/api/tasks?status=invalid', {}, 400],
      ['/api/tasks?limit=999', {}, 400],
      ['/api/tasks?offset=-1', {}, 400]
    ]) assert.equal((await worker.fetch(request(path, options), { DB })).status, expected, path);
    assert.equal((await (await worker.fetch(request('/api/tasks'), { DB })).json()).total, 1);
  } finally { DB.close(); }
});

test('filtry wyszukują ID, tytuł i serwis; parametry SQL nie są wykonywane', async () => {
  const DB = openDB();
  try {
    for (const q of ['agent1', 'US-01', 'polaris-claims']) {
      const result = await (await worker.fetch(request(`/api/tasks?q=${encodeURIComponent(q)}`), { DB })).json();
      assert.equal(result.tasks[0].id, 'agent1');
    }
    const result = await (await worker.fetch(request(`/api/tasks?q=${encodeURIComponent("' OR 1=1 --")}`), { DB })).json();
    assert.equal(result.total, 0);
  } finally { DB.close(); }
});

test('zapis przetrwa ponowne otwarcie bazy, a seed się nie duplikuje', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'minion-tasks-'));
  let DB;
  try {
    const file = join(directory, 'tasks.sqlite');
    DB = openDB(file);
    await worker.fetch(request('/api/tasks', post(valid)), { DB });
    DB.close();
    DB = openDB(file);
    const result = await (await worker.fetch(request('/api/tasks'), { DB })).json();
    assert.equal(result.total, 2);
    assert.equal(result.tasks[0].id, 'agent2');
    assert.equal(result.tasks[0].title, valid.title);
  } finally { DB?.close(); rmSync(directory, { recursive: true, force: true }); }
});
