import {repairDefaults} from '../../youtrack/src/minion.js';
﻿import {createLLMPlanner} from '../../agent/src/llm.js';
import {safeFailure} from '../../agent/src/errors.js';
import {validateRepair,planEdits} from '../../agent/src/policy.js';
import {discoverCandidates} from '../../agent/src/discovery.js';
import {CloudWorkspace} from './workspace.js';
import config from '../../agent/config.json' with {type:'json'};
export async function modelCheck(env,{withSource=false,plannerFactory=createLLMPlanner,workspaceFactory=options=>new CloudWorkspace(options)}={}){
 const started=Date.now();let workspace,stage='model';
 try{
  const llm=plannerFactory(env);
  let input={taskId:'agent1',description:'Sprawdzenie komunikacji modelu. Nie wybieraj poprawki, jeśli nie ma kandydatów.',pageContext:'Test połączenia',incorrectText:'Testt',correctText:'Test',repository:config.repository,location:config.sourceRoot},candidates=[],files;
  if(withSource){
   const active=await env.DB.prepare("SELECT count(*) AS n FROM minion_runs WHERE state IN ('queued','running')").first();if(active.n)return Response.json({ok:false,error:'Agent jest aktywny.'},{status:409});
   const previous=await env.DB.prepare('SELECT input_json FROM minion_runs ORDER BY created_at DESC,id DESC LIMIT 1').first();
   let raw;
   if(previous)raw=JSON.parse(previous.input_json);
   else{const task=await env.DB.prepare('SELECT * FROM tasks WHERE number=1').first();if(!task)return Response.json({ok:false,error:'Brak zgłoszenia do sprawdzenia.'},{status:404});raw={...repairDefaults(task),taskId:'agent1',repository:config.repository,description:task.title+'\n'+task.story+'\n'+task.acceptance};}
   input=validateRepair(raw,config);stage='prepare';workspace=workspaceFactory({env,config,runId:crypto.randomUUID()});await workspace.prepare(input.taskId);files=await workspace.files();candidates=discoverCandidates(files,input,config);stage='model';
  }
  const decision=await llm.planner({input,candidates,failures:[],attempt:1});
  if(withSource&&decision.action==='fix')planEdits(files,candidates,decision,input);
  return Response.json({ok:true,provider:llm.provider,model:llm.model,action:decision.action,candidates:candidates.length,durationMs:Date.now()-started,published:false,filesChanged:false},{headers:{'Cache-Control':'no-store'}});
 }catch(error){const detail=String(error?.message||'').toLowerCase();const runtimeReason=detail.includes('illegal invocation')?'UNBOUND_RUNTIME_FUNCTION':detail.includes('redirect')?'REDIRECT_MODE':detail.includes('signal')?'ABORT_SIGNAL':detail.includes('headers')?'REQUEST_HEADERS':detail.includes('io')||detail.includes('i/o')?'IO_CONTEXT':'UNCLASSIFIED';return Response.json({ok:false,runtimeReason,errorType:error?.name||'Error',...safeFailure(error,stage),durationMs:Date.now()-started,published:false,filesChanged:false},{status:502,headers:{'Cache-Control':'no-store'}});}finally{await workspace?.close().catch(()=>{});}
}
