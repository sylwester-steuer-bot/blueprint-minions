import { authorizeOperator } from '../youtrack/src/operator-auth.js';
import { resetSharedDemo, demoBackup, demoSummary, validResetId } from './demo-reset.js';
import { resetView } from './demo-reset-view.js';

const headers = { 'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY', 'Content-Security-Policy':"default-src 'self'; style-src 'self'; script-src 'none'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'" };
const html = (content,status=200) => new Response(content,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
const fail = (message,status) => new Response(message,{status,headers:{...headers,'Content-Type':'text/plain; charset=utf-8'}});
async function readInput(request,api) {
  const type=(request.headers.get('Content-Type') || '').split(';')[0];
  if(type!==(api?'application/json':'application/x-www-form-urlencoded'))throw new Error('Nieobsługiwany format danych.');
  const reader=request.body?.getReader();let size=0;const chunks=[];
  if(!reader)throw new Error('Brak potwierdzenia.');
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>8192){await reader.cancel();throw new Error('Zbyt duże żądanie.');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const value of chunks){bytes.set(value,offset);offset+=value.byteLength;}
  const text=new TextDecoder().decode(bytes);
  return api?JSON.parse(text):Object.fromEntries(new URLSearchParams(text));
}

export async function demoRoute(request,env) {
  const url=new URL(request.url),path=url.pathname;
  const backupPath=path.match(/^\/demo\/backups\/([0-9a-f-]+)$/);
  if(path!=='/demo/reset'&&path!=='/api/demo/reset'&&!backupPath)return null;
  const read=['GET','HEAD'].includes(request.method),api=path.startsWith('/api/');
  const operator=await authorizeOperator(request,env);
  if(!operator.authorized)return fail(operator.error,403);
  if(!operator.automatic)return fail('Reset ze strony wymaga trybu publicznego, lokalnego, wspólnego konta lub logowania przez Cloudflare Access.',403);
  try {
    if(backupPath){
      if(!read)return fail('Niedozwolona metoda.',405);
      const backup=await demoBackup(env.DB,backupPath[1]);
      if(!backup)return fail('Nie znaleziono kopii.',404);
      return new Response(request.method==='HEAD'?null:JSON.stringify(backup,null,2),{headers:{...headers,'Content-Type':'application/json; charset=utf-8','Content-Disposition':`attachment; filename="demo-backup-${backup.id}.json"`}});
    }
    if(read&&!api){
      const summary=await demoSummary(env.DB);
      const recent=await env.DB.prepare('SELECT id,created_at FROM demo_backups WHERE applied=1 ORDER BY created_at DESC,rowid DESC LIMIT 5').all();
      const completed=validResetId(url.searchParams.get('done'))?await demoBackup(env.DB,url.searchParams.get('done')):null;
      return request.method==='HEAD'?new Response(null,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}}):html(resetView({summary,recent:recent.results,completed}));
    }
    if(request.method!=='POST')return fail('Niedozwolona metoda.',405);
    if(request.headers.get('Origin')!==url.origin||request.headers.get('Sec-Fetch-Site')==='cross-site')return fail('Niedozwolone źródło żądania.',403);
    let input;
    try{input=await readInput(request,api);}catch{return fail('Niepoprawne dane resetu.',400);}
    if(input?.confirmation!=='RESET'||!validResetId(input?.requestId))return fail('Potwierdź przywrócenie demonstracji na stronie resetu.',400);
    const result=await resetSharedDemo(env.DB,{origin:url.origin,requestId:input.requestId});
    if(result.blocked){
      const error='Agent obecnie pracuje. Poczekaj na zakończenie przebiegu i spróbuj ponownie.';
      return api?Response.json({error},{status:409,headers}):html(resetView({summary:await demoSummary(env.DB),error}),409);
    }
    return api?Response.json({backupId:result.id,repeated:result.repeated,taskPath:'/tasks/agent1'},{headers}):new Response(null,{status:303,headers:{...headers,Location:'/demo/reset?done='+result.id}});
  }catch{return fail('Reset jest chwilowo niedostępny. Dane nie zostały przywrócone. Uruchom aplikację ponownie, aby zastosować wymagane migracje.',503);}
}

export async function demoLocale(request,env) {
  const response=await env.ASSETS.fetch(request);
  if(!response.ok)return response;
  let override;
  try{override=(await env.DB.prepare('SELECT label_override FROM demo_state WHERE id=1').first())?.label_override;}catch{}
  const outputHeaders=new Headers(response.headers);
  outputHeaders.set('Cache-Control','no-store');outputHeaders.delete('ETag');outputHeaders.delete('Content-Length');
  if(!override||request.method==='HEAD')return new Response(response.body,{status:response.status,headers:outputHeaders});
  const values=await response.json();values['claim.submit']=override;
  outputHeaders.set('Content-Type','application/json; charset=utf-8');
  return new Response(JSON.stringify(values),{status:response.status,headers:outputHeaders});
}
