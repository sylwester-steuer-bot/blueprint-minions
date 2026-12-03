import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveLLMConfig, llmStatus, createLLMPlanner } from '../src/llm.js';
import { geminiPlanner } from '../src/gemini.js';
import { runMinion } from '../src/runner.js';

const decision={action:'fix',rationale:'Poprawa etykiety',changes:[{path:'formularz/public/pl.json',occurrence:0}]};
const args={input:{taskId:'agent1'},candidates:[],failures:[],attempt:1};
const reply=(value=decision,extra={})=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify(value)}]}}],...extra});

test('dostawca jest wybierany po kluczu, a oba klucze wymagają jawnego wyboru',()=>{
  assert.equal(resolveLLMConfig({OPENAI_API_KEY:'openai-secret'}).provider,'openai');
  assert.equal(resolveLLMConfig({GEMINI_API_KEY:'gemini-secret'}).provider,'gemini');
  assert.equal(resolveLLMConfig({GEMINI_API_KEY:'gemini-secret',OPENAI_API_KEY:'openai-secret',LLM_PROVIDER:'gemini'}).provider,'gemini');
  assert.equal(resolveLLMConfig({GEMINI_API_KEY:'gemini-secret',OPENAI_API_KEY:'openai-secret',LLM_PROVIDER:'openai',OPENAI_MODEL:'custom-model'}).model,'custom-model');
  for(const env of [{},{OPENAI_API_KEY:' '},{OPENAI_API_KEY:'a',GEMINI_API_KEY:'b'},{LLM_PROVIDER:'other',OPENAI_API_KEY:'a'},{LLM_PROVIDER:'gemini',OPENAI_API_KEY:'a'},{GEMINI_API_KEY:'a',GEMINI_MODEL:'../other?key=secret'}])assert.throws(()=>resolveLLMConfig(env));
  assert.ok(!JSON.stringify(llmStatus({GEMINI_API_KEY:'gemini-secret'})).includes('gemini-secret'));
});

test('Gemini wysyła klucz tylko w nagłówku, kontrakt JSON i dane jako niezaufany kontekst',async()=>{
  let body;
  const planner=geminiPlanner({apiKey:'gemini-secret',model:'test-gemini',fetcher:async(url,options)=>{
    assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/test-gemini:generateContent');
    assert.ok(!url.includes('gemini-secret'));
    assert.equal(options.headers['x-goog-api-key'],'gemini-secret');
    assert.equal(options.redirect,'manual');
    body=JSON.parse(options.body);
    assert.equal(body.generationConfig.responseMimeType,'application/json');
    assert.equal(body.generationConfig.responseJsonSchema.additionalProperties,false);
    assert.match(body.systemInstruction.parts[0].text,/niezaufane dane/);
    assert.equal(body.tools,undefined);
    assert.ok(!options.body.includes('gemini-secret'));
    return reply();
  }});
  assert.deepEqual(await planner(args),decision);
  assert.equal(JSON.parse(body.contents[0].parts[0].text).attempt,1);
});

test('Gemini odrzuca blokadę, ucięcie, pustą odpowiedź i niepoprawne decyzje',async()=>{
  for(const fetcher of [
    async()=>new Response('provider detail',{status:429}),
    async()=>reply(decision,{promptFeedback:{blockReason:'SAFETY'}}),
    async()=>Response.json({candidates:[{finishReason:'MAX_TOKENS',content:{parts:[{text:JSON.stringify(decision)}]}}]}),
    async()=>Response.json({candidates:[]}),
    async()=>reply({action:'run',rationale:'x',changes:[]}),
    async()=>reply({...decision,changes:[{path:'x',occurrence:-1}]}),
    async()=>reply({action:'human',rationale:'x',changes:decision.changes})
  ])await assert.rejects(geminiPlanner({apiKey:'s',model:'test',fetcher})(args));
});

test('fabryka kieruje zapytanie do wybranego dostawcy i nie przełącza po błędzie',async()=>{
  for(const provider of ['openai','gemini']){
    let calls=0;
    const selected=createLLMPlanner({LLM_PROVIDER:provider,OPENAI_API_KEY:'openai-secret',GEMINI_API_KEY:'gemini-secret'},{fetcher:async(url)=>{
      calls++;assert.ok(url.includes(provider==='openai'?'api.openai.com':'generativelanguage.googleapis.com'));
      return new Response(null,{status:503});
    }});
    await assert.rejects(selected.planner(args));
    assert.equal(calls,1);
  }
});

test('decyzja Gemini przechodzi ten sam runner i ogranicza poprawkę do literówki',async()=>{
  const path='formularz/public/pl.json';
  const original='{"submit":"Zgłoś szkodęę"}';
  let written;
  const {planner}=createLLMPlanner({GEMINI_API_KEY:'test-key'},{fetcher:async()=>reply()});
  const report=await runMinion({taskId:'agent1',description:'Popraw literówkę w etykiecie przycisku.',location:path,incorrectText:'Zgłoś szkodęę',correctText:'Zgłoś szkodę',repository:'owner/repo'},{
    config:{repository:'owner/repo',sourceRoot:'formularz/public/',maxAttempts:2,checks:[]},
    planner,publishEnabled:false,
    workspace:{prepare:async()=>({branch:'minion/agent1-random'}),files:async()=>new Map([[path,original]]),write:async edits=>{written=edits;},verify:async()=>[{name:'Zakres poprawki',ok:true}],commitAndPush:async()=>assert.fail('Publikacja wyłączona')},
    publish:async()=>assert.fail('Publikacja wyłączona')
  });
  assert.equal(report.state,'verified');
  assert.equal(written.get(path),'{"submit":"Zgłoś szkodę"}');
});
