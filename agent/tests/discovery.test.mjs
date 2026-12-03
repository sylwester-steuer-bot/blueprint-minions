import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateRepair} from '../src/policy.js';
import {discoverCandidates} from '../src/discovery.js';
import {runMinion} from '../src/runner.js';
import portal from '../../youtrack/src/worker.js';
import {openDB} from '../../youtrack/scripts/local-db.mjs';
const config={repository:'owner/repo',sourceRoot:'formularz/public/',maxAttempts:2,checks:[]};
const claim='formularz/public/locales/claims.json',contact='formularz/public/locales/contact.json';
const input={taskId:'agent1',repository:config.repository,description:'Popraw przycisk wysłania w formularzu szkody.',pageContext:'Formularz zgłoszenia szkody, przycisk wysłania na dole',incorrectText:'Wyślijj',correctText:'Wyślij'};
const files=new Map([
 [claim,'{"claim.submit":"Wyślijj"}'],[contact,'{"contact.submit":"Wyślijj"}'],
 ['formularz/public/claims.html','<title>Zgłoszenie szkody</title><form aria-label="Formularz szkody"><h1>Zgłoś szkodę</h1><button data-i18n="claim.submit">Ładowanie</button></form>'],
 ['formularz/public/contact.html','<title>Kontakt</title><form aria-label="Formularz kontaktowy"><h1>Napisz do nas</h1><button data-i18n="contact.submit">Ładowanie</button></form>'],
 ['youtrack/public/other.json','{"other.submit":"Wyślijj"}'],['agent/.env','SECRET=Wyślijj'],['formularz/public/app.js','const label="Wyślijj";']
]);
function workspace(source=files){const changed=new Map(),calls={verify:0,push:0};return {changed,calls,async prepare(){return{branch:'minion/agent1-fixture'};},async files(){return source;},async write(edits){for(const [p,v] of edits)changed.set(p,v);},async verify(){calls.verify++;return[{name:'Zakres zmiany',ok:true}];},async commitAndPush(){calls.push++;},async reset(){}};}

test('brak ścieżki uruchamia wyszukiwanie w dozwolonej aplikacji; stare API i ograniczenia pozostają',()=>{
 const auto=validateRepair(input,config);assert.equal(auto.location,config.sourceRoot);assert.equal(auto.pageContext,input.pageContext);
 assert.equal(validateRepair({...input,location:''},config).location,config.sourceRoot);
 assert.equal(validateRepair({...input,location:claim},config).location,claim);
 assert.equal(validateRepair({...input,pageContext:undefined},config).pageContext,input.description);
 for(const value of ['../agent/.env','agent/.env','formularz/public/../.env','formularz/public/.env'])assert.throws(()=>validateRepair({...input,location:value},config));
 assert.throws(()=>validateRepair({...input,pageContext:123},config));assert.throws(()=>validateRepair({...input,pageContext:'x'.repeat(501)},config));
});
test('wyszukiwanie rozróżnia kontekst formularzy przez klucze i odwołania HTML, nie wysyła sekretów',()=>{
 const candidates=discoverCandidates(files,validateRepair(input,config),config);assert.equal(candidates.length,2);
 const found=candidates.find(c=>c.path===claim);assert.equal(found.translationKey,'claim.submit');assert.equal(found.pageHints[0].title,'Zgłoszenie szkody');assert.deepEqual(found.pageHints[0].forms,['Formularz szkody']);assert.ok(found.pageHints[0].elements[0].includes('data-i18n="claim.submit"'));
 assert.equal(candidates.find(c=>c.path===contact).pageHints[0].title,'Kontakt');assert.ok(!JSON.stringify(candidates).includes('SECRET'));
 const restricted=discoverCandidates(files,validateRepair({...input,location:contact},config),config);assert.equal(restricted.length,1);assert.equal(restricted[0].path,contact);
});
test('runner bez wskazania pliku przekazuje kontekst modelowi i poprawia tylko znaleziony formularz',async()=>{
 const work=workspace();let selected=0;
 const report=await runMinion(input,{config,workspace:work,publishEnabled:false,planner:async({input:received,candidates})=>{assert.equal(received.pageContext,input.pageContext);assert.equal(candidates.length,2);const choice=candidates.find(c=>c.pageHints.some(h=>h.forms.includes('Formularz szkody')));selected++;return {action:'fix',rationale:'Pasujący formularz',changes:[{path:choice.path,occurrence:choice.occurrence}]};}});
 assert.equal(report.state,'verified');assert.equal(selected,1);assert.deepEqual(report.files,[claim]);assert.equal(work.changed.get(claim),'{"claim.submit":"Wyślij"}');assert.ok(!work.changed.has(contact));assert.equal(report.discovery.candidates,2);assert.equal(work.calls.push,0);
});
test('niejednoznaczność i zbyt wiele wyników wymagają doprecyzowania bez zmian i PR',async()=>{
 const work=workspace();const report=await runMinion(input,{config,workspace:work,planner:async()=>({action:'human',rationale:'Dwa pasujące formularze',changes:[]})});assert.equal(report.state,'human_required');assert.ok(report.message.includes('Doprecyzuj'));assert.equal(work.changed.size,0);assert.equal(work.calls.verify,0);
 const many=new Map(Array.from({length:41},(_,i)=>[`formularz/public/${i}.txt`,'Wyślijj']));let called=false;const over=await runMinion(input,{config,workspace:workspace(many),planner:async()=>{called=true;}});assert.equal(over.state,'human_required');assert.equal(called,false);assert.ok(over.message.includes('zbyt wiele'));
 const absent=await runMinion({...input,incorrectText:'Wyślijjj'}, {config,workspace:workspace(),planner:async()=>{throw Error('Nie powinien być wywołany');}});assert.equal(absent.state,'human_required');assert.ok(absent.message.includes('Nie znaleziono'));
});
test('portal przyjmuje opis formularza bez pliku, zapisuje kontekst i nie ujawnia klucza operatora',async()=>{
 const DB=openDB(),operator='test-only-operator-token-12345678901234567890';const env={DB,MINION_OPERATOR_TOKEN:operator,MINION_CONFIG:config,MINION:{fetch:async r=>Response.json(r.method==='GET'?{ready:true}:{accepted:true},{status:r.method==='GET'?200:202})}};
 const origin='http://127.0.0.1:3000';try{
  const page=await(await portal.fetch(new Request(origin+'/tasks/agent1/repair'),env)).text();assert.ok(page.includes('name="pageContext"'));assert.ok(!page.includes('name="location"'));assert.ok(!page.includes(operator));
  const response=await portal.fetch(new Request(origin+'/api/tasks/agent1/repair',{method:'POST',headers:{Origin:origin,Authorization:'Bearer '+operator,'Content-Type':'application/json'},body:JSON.stringify({pageContext:input.pageContext,incorrectText:'Zgłoś szkodęę',correctText:'Zgłoś szkodę'})}),env);assert.equal(response.status,202);
  const row=await DB.prepare('SELECT input_json FROM minion_runs').first(),stored=JSON.parse(row.input_json);assert.equal(stored.pageContext,input.pageContext);assert.equal(stored.location,config.sourceRoot);assert.ok(!row.input_json.includes(operator));
 }finally{DB.close();}
});
