import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import worker from '../src/worker.js';
import { openDB } from '../scripts/local-db.mjs';

const valid = { title: 'Przykładowe zgłoszenie', service: 'polaris-claims', story: 'Jako agent chcę utworzyć zgłoszenie, aby rozpocząć pracę.', acceptance: 'Zgłoszenie jest zapisane i ma własny adres.', priority: 'normal' };
const request = (path, options) => new Request(`https://tasks.e-steuer.cloud${path}`, options);
const post = (body, extra = {}) => ({ method: 'POST', headers: { 'Content-Type': 'application/json', ...extra }, body: JSON.stringify(body) });
const put = (body, extra = {}) => ({ ...post(body, extra), method: 'PUT' });

test('nowe statusy działają w zapisie, formularzu, widokach, Markdown i filtrach', async () => {
  const DB = openDB();
  try {
    for (const [status, label] of [['code_review', 'Code Review'], ['testing', 'Testy'], ['rejected', 'Odrzucone']]) {
      const saved = await worker.fetch(request('/api/tasks/agent1', put({ ...valid, status })), { DB });
      assert.equal(saved.status, 200);
      assert.equal((await saved.json()).status, status);
      const form = await (await worker.fetch(request('/tasks/agent1/edit'), { DB })).text();
      assert.ok(form.includes(`<option value="${status}" selected>${label}</option>`));
      const detail = await (await worker.fetch(request('/tasks/agent1'), { DB })).text();
      assert.ok(detail.includes(`status-${status}">${label}`));
      const list = await (await worker.fetch(request(`/api/tasks?status=${status}`), { DB })).json();
      assert.equal(list.total, 1);
      assert.equal(list.tasks[0].id, 'agent1');
      const markup = await (await worker.fetch(request(`/tasks?status=${status}`), { DB })).text();
      assert.ok(markup.includes(`<option value="${status}" selected>${label}</option>`));
      const md = await (await worker.fetch(request('/api/tasks/agent1.md'), { DB })).text();
      assert.ok(md.includes(`Status: ${status}`));
      const posted = await worker.fetch(request('/tasks/agent1/edit', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...valid, status }) }), { DB });
      assert.equal(posted.status, 303);
    }
  } finally { DB.close(); }
});

test('migracja istniejącej bazy zachowuje dane i najwyższy przydzielony numer', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'minion-statuses-'));
  let DB;
  try {
    const file = join(directory, 'tasks.sqlite');
    const legacy = new DatabaseSync(file);
    legacy.exec(readFileSync(new URL('../migrations/0001_tasks.sql', import.meta.url), 'utf8'));
    legacy.exec("CREATE TABLE local_migrations (name TEXT PRIMARY KEY); INSERT INTO local_migrations VALUES ('0001_tasks.sql')");
    legacy.exec("UPDATE tasks SET title = 'Istniejące zgłoszenie', status = 'in_progress' WHERE number = 1");
    legacy.exec("INSERT INTO tasks (number, title, story, acceptance, service, priority) SELECT 20, title, story, acceptance, service, priority FROM tasks WHERE number = 1; DELETE FROM tasks WHERE number = 20");
    const before = { ...legacy.prepare('SELECT * FROM tasks WHERE number = 1').get() };
    legacy.close();
    DB = openDB(file);
    assert.deepEqual({ ...await DB.prepare('SELECT * FROM tasks WHERE number = 1').first() }, { ...before, pull_request_url: '' });
    assert.equal((await (await worker.fetch(request('/api/tasks'), { DB })).json()).total, 1);
    const updated = await worker.fetch(request('/api/tasks/agent1', put({ ...valid, status: 'rejected' })), { DB });
    assert.equal(updated.status, 200);
    const created = await (await worker.fetch(request('/api/tasks', post(valid)), { DB })).json();
    assert.equal(created.id, 'agent21');
    DB.close();
    DB = openDB(file);
    assert.equal((await (await worker.fetch(request('/api/tasks/agent1'), { DB })).json()).status, 'rejected');
  } finally { DB?.close(); rmSync(directory, { recursive: true, force: true }); }
});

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
    await worker.fetch(request('/api/tasks/agent2', put({ ...valid, title: 'Trwale zmieniony tytuł', status: 'done' })), { DB });
    DB.close();
    DB = openDB(file);
    const result = await (await worker.fetch(request('/api/tasks'), { DB })).json();
    assert.equal(result.total, 2);
    assert.equal(result.tasks[0].id, 'agent2');
    assert.equal(result.tasks[0].title, 'Trwale zmieniony tytuł');
    assert.equal(result.tasks[0].status, 'done');
  } finally { DB?.close(); rmSync(directory, { recursive: true, force: true }); }
});

test('edycja aktualizuje istniejący rekord, odczyty i filtry; zachowuje ID, datę i numerację', async () => {
  const DB = openDB();
  try {
    const before = await (await worker.fetch(request('/api/tasks/agent1'), { DB })).json();
    const updated = { ...valid, title: 'Zaktualizowane zgłoszenie', status: 'in_progress', priority: 'high', service: 'nowy-serwis', id: 'agent999', number: 999, createdAt: '2000-01-01' };
    const response = await worker.fetch(request('/api/tasks/agent1', put(updated)), { DB });
    assert.equal(response.status, 200);
    const task = await response.json();
    assert.equal(task.id, before.id);
    assert.equal(task.number, before.number);
    assert.equal(task.createdAt, before.createdAt);
    assert.equal(task.title, updated.title);
    assert.equal(task.priority, 'high');
    assert.equal(task.service, 'nowy-serwis');
    const html = await (await worker.fetch(request('/tasks/agent1'), { DB })).text();
    assert.match(html, /Zaktualizowane zgłoszenie/);
    assert.match(html, /W realizacji/);
    assert.match(html, /href="\/tasks\/agent1\/edit"/);
    const md = await (await worker.fetch(request('/api/tasks/agent1.md'), { DB })).text();
    assert.match(md, /Status: in_progress/);
    const filtered = await (await worker.fetch(request('/api/tasks?status=in_progress&q=nowy-serwis'), { DB })).json();
    assert.equal(filtered.total, 1);
    await worker.fetch(request('/api/tasks/agent1', put(valid)), { DB });
    const again = await (await worker.fetch(request('/api/tasks/agent1'), { DB })).json();
    assert.equal(again.status, 'in_progress', 'pominięcie statusu w API zachowuje obecny');
    const created = await (await worker.fetch(request('/api/tasks', post(valid)), { DB })).json();
    assert.equal(created.id, 'agent2', 'edycja nie zużywa kolejnego numeru');
  } finally { DB.close(); }
});

test('formularz edycji wypełnia dane, zapisuje zmiany i pozwala anulować bez zapisu', async () => {
  const DB = openDB();
  try {
    const form = await worker.fetch(request('/tasks/agent1/edit'), { DB });
    assert.equal(form.status, 200);
    const markup = await form.text();
    assert.match(markup, /action="\/tasks\/agent1\/edit"/);
    assert.match(markup, /value="US-01:/);
    assert.match(markup, /<option value="open" selected>/);
    assert.match(markup, /href="\/tasks\/agent1">Anuluj/);
    const updated = { ...valid, title: '<script>zmieniony tytuł</script>', status: 'done' };
    const response = await worker.fetch(request('/tasks/agent1/edit', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: 'https://tasks.e-steuer.cloud' }, body: new URLSearchParams(updated) }), { DB });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get('Location'), '/tasks/agent1');
    const saved = await (await worker.fetch(request('/api/tasks/agent1'), { DB })).json();
    assert.equal(saved.title, updated.title);
    assert.equal(saved.status, 'done');
    const after = await (await worker.fetch(request('/tasks/agent1/edit'), { DB })).text();
    assert.match(after, /&lt;script&gt;zmieniony tytuł&lt;\/script&gt;/);
    assert.ok(!after.includes('<script>'));
    assert.match(after, /<option value="done" selected>/);
  } finally { DB.close(); }
});

test('niepoprawna edycja i obce źródło nie zmieniają danych; nie tworzymy brakujących ID', async () => {
  const DB = openDB();
  try {
    const before = await (await worker.fetch(request('/api/tasks/agent1'), { DB })).json();
    for (const [path, options, expected] of [
      ['/api/tasks/agent1', put({ ...valid, title: ' ' }), 422],
      ['/api/tasks/agent1', put({ ...valid, status: 'invalid' }), 422],
      ['/api/tasks/agent1', put({ ...valid, status: ['done'] }), 422],
      ['/api/tasks/agent1', put(valid, { Origin: 'https://other.example' }), 403],
      ['/api/tasks/agent1', put({ ...valid, story: 'x'.repeat(70000) }), 413],
      ['/api/tasks/agent999', put(valid), 404],
      ['/tasks/agent999/edit', {}, 404],
      ['/tasks/agent1/edit', { method: 'DELETE' }, 405]
    ]) assert.equal((await worker.fetch(request(path, options), { DB })).status, expected, path);
    const invalid = await worker.fetch(request('/tasks/agent1/edit', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...valid, story: 'za krótko', status: 'done' }) }), { DB });
    assert.equal(invalid.status, 422);
    const markup = await invalid.text();
    assert.match(markup, /za krótko/);
    assert.match(markup, /Zapisz zmiany/);
    assert.match(markup, /action="\/tasks\/agent1\/edit"/);
    assert.match(markup, /<option value="done" selected>/);
    const after = await (await worker.fetch(request('/api/tasks/agent1'), { DB })).json();
    assert.deepEqual(after, before);
    assert.equal((await (await worker.fetch(request('/api/tasks'), { DB })).json()).total, 1);
  } finally { DB.close(); }
});
