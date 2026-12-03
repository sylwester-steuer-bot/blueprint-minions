import {llmStatus} from '../../agent/src/llm.js';
export function cloudHealth(env,config){
 const llm=llmStatus(env),checks=[{name:'Konfiguracja modelu LLM',ok:llm.configured},{name:'Klucz GitHub',ok:typeof env.GITHUB_TOKEN==='string'&&env.GITHUB_TOKEN.length>0},{name:'Wewnętrzny klucz operatora',ok:(env.MINION_OPERATOR_TOKEN||'').length>=32},{name:'Trwała kolejka Durable Objects i D1',ok:Boolean(env.MINION_QUEUE&&env.DB)},{name:'Kontenery wykonawcze Cloudflare',ok:Boolean(env.MINION_SANDBOX)}];
 return {runtime:'cloudflare',ready:checks.every(x=>x.ok),checks,llm,publishEnabled:env.MINION_PUBLISH_PR==='true',visualCheckConfigured:Boolean(config.visualCheck)};
}
export function cloudBinding(env){return {fetch:request=>env.MINION_QUEUE.getByName('dispatcher').fetch(request)};}
