import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import app from '../src/worker.js';
import portal from '../youtrack/src/worker.js';
import {openDB} from '../youtrack/scripts/local-db.mjs';
const base='https://minion.e-steuer.cloud';
const req=(path,options)=>new Request(base+path,options);
function fixture(){return {DB:openDB(),MINION_AUTH_MODE:'public',MINION_OPERATOR_TOKEN:'private-test-only-operator-token-123456789012345',ASSETS:{fetch:async()=>new Response('asset')},MINION:{fetch:async request=>Response.json(request.method==='GET'?{ready:true}:{accepted:true},{status:request.method==='GET'?200:202})}};}
const post=value=>({method:'POST',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(value)});
test('public: strony, API i reset bez loginu, cookie ani sekretów konta',async()=>{
 const env=fixture();try{
  for(const path of ['/','/tasks','/formularz/','/demo/reset','/tasks/agent1/repair','/api/tasks'])assert.equal((await app.fetch(req(path),env)).status,200,path);
  const html=await(await app.fetch(req('/tasks/agent1/repair'),env)).text();assert.ok(!html.includes('name="operatorToken"'));assert.ok(!html.includes(env.MINION_OPERATOR_TOKEN));assert.ok(!html.includes('href="/logout"'));
  for(const path of ['/login','/logout']){const result=await app.fetch(req(path),env);assert.equal(result.status,303);assert.equal(result.headers.get('Location'),'/');}
  assert.equal((await portal.fetch(req('/tasks'),env)).status,200);
 }finally{env.DB.close();}
});
test('public: naprawa bez klucza użytkownika i reset działają z zachowaniem blokady aktywnego agenta',async()=>{
 const env=fixture();try{
  const repair=await app.fetch(req('/api/tasks/agent1/repair',post({pageContext:'Formularz szkody, przycisk wysłania',incorrectText:'Zgłoś szkodęę',correctText:'Zgłoś szkodę'})),env);assert.equal(repair.status,202);
  const row=await env.DB.prepare('SELECT input_json FROM minion_runs').first();assert.ok(!row.input_json.includes(env.MINION_OPERATOR_TOKEN));
  const id=randomUUID();assert.equal((await app.fetch(req('/api/demo/reset',post({requestId:id,confirmation:'RESET'})),env)).status,409);
  await env.DB.prepare("UPDATE minion_runs SET state='verified' RETURNING id").all();
  assert.equal((await app.fetch(req('/api/demo/reset',post({requestId:id,confirmation:'RESET'})),env)).status,200);
  assert.equal((await app.fetch(req('/demo/backups/'+id),env)).status,200);
 }finally{env.DB.close();}
});
test('public: obcy Origin i zapis bez Origin pozostają odrzucane',async()=>{
 const env=fixture();try{
  for(const path of ['/api/tasks','/api/tasks/agent1/repair','/api/demo/reset'])for(const origin of [undefined,'https://evil.invalid']){const options=post({});if(origin)options.headers.Origin=origin;else delete options.headers.Origin;assert.equal((await app.fetch(req(path,options),env)).status,403);}
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM minion_runs').first()).n,0);
 }finally{env.DB.close();}
});
