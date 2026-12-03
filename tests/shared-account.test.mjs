import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import app from '../src/worker.js';
import portal from '../youtrack/src/worker.js';
import {openDB} from '../youtrack/scripts/local-db.mjs';
import {hashPassword,authorizeSharedAccount} from '../src/shared-account.js';
import {authorizeOperator} from '../youtrack/src/operator-auth.js';
const base='https://minion.e-steuer.cloud', password='test-only-password-1234567890';
const passwordHash=await hashPassword(password);
function fixture(){return {DB:openDB(),MINION_AUTH_MODE:'shared-account',DEMO_LOGIN_USERNAME:'minion',DEMO_PASSWORD_HASH:passwordHash,DEMO_SESSION_SECRET:'test-only-session-secret-12345678901234567890',MINION_OPERATOR_TOKEN:'test-only-operator-token-123456789012345678901',MINION:{fetch:async()=>Response.json({ready:true})},ASSETS:{fetch:async()=>new Response('asset')}};}
const request=(path,options={})=>new Request(base+path,options);
function loginOptions(values={},headers={}){return {method:'POST',headers:{Origin:base,'Content-Type':'application/x-www-form-urlencoded',...headers},body:new URLSearchParams({username:'minion',password,...values})};}
async function login(env){const response=await app.fetch(request('/login',loginOptions()),env);assert.equal(response.status,303);return response.headers.get('Set-Cookie').split(';')[0];}

test('wspólne konto chroni całą aplikację, API i zasoby; login nie ujawnia sekretów',async()=>{
 const env=fixture();try{
  for(const path of ['/','/tasks','/formularz/','/formularz/app.js','/demo/reset','/demo/backups/'+randomUUID()]){const r=await app.fetch(request(path),env);assert.equal(r.status,303);assert.ok(r.headers.get('Location').startsWith('/login?next='));}
  for(const path of ['/api/tasks','/api/minion/status','/api/demo/reset'])assert.equal((await app.fetch(request(path),env)).status,401);
  assert.equal((await portal.fetch(request('/tasks'),env)).status,303);
  const page=await app.fetch(request('/login?next=/tasks/agent1'),env),html=await page.text();assert.equal(page.status,200);assert.ok(html.includes('autocomplete="current-password"'));for(const secret of [password,passwordHash,env.DEMO_SESSION_SECRET,env.MINION_OPERATOR_TOKEN])assert.ok(!html.includes(secret));
  assert.equal(page.headers.get('Cache-Control'),'no-store');assert.equal((await app.fetch(request('/assets/styles.css'),env)).status,200);
  assert.equal((await app.fetch(new Request('http://minion.e-steuer.cloud/login'),env)).status,403);
 }finally{env.DB.close();}
});
test('prawidłowe logowanie daje bezpieczne cookie, dostęp i autoryzację operatora bez klucza',async()=>{
 const env=fixture();try{
  const r=await app.fetch(request('/login',loginOptions({next:'/tasks/agent1'})),env);assert.equal(r.status,303);assert.equal(r.headers.get('Location'),'/tasks/agent1');
  const set=r.headers.get('Set-Cookie');for(const flag of ['__Host-minion_session=','HttpOnly','Secure','SameSite=Lax','Path=/','Max-Age=43200'])assert.ok(set.includes(flag));
  const cookie=set.split(';')[0], req=request('/demo/reset',{headers:{Cookie:cookie}});
  assert.equal((await app.fetch(req,env)).status,200);assert.equal((await authorizeOperator(req,env)).authorized,true);
  assert.equal((await app.fetch(request('/api/tasks',{headers:{Cookie:cookie}}),env)).status,200);
  const record=await env.DB.prepare('SELECT * FROM shared_sessions').first();assert.ok(!JSON.stringify(record).includes(cookie.split('=')[1]));assert.equal(record.token_hash.length,64);
  const invalidRepair=await app.fetch(request('/tasks/agent1/repair',{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/x-www-form-urlencoded'},body:''}),env);assert.equal(invalidRepair.status,422);
  const malformedReset=await app.fetch(request('/api/demo/reset',{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:'{}'}),env);assert.equal(malformedReset.status,400);
  const reset=await app.fetch(request('/api/demo/reset',{method:'POST',headers:{Cookie:cookie,Origin:base,'Content-Type':'application/json'},body:JSON.stringify({requestId:randomUUID(),confirmation:'RESET'})}),env);assert.equal(reset.status,200);assert.equal((await app.fetch(request('/api/tasks',{headers:{Cookie:cookie}}),env)).status,200,'Reset demonstracji zachowuje sesję');
 }finally{env.DB.close();}
});
test('fałszywa, wygasła, wylogowana i sprzed zmiany hasła sesja są odrzucane',async()=>{
 const env=fixture();try{
  const cookie=await login(env);
  assert.equal((await app.fetch(request('/api/tasks',{headers:{Cookie:'__Host-minion_session='+'0'.repeat(64)}}),env)).status,401);
  assert.equal((await authorizeSharedAccount(request('/',{headers:{Cookie:cookie}}),{...env,DEMO_SESSION_SECRET:'other-secret-'.repeat(4)})).authorized,false);
  assert.equal((await authorizeSharedAccount(request('/',{headers:{Cookie:cookie}}),{...env,DEMO_PASSWORD_HASH:await hashPassword('different-password')})).authorized,false);
  const confirmation=await app.fetch(request('/logout',{headers:{Cookie:cookie}}),env);assert.equal(confirmation.status,200);assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM shared_sessions').first()).n,1);
  const logout=await app.fetch(request('/logout',{method:'POST',headers:{Cookie:cookie,Origin:base}}),env);assert.equal(logout.status,303);assert.ok(logout.headers.get('Set-Cookie').includes('Max-Age=0'));assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM shared_sessions').first()).n,0);
  assert.equal((await app.fetch(request('/api/tasks',{headers:{Cookie:cookie}}),env)).status,401);
  const second=await login(env);await env.DB.prepare('UPDATE shared_sessions SET expires_at=0 RETURNING token_hash').all();assert.equal((await app.fetch(request('/api/tasks',{headers:{Cookie:second}}),env)).status,401);
 }finally{env.DB.close();}
});
test('limit prób jest trwały w D1, obejmuje różne loginy i wygasa',async()=>{
 const env=fixture();try{
  for(let i=0;i<10;i++)assert.equal((await app.fetch(request('/login',loginOptions({username:'wrong'+i,password:'bad'})),env)).status,401);
  const blocked=await app.fetch(request('/login',loginOptions()),env);assert.equal(blocked.status,429);assert.ok(Number(blocked.headers.get('Retry-After'))>0);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM shared_sessions').first()).n,0);
  await env.DB.prepare('UPDATE shared_login_attempts SET expires_at=0 RETURNING client_hash').all();assert.equal((await app.fetch(request('/login',loginOptions()),env)).status,303);
 }finally{env.DB.close();}
});
test('logowanie, reset i wylogowanie odrzucają CSRF; przekierowania pozostają lokalne',async()=>{
 const env=fixture();try{
  assert.equal((await app.fetch(request('/login',loginOptions({}, {Origin:'https://evil.invalid'})),env)).status,403);
  const missingOrigin=loginOptions();delete missingOrigin.headers.Origin;assert.equal((await app.fetch(request('/login',missingOrigin),env)).status,403);
  const oversized=loginOptions({password:'a'.repeat(5000)});assert.equal((await app.fetch(request('/login',oversized),env)).status,400);
  for(const next of ['//evil.invalid','https://evil.invalid','/\\evil.invalid','/logout','/login?next=/']){const r=await app.fetch(request('/login',loginOptions({next})),env);assert.equal(r.headers.get('Location'),'/');}
  const cookie=await login(env);
  for(const path of ['/api/demo/reset','/logout','/api/tasks'])assert.equal((await app.fetch(request(path,{method:'POST',headers:{Cookie:cookie,Origin:'https://evil.invalid'}}),env)).status,403);
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM tasks').first()).n,1);
 }finally{env.DB.close();}
});
test('brak sekretów albo błąd bazy zamyka dostęp, a restart zachowuje sesję',async()=>{
 const env=fixture();try{
  for(const key of ['DEMO_LOGIN_USERNAME','DEMO_PASSWORD_HASH','DEMO_SESSION_SECRET']){const broken={...env,[key]:''};assert.equal((await app.fetch(request('/'),broken)).status,503);assert.equal((await app.fetch(request('/login'),broken)).status,503);}
  const cookie=await login(env);assert.equal((await app.fetch(request('/tasks',{headers:{Cookie:cookie}}),{...env})).status,200);
  const broken={...env,DB:{prepare(){throw Error('private database detail');}}};const response=await app.fetch(request('/tasks',{headers:{Cookie:cookie}}),broken);assert.equal(response.status,503);assert.ok(!(await response.text()).includes('private database detail'));
 }finally{env.DB.close();}
});
