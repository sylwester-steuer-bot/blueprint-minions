import {DurableObject} from 'cloudflare:workers';
export class MinionSandbox extends DurableObject {
 async run(action,payload,network){
  if(!['prepare','files','write','diff','publish','check','probe'].includes(action))throw Error('Niedozwolona operacja.');
  if((action==='check'&&network)||(action==='prepare'&&!network)||(action==='publish'&&!network))throw Error('Niepoprawna izolacja.');
  const saved=await this.ctx.storage.get('network');if(saved!==undefined&&saved!==network)throw Error('Nie można zmienić roli kontenera.');await this.ctx.storage.put('network',network);
  const container=this.ctx.container;if(!container)throw Error('Brak kontenera.');
  if(!container.running){container.start({image:container.images.base,entrypoint:['sleep','infinity'],enableInternet:network,instance:network?'basic':'standard-1'});this.ctx.waitUntil(container.monitor().catch(()=>{}));}
  await container.setInactivityTimeout(600000);
  const bytes=new TextEncoder().encode(JSON.stringify({action,payload}));if(bytes.length>16000000)throw Error('Przekroczony limit danych.');
  const process=await container.exec(['setpriv','--bounding-set=-all','--inh-caps=-all','--ambient-caps=-all','--no-new-privs','--reuid=1000','--regid=1000','--clear-groups','node','/opt/minion/operation.mjs'],{stdin:new ReadableStream({start(controller){controller.enqueue(bytes);controller.close();}}),user:'0:0',env:{PLAYWRIGHT_BROWSERS_PATH:'/ms-playwright'},stderr:'ignore',signal:AbortSignal.timeout(180000)});
  const output=await process.output();if(output.exitCode!==0)throw Error('Operacja kontenera nie powiodła się.');const parsed=JSON.parse(new TextDecoder().decode(output.stdout));if(parsed.error)throw Error('Błąd środowiska wykonawczego.');return parsed.result;
 }
 async stop(){if(this.ctx.container?.running)await this.ctx.container.destroy();}
}
