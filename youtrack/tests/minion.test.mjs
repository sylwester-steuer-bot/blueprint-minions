import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import { openDB } from '../scripts/local-db.mjs';
import { createLocalMinion } from '../../agent/src/local.js';

const token = 'test-operator-token-01234567890123456789';
const base = 'http://127.0.0.1:4180';
const repair = { location: 'formularz/public/locales/pl.json', incorrectText: 'Zgłoś szkodęę', correctText: 'Zgłoś szkodę' };
const req = (path,options) => new Request(base+path,options);
const post = (values = repair, auth = token) => ({ method:'POST', headers:{'Content-Type':'application/json',Authorization:`Bearer ${auth}`},body:JSON.stringify(values) });
const task = async DB => (await worker.fetch(req('/api/tasks/agent1'),{DB})).json();
const getRun = async DB => (await worker.fetch(req('/api/tasks/agent1/runs'),{DB})).json();

test('przycisk i formularz przekazują znane dane z US-01, bez ujawniania klucza', async()=>{
  const DB=openDB();
  try {
    const detail=await (await worker.fetch(req('/tasks/agent1'),{DB})).text();
    assert.ok(detail.includes('href="/tasks/agent1/repair">Napraw z AI'));
    const form=await (await worker.fetch(req('/tasks/agent1/repair'),{DB})).text();
    assert.ok(form.includes('name="pageContext"'));
    assert.ok(!form.includes('name="location"'));
    assert.ok(form.includes('Agent sam znajdzie plik'));
    assert.ok(form.includes('value="Zgłoś szkodęę"'));
    assert.ok(form.includes('name="operatorToken" type="password"'));
    assert.ok(form.includes('disabled'));
    assert.equal((await getRun(DB)).run,null);
  }finally{DB.close();}
});

test('odrzucone żądania nie uruchamiają agenta i nie zmieniają statusu',async()=>{
  const DB=openDB();
  let dispatches=0;
  const MINION={async fetch(r){if(r.method==='GET')return Response.json({ready:true});dispatches++;return Response.json({}, {status:202});}};
  const env={DB,MINION,MINION_OPERATOR_TOKEN:token};
  try{
    const before=await task(DB);
    assert.equal((await worker.fetch(req('/api/tasks/agent1/repair',post(repair,'wrong')),env)).status,403);
    assert.equal((await worker.fetch(req('/api/tasks/agent1/repair',post({...repair,location:'../.env'})),env)).status,422);
    assert.equal((await worker.fetch(req('/api/tasks/agent1/repair',{...post(),headers:{...post().headers,Origin:'https://evil.example'}}),env)).status,403);
    assert.equal((await worker.fetch(req('/api/tasks/agent1/repair',post()),{DB})).status,503);
    assert.equal(dispatches,0);
    assert.deepEqual(await task(DB),before);
    assert.equal((await getRun(DB)).run,null);
  }finally{DB.close();}
});

test('jedna instancja na zgłoszenie; aktywna naprawa blokuje kolejne kliknięcie i edycję',async()=>{
  const DB=openDB();
  let dispatches=0;
  const MINION={async fetch(r){if(r.method==='GET')return Response.json({ready:true});dispatches++;return Response.json({}, {status:202});}};
  const env={DB,MINION,MINION_OPERATOR_TOKEN:token};
  try{
    const response=await worker.fetch(req('/api/tasks/agent1/repair',post()),env);
    assert.equal(response.status,202);
    assert.equal((await task(DB)).status,'in_progress');
    const run=(await getRun(DB)).run;
    assert.equal(run.state,'queued');
    assert.equal((await worker.fetch(req('/api/tasks/agent1/repair',post()),env)).status,409);
    const edit={method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(await task(DB))};
    assert.equal((await worker.fetch(req('/api/tasks/agent1',edit),env)).status,409);
    const row=await DB.prepare('SELECT input_json FROM minion_runs WHERE id = ?').bind(run.id).first();
    assert.ok(!row.input_json.includes(token));
    assert.equal(dispatches,1);
  }finally{DB.close();}
});

test('formularz działa bez JS, a błąd usługi nie zostawia aktywnej naprawy',async()=>{
  const DB=openDB();
  const MINION={async fetch(r){if(r.method==='GET')return Response.json({ready:true});throw new Error('test failure');}};
  const env={DB,MINION,MINION_OPERATOR_TOKEN:token};
  try{
    const r=await worker.fetch(req('/tasks/agent1/repair',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Origin:base},body:new URLSearchParams({...repair,operatorToken:token})}),env);
    assert.equal(r.status,503);
    assert.ok(!(await r.text()).includes(token));
    assert.equal((await task(DB)).status,'open');
    assert.equal((await getRun(DB)).run.state,'human_required');
  }finally{DB.close();}
});

test('lokalny dispatcher zapisuje raport i PR, zmienia status na Code Review',async()=>{
  const DB=openDB();
  let release;
  const gate=new Promise(resolve=>{release=resolve;});
  const MINION=await createLocalMinion(DB,{env:{MINION_OPERATOR_TOKEN:token,OPENAI_API_KEY:'test-key'},checkReady:async()=>true,executeRepair:async(input,{onProgress})=>{
    assert.equal(input.taskId,'agent1');
    await onProgress('Weryfikacja poprawki');
    await gate;
    return {state:'succeeded',attempts:1,files:[repair.location],checks:[{name:'Build',ok:true}],pullRequestUrl:'https://github.com/sylwester-steuer-bot/blueprint-minions/pull/42',message:'PR gotowy.'};
  }});
  try{
    const env={DB,MINION,MINION_OPERATOR_TOKEN:token};
    const response=await worker.fetch(req('/api/tasks/agent1/repair',post()),env);
    assert.equal(response.status,202);
    release();
    await MINION.idle();
    assert.equal((await task(DB)).status,'code_review');
    assert.equal((await task(DB)).pullRequestUrl,'https://github.com/sylwester-steuer-bot/blueprint-minions/pull/42');
    assert.equal((await getRun(DB)).run.state,'succeeded');
    const html=await (await worker.fetch(req('/tasks/agent1'),{DB})).text();
    assert.ok(html.includes('Otwórz Pull Request'));
    assert.ok(html.includes('/pull/42'));
  }finally{release();await MINION.idle();DB.close();}
});

test('przerwany run wymaga człowieka i nie uruchamia się ponownie samoczynnie',async()=>{
  const DB=openDB();
  try{
    await DB.prepare("INSERT INTO minion_runs(id,task_number,state,input_json) VALUES('test',1,'running','{}') RETURNING id").first();
    await DB.prepare("UPDATE tasks SET status='in_progress' WHERE number=1 RETURNING number").first();
    const MINION=await createLocalMinion(DB,{env:{},executeRepair:async()=>{throw new Error('Nie powinno się uruchomić');}});
    await MINION.idle();
    assert.equal((await getRun(DB)).run.state,'human_required');
    assert.equal((await task(DB)).status,'open');
  }finally{DB.close();}
});

test('zmiana zgłoszenia podczas kontroli gotowości nie uruchamia naprawy starego opisu',async()=>{
  const DB=openDB();
  let dispatches=0;
  const MINION={async fetch(r){
    if(r.method==='GET'){
      await DB.prepare("UPDATE tasks SET title = 'Nowa treść od użytkownika' WHERE number = 1 RETURNING number").first();
      return Response.json({ready:true});
    }
    dispatches++;return Response.json({}, {status:202});
  }};
  try{
    const response=await worker.fetch(req('/api/tasks/agent1/repair',post()),{DB,MINION,MINION_OPERATOR_TOKEN:token});
    assert.equal(response.status,409);
    assert.equal(dispatches,0);
    assert.equal((await getRun(DB)).run,null);
    assert.equal((await task(DB)).title,'Nowa treść od użytkownika');
  }finally{DB.close();}
});
