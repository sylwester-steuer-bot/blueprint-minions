export class CloudWorkspace {
 constructor({env,config,runId}){Object.assign(this,{env,config,runId});this.work=env.MINION_SANDBOX.getByName('work-'+runId);this.check=env.MINION_SANDBOX.getByName('check-'+runId);}
 async prepare(taskId){this.branch='minion/'+taskId+'-'+crypto.randomUUID();return this.work.run('prepare',{repository:this.config.repository,baseBranch:this.config.baseBranch,branch:this.branch,token:this.env.GITHUB_TOKEN},true);}
 async files(){return new Map(await this.work.run('files',{},true));}
 async write(edits){await this.work.run('write',{edits:[...edits]},true);}
 async reset(originals){return this.write(originals);}
 async verify(edits,checks){
  const results=[];try{await this.work.run('diff',{edits:[...edits]},true);results.push({name:'Zakres diff i obecność poprawnego tekstu',ok:true});}catch{results.push({name:'Zakres diff i obecność poprawnego tekstu',ok:false});}
  if(checks.length){try{const files=await this.work.run('files',{},true);results.push(...await this.check.run('check',{files,checks},false));}catch{results.push(...checks.map(check=>({name:check.name,ok:false})));}}
  return results;
 }
 async commitAndPush(paths,taskId){return this.work.run('publish',{paths,taskId,branch:this.branch,token:this.env.GITHUB_TOKEN},true);}
 async close(){await Promise.allSettled([this.work.stop(),this.check.stop()]);}
}
