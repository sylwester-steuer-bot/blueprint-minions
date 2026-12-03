import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPair, exportJWK, createLocalJWKSet, SignJWT } from 'jose';
import { authorizeOperator } from '../src/operator-auth.js';
import worker from '../src/worker.js';
import app from '../../src/worker.js';
import { openDB } from '../scripts/local-db.mjs';

const operator = 'private-operator-key-012345678901234567890123456789';
const base = 'http://127.0.0.1:3000';
const input = { location:'formularz/public/locales/pl.json', incorrectText:'Zgłoś szkodęę', correctText:'Zgłoś szkodę' };
const req = (path,options) => new Request(base+path,options);
function local(DB) {
  return { DB, LOCAL_MINION_ENABLED:'true', MINION_BRIDGE_URL:'http://127.0.0.1:12345', MINION_BRIDGE_TOKEN:'c'.repeat(64), MINION_AUTH_MODE:'local', MINION_OPERATOR_TOKEN:operator,
    MINION:{async fetch(request){
      if(request.method==='GET')return Response.json({ready:true});
      assert.ok(!(await request.text()).includes(operator));
      return Response.json({accepted:true},{status:202});
    }} };
}
const post = (origin=base) => ({ method:'POST', headers:{'Content-Type':'application/json',...(origin ? {Origin:origin} : {})},body:JSON.stringify(input) });

test('lokalny formularz nie pobiera ani nie ujawnia klucza; backend przyjmuje naprawę bez wpisywania sekretu',async()=>{
  const DB=openDB();
  try{
    const env=local(DB);
    const response=await worker.fetch(req('/tasks/agent1/repair'),env);
    assert.equal(response.status,200);
    const html=await response.text();
    assert.ok(!html.includes('name="operatorToken"'));
    assert.ok(!html.includes(operator));
    assert.ok(!html.includes(env.MINION_BRIDGE_TOKEN));
    assert.ok(html.includes('Uprawnienia operatora potwierdzone'));
    const accepted=await worker.fetch(req('/api/tasks/agent1/repair',post()),env);
    assert.equal(accepted.status,202);
    const run=await DB.prepare('SELECT input_json FROM minion_runs').first();
    assert.ok(!run.input_json.includes(operator));
    assert.ok(!run.input_json.includes('operatorToken'));
  }finally{DB.close();}
});

test('automatyczny klucz nie działa dla obcej strony, POST bez Origin, zewnętrznego hosta i niepełnego środowiska',async()=>{
  const DB=openDB();
  try{
    const env=local(DB);
    for(const options of [post('https://evil.example'),post(null),{...post(),headers:{...post().headers,'Sec-Fetch-Site':'cross-site'}}]){
      assert.equal((await worker.fetch(req('/api/tasks/agent1/repair',options),env)).status,403);
    }
    assert.equal((await authorizeOperator(new Request('https://tasks.example/tasks/agent1/repair'),env)).authorized,false);
    assert.equal((await authorizeOperator(req('/tasks/agent1/repair'),{...env,LOCAL_MINION_ENABLED:undefined})).authorized,false);
    assert.equal((await DB.prepare('SELECT count(*) AS n FROM minion_runs').first()).n,0);
  }finally{DB.close();}
});

test('jawny tryb ręczny zachowuje pole klucza, a chmurowy tryb bez Access odmawia dostępu',async()=>{
  const DB=openDB();
  try{
    const env={...local(DB),MINION_AUTH_MODE:'operator-token'};
    assert.ok((await (await worker.fetch(req('/tasks/agent1/repair'),env)).text()).includes('name="operatorToken"'));
    assert.equal((await worker.fetch(req('/api/tasks/agent1/repair',post()),env)).status,403);
    assert.equal((await app.fetch(new Request('https://tasks.example/tasks'),{MINION_AUTH_MODE:'cloudflare-access'})).status,403);
    assert.equal((await app.fetch(new Request('https://tasks.example/'),{MINION_AUTH_MODE:'local'})).status,403);
  }finally{DB.close();}
});

const {privateKey,publicKey}=await generateKeyPair('RS256');
const jwk=await exportJWK(publicKey);jwk.kid='test-key';jwk.alg='RS256';
const keySet=createLocalJWKSet({keys:[jwk]});
const issuer='https://test-team.cloudflareaccess.com';
const cloud={MINION_AUTH_MODE:'cloudflare-access',CF_ACCESS_TEAM_DOMAIN:issuer,CF_ACCESS_AUD:'test-audience'};
async function sign({aud='test-audience',iss=issuer,exp=Math.floor(Date.now()/1000)+300,nbf=Math.floor(Date.now()/1000)-1,key=privateKey,subject='operator-user'}={}){
 return new SignJWT({nbf}).setProtectedHeader({alg:'RS256',kid:'test-key'}).setIssuedAt().setSubject(subject).setIssuer(iss).setAudience(aud).setExpirationTime(exp).sign(key);
}
const cloudRequest=token=>new Request('https://tasks.example/tasks/agent1/repair',{headers:{'Cf-Access-Jwt-Assertion':token}});

test('Cloudflare Access sprawdza podpis, issuer, AUD, ważność i nbf',async()=>{
  const valid=await sign();
  assert.deepEqual(await authorizeOperator(cloudRequest(valid),cloud,{keySet}),{authorized:true,automatic:true});
  const other=await generateKeyPair('RS256');
  for(const token of [await sign({aud:'other-app'}),await sign({iss:'https://other.cloudflareaccess.com'}),await sign({exp:Math.floor(Date.now()/1000)-60}),await sign({nbf:Math.floor(Date.now()/1000)+60}),await sign({key:other.privateKey}),await sign({subject:''}),'invalid.jwt.value']){
    assert.equal((await authorizeOperator(cloudRequest(token),cloud,{keySet})).authorized,false);
  }
  assert.equal((await authorizeOperator(new Request('https://tasks.example/'),cloud,{keySet})).authorized,false);
  assert.equal((await authorizeOperator(cloudRequest(valid),{...cloud,CF_ACCESS_AUD:''},{keySet})).authorized,false);
  assert.equal((await authorizeOperator(cloudRequest(valid),{...cloud,CF_ACCESS_TEAM_DOMAIN:'https://evil.example'},{keySet})).authorized,false);
});
