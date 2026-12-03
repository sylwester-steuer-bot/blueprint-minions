import {test} from 'node:test';import assert from 'node:assert/strict';
import {geminiPlanner} from '../src/gemini.js';import {runMinion} from '../src/runner.js';import {safeFailure,modelError} from '../src/errors.js';import {modelCheck} from '../../src/cloud/model-check.js';
const config={repository:'owner/repo',sourceRoot:'formularz/public/',maxAttempts:2,checks:[]},path=config.sourceRoot+'pl.json';
const input={taskId:'agent1',repository:config.repository,description:'Popraw etykietę',incorrectText:'Testt',correctText:'Test',location:path};
function workspace(){return {prepare:async()=>({branch:'minion/agent1-fixture'}),files:async()=>new Map([[path,'{"submit":"Testt"}']]),write:async()=>assert.fail('Nie może zmienić pliku przy błędzie modelu'),verify:async()=>assert.fail('Nie może przejść do kontroli'),close:async()=>{}};}
test('błędy HTTP modelu zachowują kod i etap bez ujawniania treści dostawcy ani klucza',async()=>{
 for(const status of [400,401,403,404,429,500,503]){
  const planner=geminiPlanner({apiKey:'private-secret',model:'test-model',fetcher:async()=>new Response('private-secret provider detail',{status})});
  const report=await runMinion(input,{config,workspace:workspace(),planner});assert.equal(report.state,'human_required');assert.equal(report.failure.stage,'model');assert.equal(report.failure.code,'LLM_HTTP_ERROR');assert.equal(report.failure.httpStatus,status);assert.equal(report.attempts,1);assert.deepEqual(report.files,[]);assert.ok(!JSON.stringify(report).includes('private-secret'));assert.ok(!JSON.stringify(report).includes('provider detail'));
 }
});
test('timeout, ucięcie odpowiedzi i niepoprawny JSON mają oddzielne bezpieczne kody',async()=>{
 assert.equal(safeFailure(new DOMException('secret','TimeoutError'),'model').code,'LLM_TIMEOUT');
 const truncated=geminiPlanner({apiKey:'secret',model:'test',fetcher:async()=>Response.json({candidates:[{finishReason:'MAX_TOKENS'}]})});await assert.rejects(truncated({input,candidates:[],attempt:1,failures:[]}),e=>e.minionCode==='LLM_RESPONSE_TRUNCATED');
 const invalid=geminiPlanner({apiKey:'secret',model:'test',fetcher:async()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:'secret invalid JSON'}]}}]})});await assert.rejects(invalid({input,candidates:[],attempt:1,failures:[]}),e=>e.minionCode==='LLM_INVALID_DECISION'&&!e.message.includes('secret'));
});
test('diagnostyka modelu zwraca przyczynę bez tworzenia PR i bez sekretów',async()=>{
 const env={GEMINI_API_KEY:'private-secret'};const response=await modelCheck(env,{plannerFactory:()=>({planner:async()=>{throw modelError('LLM_HTTP_ERROR',429);}})});assert.equal(response.status,502);const body=await response.json();assert.equal(body.httpStatus,429);assert.equal(body.filesChanged,false);assert.equal(body.published,false);assert.ok(!JSON.stringify(body).includes(env.GEMINI_API_KEY));
});
test('udany test komunikacji nie uruchamia workspace ani publikacji',async()=>{
 let called=false;const response=await modelCheck({}, {plannerFactory:()=>({provider:'gemini',model:'test',planner:async({candidates})=>{assert.equal(candidates.length,0);return {action:'human'};}}),workspaceFactory:()=>{called=true;}});const body=await response.json();assert.equal(body.ok,true);assert.equal(body.action,'human');assert.equal(called,false);assert.equal(body.published,false);
});
test('nieznane wyjątki nie ujawniają surowych sekretów w raporcie',async()=>{
 const report=await runMinion(input,{config,workspace:workspace(),planner:async()=>{throw Error('GEMINI_API_KEY=private-secret');}});assert.equal(report.failure.code,'LLM_CONNECTION_ERROR');assert.ok(!JSON.stringify(report).includes('private-secret'));
});

test('przekierowanie API LLM jest odrzucane bez ponawiania i przekazywania klucza pod inny adres',async()=>{
 let calls=0;const planner=geminiPlanner({apiKey:'private-secret',model:'test',fetcher:async(url,options)=>{calls++;assert.equal(options.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://example.invalid'}});}});await assert.rejects(planner({input,candidates:[],attempt:1,failures:[]}),e=>e.minionCode==='LLM_HTTP_ERROR');assert.equal(calls,1);
});

test('diagnostyka po resecie korzysta ze zgłoszenia bez zapisu plików i runów',async()=>{
 const {openDB}=await import('../../youtrack/scripts/local-db.mjs');const DB=openDB();let closed=false;
 try{const response=await modelCheck({DB},{withSource:true,workspaceFactory:()=>({prepare:async()=>{},files:async()=>new Map([['formularz/public/locales/pl.json','{"claim.submit":"Zgłoś szkodęę"}']]),write:async()=>assert.fail('Diagnostyka nie zapisuje plików'),close:async()=>{closed=true;}}),plannerFactory:()=>({provider:'gemini',model:'test',planner:async({input,candidates})=>{assert.equal(input.taskId,'agent1');assert.equal(candidates.length,1);return{action:'fix',rationale:'Poprawa',changes:[{path:candidates[0].path,occurrence:0}]};}})});const result=await response.json();assert.equal(result.ok,true);assert.equal(result.filesChanged,false);assert.equal(result.published,false);assert.equal(closed,true);assert.equal((await DB.prepare('SELECT count(*) AS n FROM minion_runs').first()).n,0);}finally{DB.close();}
});
