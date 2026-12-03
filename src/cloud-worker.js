import {modelCheck} from './cloud/model-check.js';
﻿import app from './worker.js';
import {DurableObject} from 'cloudflare:workers';
import {cloudBinding} from './cloud/binding.js';
import {createCloudQueue} from './cloud/queue.js';
import {CloudWorkspace} from './cloud/workspace.js';
import config from '../agent/config.json' with {type:'json'};
export {MinionSandbox} from './cloud/sandbox.js';
export class MinionQueue extends DurableObject {
 constructor(ctx,env){super(ctx,env);this.queue=createCloudQueue(ctx,env);}
 fetch(request){return this.queue.fetch(request);}
 alarm(){return this.queue.alarm();}
}
async function deploymentCheck(env){
 const active=await env.DB.prepare("SELECT count(*) AS n FROM minion_runs WHERE state IN ('queued','running')").first();if(active.n)return Response.json({error:'Agent jest aktywny.'},{status:409});
 const workspace=new CloudWorkspace({env,config,runId:crypto.randomUUID()});let stage='probe';
 try{
  const probe=await workspace.check.run('probe',{},false);if(probe.internet||!probe.isolatedUser||probe.secretsPresent)throw Error('Niepoprawna izolacja kontenera testowego.');
  stage='clone';await workspace.prepare('agent1');const files=await workspace.files();const path='formularz/public/locales/pl.json',original=files.get(path);if(!original)throw Error('Brak formularza.');
  const json=JSON.parse(original);if(!['Zgłoś szkodęę','Zgłoś szkodę'].includes(json['claim.submit']))throw Error('Nieznana etykieta.');
  const replacement=json['claim.submit']==='Zgłoś szkodęę'?'Zgłoś szkodę':'Zgłoś szkodęę';const text=original.replace('"'+json['claim.submit']+'"','"'+replacement+'"');const edits=new Map([[path,text]]);await workspace.write(edits);
  stage='checks';const checks=await workspace.verify(edits,[...config.checks,config.visualCheck]);return Response.json({ok:checks.every(x=>x.ok),checks,networkIsolated:!probe.internet,unprivileged:probe.isolatedUser,secretsAbsent:!probe.secretsPresent,modelCalled:false,published:false},{headers:{'Cache-Control':'no-store'}});
 }catch{return Response.json({ok:false,stage,error:'Sprawdzenie wykonania w chmurze nie powiodło się.'},{status:503});}finally{await workspace.close();}
}
export default {
 async fetch(request,env,ctx){
  if(['/__minion/deploy-check','/__minion/model-check'].includes(new URL(request.url).pathname)){
   if(request.method!=='POST'||request.headers.has('Origin')||request.headers.get('Authorization')!=='Bearer '+env.MINION_OPERATOR_TOKEN||!(env.MINION_OPERATOR_TOKEN?.length>=32))return new Response(null,{status:404});
   return new URL(request.url).pathname==='/__minion/model-check'?modelCheck(env,{withSource:new URL(request.url).searchParams.get('scenario')==='last-run'}):deploymentCheck(env);
  }
  return app.fetch(request,{...env,MINION:cloudBinding(env),MINION_CONFIG:config},ctx);
 },
 scheduled(event,env,ctx){ctx.waitUntil(env.MINION_QUEUE.getByName('dispatcher').fetch(new Request('https://minion/wake',{method:'POST'})));}
};
