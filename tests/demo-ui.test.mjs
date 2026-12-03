import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openDB } from '../youtrack/scripts/local-db.mjs';
import app from '../src/worker.js';
import { resetSharedDemo } from '../src/demo-reset.js';

const origin='http://127.0.0.1:3000';
const request=(path,options)=>new Request(origin+path,options);
function fixture(){
 const DB=openDB();
 return {DB,LOCAL_MINION_ENABLED:'true',MINION_AUTH_MODE:'local',MINION_BRIDGE_URL:'http://127.0.0.1:1234',MINION_BRIDGE_TOKEN:'f'.repeat(64),ASSETS:{fetch:async()=>Response.json({'claim.submit':'Zgłoś szkodę','other':'Pozostaje'})}};
}
const post=(id,extra={})=>({method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({requestId:id,confirmation:'RESET',...extra})});
async function seedChanged(DB){
 await DB.prepare("UPDATE tasks SET title='Zmienione zgłoszenie',status='done',pull_request_url='https://github.com/owner/repo/pull/42' WHERE number=1 RETURNING number").first();
 await DB.prepare("INSERT INTO tasks(title,story,acceptance,service,priority) SELECT 'Drugie zgłoszenie',story,acceptance,service,priority FROM tasks WHERE number=1 RETURNING number").first();
 await DB.prepare("INSERT INTO minion_runs(id,task_number,state,input_json,report_json) VALUES('done',1,'succeeded','{}','{\"message\":\"Historia\"}') RETURNING id").first();
}

test('reset ze strony zapisuje kopię i przywraca US-01, numerację, raporty i etykietę',async()=>{
 const env=fixture();try{
  await seedChanged(env.DB);
  const page=await app.fetch(request('/demo/reset'),env);assert.equal(page.status,200);
  const html=await page.text();assert.ok(html.includes('wszystkich użytkowników'));assert.ok(html.includes('type="checkbox"'));assert.ok(!html.includes(env.MINION_BRIDGE_TOKEN));
  const id=html.match(/name="requestId" value="([^"]+)"/)[1];
  const before=await env.DB.prepare('SELECT * FROM tasks ORDER BY number').all();
  const saved=await app.fetch(request('/api/demo/reset',post(id)),env);assert.equal(saved.status,200);
  assert.equal((await saved.json()).backupId,id);
  const task=await env.DB.prepare('SELECT * FROM tasks').first();assert.equal(task.number,1);assert.equal(task.status,'open');assert.equal(task.pull_request_url,'');assert.match(task.title,/US-01:/);assert.ok(task.acceptance.includes(origin+'/formularz/'));
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM minion_runs').first()).n,0);
  const locale=await app.fetch(request('/formularz/locales/pl.json'),env);assert.equal(locale.headers.get('Cache-Control'),'no-store');assert.deepEqual(await locale.json(),{'claim.submit':'Zgłoś szkodęę',other:'Pozostaje'});
  const download=await app.fetch(request('/demo/backups/'+id),env);assert.equal(download.status,200);assert.ok(download.headers.get('Content-Disposition').includes('attachment'));
  const backup=await download.json();assert.deepEqual(backup.tasks,before.results.map(row=>({...row})));assert.equal(backup.runs.length,1);assert.equal(backup.tasks[0].pull_request_url,'https://github.com/owner/repo/pull/42');assert.equal(backup.sequence.seq,2);
  const inserted=await env.DB.prepare("INSERT INTO tasks(title,story,acceptance,service,priority) SELECT 'Nowe po resecie',story,acceptance,service,priority FROM tasks WHERE number=1 RETURNING number").first();assert.equal(inserted.number,2);
  const again=await app.fetch(request('/api/demo/reset',post(id)),env);assert.equal((await again.json()).repeated,true);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM tasks').first()).n,2,'Ponowienie tego samego żądania nie kasuje nowych danych');
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM demo_backups').first()).n,1);
 }finally{env.DB.close();}
});

test('aktywny run blokuje reset atomowo, także gdy powstał po otwarciu strony',async()=>{
 const env=fixture();try{
  const page=await app.fetch(request('/demo/reset'),env);const id=(await page.text()).match(/name="requestId" value="([^"]+)"/)[1];
  await env.DB.prepare("INSERT INTO minion_runs(id,task_number,state,input_json) VALUES('active',1,'queued','{}') RETURNING id").first();
  const response=await app.fetch(request('/api/demo/reset',post(id)),env);assert.equal(response.status,409);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM demo_backups').first()).n,0);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM minion_runs').first()).n,1);
  const blockedPage=await(await app.fetch(request('/demo/reset'),env)).text();assert.ok(blockedPage.includes('Agent obecnie pracuje'));
 }finally{env.DB.close();}
});

test('błąd w środku transakcji przywraca wszystkie dane i nie zostawia pozornej kopii',async()=>{
 const env=fixture();try{
  await seedChanged(env.DB);
  await env.DB.prepare('CREATE TABLE reset_blocker(task_number INTEGER REFERENCES tasks(number))').all();
  await env.DB.prepare('INSERT INTO reset_blocker VALUES(1)').all();
  const before=await env.DB.prepare('SELECT * FROM tasks ORDER BY number').all();
  await assert.rejects(resetSharedDemo(env.DB,{origin,requestId:randomUUID()}));
  assert.deepEqual((await env.DB.prepare('SELECT * FROM tasks ORDER BY number').all()).results,before.results);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM minion_runs').first()).n,1);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM demo_backups').first()).n,0);
  assert.equal((await env.DB.prepare('SELECT label_override FROM demo_state').first()).label_override,null);
 }finally{env.DB.close();}
});

test('reset wymaga potwierdzenia, autoryzacji i tego samego Origin; kopie nie są publiczne',async()=>{
 const env=fixture();try{
  const id=randomUUID();
  assert.equal((await app.fetch(request('/api/demo/reset',post(id,{confirmation:''})),env)).status,400);
  assert.equal((await app.fetch(request('/api/demo/reset',{...post(id),headers:{...post(id).headers,Origin:'https://evil.example'}}),env)).status,403);
  assert.equal((await app.fetch(request('/api/demo/reset',{...post(id),headers:{'Content-Type':'application/json'}}),env)).status,403);
  assert.equal((await app.fetch(request('/api/demo/reset',post(id)),{...env,MINION_AUTH_MODE:'operator-token'})).status,403);
  assert.equal((await app.fetch(new Request('https://tasks.example/demo/reset'),{...env,MINION_AUTH_MODE:'cloudflare-access'})).status,403);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM demo_backups').first()).n,0);
  await app.fetch(request('/api/demo/reset',post(id)),env);
  assert.equal((await app.fetch(new Request('https://tasks.example/demo/backups/'+id),env)).status,403);
  assert.equal((await app.fetch(request('/demo/backups/'+id),{...env,MINION_AUTH_MODE:'operator-token'})).status,403);
  assert.equal((await app.fetch(request('/demo/backups/'+randomUUID()),env)).status,404);
 }finally{env.DB.close();}
});

test('formularz potwierdzenia przekierowuje po resecie i wyświetla działającą kopię',async()=>{
 const env=fixture();try{
  const id=randomUUID();const response=await app.fetch(request('/demo/reset',{method:'POST',headers:{Origin:origin,'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({requestId:id,confirmation:'RESET'})}),env);
  assert.equal(response.status,303);assert.equal(response.headers.get('Location'),'/demo/reset?done='+id);
  const html=await(await app.fetch(request(response.headers.get('Location')),env)).text();assert.ok(html.includes('Demonstracja została przywrócona'));assert.ok(html.includes('/demo/backups/'+id));
  const second=await app.fetch(request('/api/demo/reset',post(randomUUID())),env);assert.equal(second.status,200);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM demo_backups').first()).n,2,'Kolejny reset zachowuje poprzednie kopie');
 }finally{env.DB.close();}
});
