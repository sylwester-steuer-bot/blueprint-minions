const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
const unhex = value => Uint8Array.from(value.match(/../g), x => parseInt(x, 16));
export function secureTransport(request) { const url=new URL(request.url);return url.protocol==='https:' || (url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)); }
export const sessionSeconds = 12 * 60 * 60;
export function accountConfigured(env) {
  return typeof env.DEMO_LOGIN_USERNAME === 'string' && /^[a-zA-Z0-9._-]{1,64}$/.test(env.DEMO_LOGIN_USERNAME) &&
    /^pbkdf2-sha256:100000:[0-9a-f]{32}:[0-9a-f]{64}$/.test(env.DEMO_PASSWORD_HASH || '') &&
    typeof env.DEMO_SESSION_SECRET === 'string' && env.DEMO_SESSION_SECRET.length >= 32;
}
export async function hashPassword(password, salt = hex(crypto.getRandomValues(new Uint8Array(16)))) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const result = await crypto.subtle.deriveBits({ name:'PBKDF2', salt:unhex(salt), iterations:100000, hash:'SHA-256' }, key, 256);
  return `pbkdf2-sha256:100000:${salt}:${hex(result)}`;
}
async function digest(env, values) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(env.DEMO_SESSION_SECRET), {name:'HMAC', hash:'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(JSON.stringify(values))));
}
export const sessionHash = (env, token) => digest(env, ['session', token, env.DEMO_LOGIN_USERNAME, env.DEMO_PASSWORD_HASH]);
export function cookieName(request) { return new URL(request.url).protocol === 'https:' ? '__Host-minion_session' : 'minion_session'; }
export function sessionCookie(request, token, age = sessionSeconds) {
  return `${cookieName(request)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${new URL(request.url).protocol === 'https:' ? '; Secure' : ''}`;
}
export function cookieToken(request) {
  const prefix = cookieName(request) + '=';
  const values = (request.headers.get('Cookie') || '').split(';').map(x => x.trim()).filter(x => x.startsWith(prefix));
  const token = values.length === 1 ? values[0].slice(prefix.length) : '';
  return /^[0-9a-f]{64}$/.test(token) ? token : null;
}
export function sameOrigin(request) {
  return request.headers.get('Origin') === new URL(request.url).origin && request.headers.get('Sec-Fetch-Site') !== 'cross-site';
}
export async function authorizeSharedAccount(request, env) {
  const denied = (error, status=401) => ({ authorized:false, automatic:true, error, status });
  if (!secureTransport(request)) return denied('Logowanie wymaga połączenia HTTPS.',403);
  if (!accountConfigured(env)) return denied('Wspólne konto nie zostało skonfigurowane.',503);
  if (!['GET','HEAD','OPTIONS'].includes(request.method) && !sameOrigin(request)) return denied('Niedozwolone źródło żądania.',403);
  const token = cookieToken(request);
  if (!token) return denied('Zaloguj się do aplikacji.');
  try {
    const row = await env.DB.prepare('SELECT expires_at FROM shared_sessions WHERE token_hash=? AND expires_at>?')
      .bind(await sessionHash(env,token), Math.floor(Date.now()/1000)).first();
    return row ? { authorized:true, automatic:true } : denied('Sesja wygasła. Zaloguj się ponownie.');
  } catch { return denied('Logowanie jest chwilowo niedostępne.',503); }
}
export async function loginAccount(request, env, username, password) {
  const now = Math.floor(Date.now()/1000);
  // CF-Connecting-IP is supplied by Cloudflare. Ignore forwarded headers in local development.
  const host = new URL(request.url).hostname;
  const client = ['127.0.0.1','localhost','[::1]'].includes(host) ? 'local' : request.headers.get('CF-Connecting-IP') || 'unknown';
  const clientHash = await digest(env,['login',client]);
  const results = await env.DB.batch([
    env.DB.prepare('DELETE FROM shared_login_attempts WHERE expires_at<=?').bind(now),
    env.DB.prepare('DELETE FROM shared_sessions WHERE expires_at<=?').bind(now),
    env.DB.prepare(`INSERT INTO shared_login_attempts(client_hash,attempts,expires_at) VALUES(?,1,?)
      ON CONFLICT(client_hash) DO UPDATE SET attempts=attempts+1 RETURNING attempts,expires_at`).bind(clientHash,now+900)
  ]);
  const limit = results[2].results[0];
  if (limit.attempts > 10) return { limited:true, retryAfter:Math.max(1,limit.expires_at-now) };
  const candidate = await hashPassword(password,env.DEMO_PASSWORD_HASH.split(':')[2]);
  // Compare fixed-length MACs with the platform's cryptographic verifier.
  const comparisonKey = await crypto.subtle.importKey('raw',encoder.encode(env.DEMO_SESSION_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
  const expected = await crypto.subtle.sign('HMAC',comparisonKey,encoder.encode(JSON.stringify([env.DEMO_LOGIN_USERNAME,env.DEMO_PASSWORD_HASH])));
  const valid = await crypto.subtle.verify('HMAC',comparisonKey,expected,encoder.encode(JSON.stringify([username,candidate])));
  if (!valid) return { invalid:true };
  const token = hex(crypto.getRandomValues(new Uint8Array(32)));
  const statements = [env.DB.prepare('INSERT INTO shared_sessions(token_hash,expires_at) VALUES(?,?)').bind(await sessionHash(env,token),now+sessionSeconds),
    env.DB.prepare('DELETE FROM shared_login_attempts WHERE client_hash=?').bind(clientHash)];
  const previous = cookieToken(request);
  if(previous) statements.push(env.DB.prepare('DELETE FROM shared_sessions WHERE token_hash=?').bind(await sessionHash(env,previous)));
  await env.DB.batch(statements);
  return { token };
}
export async function logoutAccount(request,env) {
  const token=cookieToken(request);
  if(token) await env.DB.prepare('DELETE FROM shared_sessions WHERE token_hash=? RETURNING token_hash').bind(await sessionHash(env,token)).all();
}
