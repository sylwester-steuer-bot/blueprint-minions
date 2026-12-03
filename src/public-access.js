const denied = () => ({authorized:false,automatic:true,error:'Niedozwolone źródło żądania.',status:403});
export function authorizePublic(request) {
  const url=new URL(request.url);
  if(!['GET','HEAD','OPTIONS'].includes(request.method) && (request.headers.get('Origin')!==url.origin || request.headers.get('Sec-Fetch-Site')==='cross-site'))return denied();
  return {authorized:true,automatic:true};
}
export function publicAccessGate(request,env) {
  if(env.MINION_AUTH_MODE!=='public')return null;
  const result=authorizePublic(request);
  if(!result.authorized)return new Response(result.error,{status:403,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}});
  if(['/login','/logout'].includes(new URL(request.url).pathname))return new Response(null,{status:['GET','HEAD'].includes(request.method)?303:405,headers:{Location:'/', 'Cache-Control':'no-store'}});
  return null;
}
