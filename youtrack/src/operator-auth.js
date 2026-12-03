import { authorizePublic } from '../../src/public-access.js';
import { authorizeSharedAccount } from '../../src/shared-account.js';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { localBridgeEnabled } from '../../src/local-bridge.js';

const keySets = new Map();
const forbidden = message => ({ authorized: false, automatic: true, error: message });

export async function authorizeOperator(request, env, { keySet } = {}) {
  const mode = env.MINION_AUTH_MODE || 'operator-token';
  if (mode === 'public') return authorizePublic(request);
  if (mode === 'shared-account') return authorizeSharedAccount(request, env);
  if (mode === 'operator-token') return { authorized: true, automatic: false };
  const url = new URL(request.url);
  if (mode === 'local') {
    if (!localBridgeEnabled(request, env)) return forbidden('Automatyczna autoryzacja lokalna jest dostępna wyłącznie na tym komputerze.');
    if (request.headers.has('Origin') && request.headers.get('Origin') !== url.origin) return forbidden('Niedozwolone źródło żądania.');
    if (request.headers.get('Sec-Fetch-Site') === 'cross-site') return forbidden('Niedozwolone źródło żądania.');
    if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) return forbidden('Uruchom naprawę ze strony zgłoszenia.');
    return { authorized: true, automatic: true };
  }
  if (mode !== 'cloudflare-access') return forbidden('Niepoprawny tryb autoryzacji operatora.');
  const issuer = (env.CF_ACCESS_TEAM_DOMAIN || '').replace(/\/$/, '');
  const audience = (env.CF_ACCESS_AUD || '').trim();
  if (!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer) || !/^[A-Za-z0-9._-]{1,512}$/.test(audience)) return forbidden('Operator musi skonfigurować Cloudflare Access dla tej aplikacji.');
  const token = request.headers.get('Cf-Access-Jwt-Assertion');
  if (!token || token.length > 16384) return forbidden('Zaloguj się przez Cloudflare Access.');
  if (request.method === 'POST' && !url.pathname.startsWith('/api/') && request.headers.get('Origin') !== url.origin) return forbidden('Niedozwolone źródło żądania.');
  try {
    if (!keySet) {
      if (!keySets.has(issuer)) keySets.set(issuer, createRemoteJWKSet(new URL(issuer + '/cdn-cgi/access/certs'), { timeoutDuration: 5000 }));
      keySet = keySets.get(issuer);
    }
    const { payload } = await jwtVerify(token, keySet, { algorithms: ['RS256'], issuer, audience, requiredClaims: ['sub', 'iat', 'exp'], clockTolerance: 5 });
    if (typeof payload.sub !== 'string' || !payload.sub.trim() || payload.iat > Date.now() / 1000 + 5) return forbidden('Nie udało się potwierdzić uprawnień Cloudflare Access.');
    return { authorized: true, automatic: true };
  } catch { return forbidden('Nie udało się potwierdzić uprawnień Cloudflare Access.'); }
}
