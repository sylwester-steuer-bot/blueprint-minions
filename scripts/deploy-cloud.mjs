import {readFile,writeFile,mkdir,unlink} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {parseEnv} from 'node:util';
import {join} from 'node:path';
import {resolveLLMConfig} from '../agent/src/llm.js';
const root=process.cwd(),account='3c110710de654d84e4c4e15468a90fa4',domain='minion.e-steuer.cloud';
const local=parseEnv(await readFile(join(root,'agent/.env'),'utf8')),llm=resolveLLMConfig(local);
if(!local.GITHUB_TOKEN||(local.MINION_OPERATOR_TOKEN||'').length<32)throw Error('Uzupełnij prywatną konfigurację GitHub/operatora.');
const configFile=join(root,'wrangler.cloud.jsonc'),config=JSON.parse(await readFile(configFile,'utf8'));
config.vars={MINION_AUTH_MODE:'public',LLM_PROVIDER:llm.provider,MINION_PUBLISH_PR:local.MINION_PUBLISH_PR==='true'?'true':'false',[llm.provider==='gemini'?'GEMINI_MODEL':'OPENAI_MODEL']:llm.model};
const folder=join(root,'.local/cloud-backups',new Date().toISOString().replace(/[:.]/g,'-'));await mkdir(folder,{recursive:true});
const cli=join(root,'node_modules/wrangler/bin/wrangler.js');
function run(args){const result=spawnSync(process.execPath,[cli,...args],{cwd:root,env:{...process.env,CI:'true'},stdio:'inherit'});if(result.status!==0)throw Error('Wrangler nie zakończył polecenia: '+args[0]);}
const auth=spawnSync(process.execPath,[cli,'auth','token','--json'],{cwd:root,env:process.env,encoding:'utf8'});if(auth.status!==0)throw Error('Zaloguj się przez wrangler login.');const token=JSON.parse(auth.stdout).token;if(!token)throw Error('Brak logowania Cloudflare.');
async function api(path,method='GET',body){const response=await fetch('https://api.cloudflare.com/client/v4/'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});const result=await response.json();if(!result.success)throw Error('Cloudflare API: '+JSON.stringify(result.errors?.map(x=>({code:x.code,message:x.message}))));return result.result;}
const domains=await api(`accounts/${account}/workers/domains`),previous=domains.find(d=>d.hostname===domain);await writeFile(join(folder,'domain-before.json'),JSON.stringify(previous||null,null,2));
console.log('Kopia zdalnej bazy przed migracjami: '+folder);
run(['d1','export','minion-tasks','--remote','--output',join(folder,'database.sql'),'--config',configFile]);
run(['d1','migrations','apply','minion-tasks','--remote','--config',configFile]);
// Correct only the seeded issue's target after the shared migration for local demos.
run(['d1','execute','minion-tasks','--remote','--config',configFile,'--command',"UPDATE tasks SET acceptance=replace(replace(acceptance,'Docelowa aplikacja: http://127.0.0.1:3000/formularz/.','Docelowa aplikacja: https://minion.e-steuer.cloud/formularz/.'),'Docelowa aplikacja: https://minion.e-steuer.cloud.','Docelowa aplikacja: https://minion.e-steuer.cloud/formularz/.') WHERE number=1 AND service='polaris-claims' AND title LIKE 'US-01:%';"]);
config.workers_dev=true;delete config.routes;await writeFile(configFile,JSON.stringify(config,null,2)+'\n');
console.log('Wdrożenie na adres techniczny; domena użytkowników pozostaje bez zmian.');
run(['deploy','--config',configFile]);
const secretFile=join(root,'.local/cloud-secrets.json');const secrets={GITHUB_TOKEN:local.GITHUB_TOKEN,MINION_OPERATOR_TOKEN:local.MINION_OPERATOR_TOKEN,[llm.provider==='gemini'?'GEMINI_API_KEY':'OPENAI_API_KEY']:llm.apiKey};
await writeFile(secretFile,JSON.stringify(secrets),{mode:0o600});try{run(['secret','bulk',secretFile,'--config',configFile]);}finally{await unlink(secretFile).catch(()=>{});}
const subdomain=await api(`accounts/${account}/workers/subdomain`);const staging=`https://${config.name}.${subdomain.subdomain}.workers.dev`;
console.log('Weryfikacja nowej aplikacji: '+staging);
async function check(origin){
 for(const path of ['/','/tasks','/formularz/','/demo/reset']){const response=await fetch(origin+path);if(!response.ok)throw Error('Nie działa '+path+' ('+response.status+')');}
 const health=await(await fetch(origin+'/api/minion/status')).json();if(!health.ready||health.runtime!=='cloudflare')throw Error('Agent chmurowy nie jest gotowy.');
 let verified=false;
 for(let attempt=0;attempt<4;attempt++){
  const response=await fetch(origin+'/__minion/deploy-check',{method:'POST',headers:{Authorization:'Bearer '+local.MINION_OPERATOR_TOKEN},signal:AbortSignal.timeout(600000)});
  let result;try{result=JSON.parse(await response.text());}catch{result={ok:false,status:response.status,error:'Trwa propagacja wersji Workera lub sekretów.'};}
  await writeFile(join(folder,'deployment-check.json'),JSON.stringify(result,null,2));
  if(response.ok&&result.ok&&result.networkIsolated&&result.unprivileged&&result.secretsAbsent){console.log(JSON.stringify(result));verified=true;break;}
  if(response.status===409||response.ok)break;
  if(attempt<3){console.log('Oczekiwanie na propagację Workera/kontenera przed kontrolą.');await new Promise(resolve=>setTimeout(resolve,10000));}
 }
 if(!verified)throw Error('Weryfikacja kontenerów nie powiodła się. Szczegóły w kopii wdrożenia.');
}
await check(staging);
console.log('Kontrole przeszły. Przełączenie '+domain+' na nową aplikację.');
// Wrangler applies the explicitly requested custom-domain change after verification.
config.workers_dev=false;config.routes=[{pattern:domain,custom_domain:true}];await writeFile(configFile,JSON.stringify(config,null,2)+'\n');
run(['deploy','--config',configFile]);
let health;
for(let attempt=0;attempt<10;attempt++){try{const home=await fetch('https://'+domain+'/');const status=await fetch('https://'+domain+'/api/minion/status');if(home.ok&&status.ok){const value=await status.json();if(value.ready&&value.runtime==='cloudflare'){health=value;break;}}}catch{}await new Promise(resolve=>setTimeout(resolve,3000));}
if(!health)throw Error('Sprawdź gotowość agenta po przełączeniu.');
await writeFile(join(root,'.local/cloud-deployment.json'),JSON.stringify({domain,worker:config.name,deployedAt:new Date().toISOString(),backup:folder,health},null,2));
console.log('Wdrożono https://'+domain+'; lokalne npm start zachowane.');
