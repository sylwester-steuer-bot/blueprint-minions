import {runMinion} from '../../agent/src/runner.js';
import {createLLMPlanner} from '../../agent/src/llm.js';
import {githubPublisher} from '../../agent/src/github.js';
import {cloudHealth} from './binding.js';
import {CloudWorkspace} from './workspace.js';
import config from '../../agent/config.json' with {type:'json'};
const timeoutReport={state:'human_required',message:'Wykonanie w chmurze zostało przerwane lub przekroczyło czas. Sprawdź gałąź i GitHub przed ponownym uruchomieniem.'};
export async function finishCloudRun(DB,id,report){
 const row=await DB.prepare("UPDATE minion_runs SET state=?,report_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND state='running' RETURNING task_number").bind(report.state,JSON.stringify(report),id).first();
 if(row)await DB.prepare("UPDATE tasks SET status=?,pull_request_url=CASE WHEN ?='succeeded' THEN ? ELSE pull_request_url END WHERE number=? AND status='in_progress' RETURNING number").bind(report.state==='succeeded'?'code_review':'open',report.state,report.pullRequestUrl||'',row.task_number).first();
}
export function createCloudQueue(ctx,env,{workspaceFactory=options=>new CloudWorkspace(options),executeRepair=runMinion,plannerFactory=createLLMPlanner}={}){
 async function wake(){if(await ctx.storage.get('active'))return;await ctx.storage.setAlarm(Date.now()+100);}
 async function cleanup(id){await Promise.allSettled(['work-','check-'].map(prefix=>env.MINION_SANDBOX.getByName(prefix+id).stop()));}
 return {
  async fetch(request){
   if(request.method==='GET')return Response.json(cloudHealth(env,config),{headers:{'Cache-Control':'no-store'}});
   if(new URL(request.url).pathname==='/wake'){await wake();return new Response(null,{status:202});}
   let input;try{input=await request.json();}catch{return new Response(null,{status:400});}
   if(typeof input.id!=='string'||!/^[a-f0-9-]{36}$/.test(input.id))return new Response(null,{status:400});
   const row=await env.DB.prepare('SELECT state FROM minion_runs WHERE id=?').bind(input.id).first();
   if(!row||!['queued','running'].includes(row.state))return new Response(null,{status:409});
   await wake();return Response.json({accepted:true},{status:202});
  },
  async alarm(){
   const active=await ctx.storage.get('active');
   if(active){if(active.deadline>Date.now()){await ctx.storage.setAlarm(active.deadline);return;}await finishCloudRun(env.DB,active.id,timeoutReport);await cleanup(active.id);await ctx.storage.delete('active');await wake();return;}
   // A previous isolate may have stopped between the D1 claim and the durable marker.
   const interrupted=await env.DB.prepare("SELECT id FROM minion_runs WHERE state='running'").all();for(const row of interrupted.results){await finishCloudRun(env.DB,row.id,timeoutReport);await cleanup(row.id);}
   const next=await env.DB.prepare("SELECT id FROM minion_runs WHERE state='queued' ORDER BY created_at,id LIMIT 1").first();if(!next){await ctx.storage.deleteAlarm();return;}
   const row=await env.DB.prepare("UPDATE minion_runs SET state='running' WHERE id=? AND state='queued' RETURNING *").bind(next.id).first();if(!row){await wake();return;}
   const deadline=Date.now()+12*60000;await ctx.storage.put('active',{id:row.id,deadline});await ctx.storage.setAlarm(deadline);
   const workspace=workspaceFactory({env,config,runId:row.id});let report;
   try{
    const llm=plannerFactory(env);
    report=await executeRepair(JSON.parse(row.input_json),{config,workspace,planner:llm.planner,publish:githubPublisher({token:env.GITHUB_TOKEN,repository:config.repository,baseBranch:config.baseBranch}),publishEnabled:env.MINION_PUBLISH_PR==='true',onProgress:async message=>{
     const updated=await env.DB.prepare("UPDATE minion_runs SET report_json=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=? AND state='running' RETURNING id").bind(JSON.stringify({state:'running',message,llm:{provider:llm.provider,model:llm.model}}),row.id).first();if(!updated)throw Error('Przebieg zakończony.');
    }});report.llm={provider:llm.provider,model:llm.model};
   }catch{report=timeoutReport;}
   try{await finishCloudRun(env.DB,row.id,report);}finally{await workspace.close().catch(()=>{});await ctx.storage.delete('active');await wake();}
  }
 };
}
