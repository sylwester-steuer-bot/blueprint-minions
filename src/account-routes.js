import { accountConfigured, authorizeSharedAccount, loginAccount, logoutAccount, secureTransport, sameOrigin, sessionCookie } from './shared-account.js';
import { accountView } from './account-view.js';
const headers = {'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
const html=(content,status=200,extra={})=>new Response(content,{status,headers:{...headers,'Content-Type':'text/html; charset=utf-8',...extra}});
const fail=(message,status)=>new Response(message,{status,headers});
const redirect=(path,extra={})=>new Response(null,{status:303,headers:{...headers,Location:path,...extra}});
function safeNext(value) { return typeof value==='string' && value.startsWith('/') && !value.startsWith('//') && !/[\\\r\n]/.test(value) && !/^\/(login|logout)([/?#]|$)/.test(value) ? value : '/'; }
async function formInput(request) {
  if((request.headers.get('Content-Type')||'').split(';')[0]!=='application/x-www-form-urlencoded')throw Error('format');
  const reader=request.body?.getReader();if(!reader)throw Error('body');const chunks=[];let size=0;
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();throw Error('size');}chunks.push(value);}
  const bytes=new Uint8Array(size);let offset=0;for(const value of chunks){bytes.set(value,offset);offset+=value.length;}
  return new URLSearchParams(new TextDecoder().decode(bytes));
}
export async function sharedAccountGate(request,env) {
  if(env.MINION_AUTH_MODE!=='shared-account')return null;
  if(!secureTransport(request))return fail('Logowanie wymaga połączenia HTTPS.',403);
  const url=new URL(request.url), read=['GET','HEAD'].includes(request.method);
  // Only the login stylesheet is public; application assets still require a session.
  if(url.pathname==='/assets/styles.css'&&read)return env.ASSETS.fetch(request);
  if(!accountConfigured(env))return fail('Wspólne konto nie zostało skonfigurowane. Administrator musi ustawić sekrety konta.',503);
  try {
    if(url.pathname==='/login') {
      if(read)return request.method==='HEAD'?html(null):html(accountView({next:safeNext(url.searchParams.get('next'))}));
      if(request.method!=='POST')return fail('Niedozwolona metoda.',405);
      if(!sameOrigin(request))return fail('Niedozwolone źródło żądania.',403);
      let input;try{input=await formInput(request);}catch{return fail('Niepoprawne dane logowania.',400);}
      const next=safeNext(input.get('next')), username=input.get('username')||'', password=input.get('password')||'';
      if(!username||username.length>64||!password||password.length>256)return html(accountView({next,error:'Podaj poprawny login i hasło.'}),400);
      const result=await loginAccount(request,env,username,password);
      if(result.limited)return html(accountView({next,error:'Zbyt wiele prób logowania. Spróbuj ponownie za 15 minut.'}),429,{'Retry-After':String(result.retryAfter)});
      if(result.invalid)return html(accountView({next,error:'Niepoprawny login lub hasło.'}),401);
      return redirect(next,{'Set-Cookie':sessionCookie(request,result.token)});
    }
    const operator=await authorizeSharedAccount(request,env);
    if(!operator.authorized) {
      if(operator.status===503)return fail(operator.error,503);
      if(url.pathname.startsWith('/api/'))return Response.json({error:operator.error},{status:operator.status,headers});
      if(!read)return fail(operator.error,operator.status);
      return redirect('/login?next='+encodeURIComponent(safeNext(url.pathname+url.search)));
    }
    if(url.pathname==='/logout') {
      if(read)return request.method==='HEAD'?html(null):html(accountView({logout:true}));
      if(request.method!=='POST')return fail('Niedozwolona metoda.',405);
      await logoutAccount(request,env);
      return redirect('/login',{'Set-Cookie':sessionCookie(request,'',0)});
    }
    return null;
  }catch{return fail('Logowanie jest chwilowo niedostępne. Spróbuj ponownie później.',503);}
}
