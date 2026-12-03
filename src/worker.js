import { publicAccessGate } from './public-access.js';
import { sharedAccountGate } from './account-routes.js';
import { demoRoute, demoLocale } from './demo-routes.js';
import { authorizeOperator } from '../youtrack/src/operator-auth.js';
import { agentView } from './agent-view.js';
import { bridgeDatabase, localBridgeEnabled, minionBinding } from './local-bridge.js';
import portal from '../youtrack/src/worker.js';
import { layout } from '../youtrack/src/views.js';

const headers = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'none'; frame-ancestors 'none'; base-uri 'none'"
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const read = request.method === 'GET' || request.method === 'HEAD';
    if (url.pathname === '/__minion/db') return bridgeDatabase(request, env);
    if (localBridgeEnabled(request, env)) {
      let config;
      try { config = JSON.parse(env.MINION_CONFIG_JSON); } catch {}
      env = { ...env, MINION: minionBinding(env), ...(config ? { MINION_CONFIG: config } : {}) };
    }
    const publicResponse = publicAccessGate(request, env);
    if (publicResponse) return publicResponse;
    const accountResponse = await sharedAccountGate(request, env);
    if (accountResponse) return accountResponse;
    const mode = env.MINION_AUTH_MODE || 'operator-token';
    if (mode === 'cloudflare-access' || (mode === 'local' && !localBridgeEnabled(request, env)) || !['local','operator-token','cloudflare-access','shared-account','public'].includes(mode)) {
      const operator = await authorizeOperator(request, env);
      if (!operator.authorized) return new Response(operator.error, { status: 403, headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
    }
    if (url.pathname === '/logout' && mode === 'local' && read) return new Response(null, {status:303,headers:{Location:'/', 'Cache-Control':'no-store'}});
    const demoResponse = await demoRoute(request, env);
    if (demoResponse) return demoResponse;
    if (url.pathname === '/agent' || url.pathname === '/api/minion/status') {
      if (!read) return new Response(null, { status: 405 });
      let health = { ready: false, checks: [{ name: 'Połączenie z lokalnym agentem', ok: false }], publishEnabled: false };
      if (env.MINION) {
        try {
          const response = await env.MINION.fetch(new Request('http://minion/health'));
          if (response.ok) health = await response.json();
        } catch {}
      }
      if (url.pathname.startsWith('/api/')) return Response.json(health, { headers: { 'Cache-Control': 'no-store' } });
      return new Response(request.method === 'HEAD' ? null : agentView(health), { headers });
    }
    if (url.pathname === '/' && read) {
      const page = layout('Blueprint Minions', `<div class="heading"><div><p class="eyebrow">BLUEPRINT MINIONS</p><h1>Wybierz obszar pracy</h1><p class="lead">Zarządzaj zgłoszeniami i sprawdzaj demonstracyjny formularz.</p></div></div><div class="home-grid"><section class="card home-card"><h2>Portal zgłoszeń</h2><p>Przeglądaj zadania, twórz nowe i aktualizuj ich status.</p><a class="button primary" href="/tasks">Otwórz zgłoszenia</a></section><section class="card home-card"><h2>Formularz szkody</h2><p>Aplikacja demonstracyjna do ćwiczeń z poprawiania literówek.</p><a class="button primary" href="/formularz/">Otwórz formularz</a></section></div>`, 'home');
      return new Response(request.method === 'HEAD' ? null : page, { headers });
    }
    if (url.pathname === '/formularz' && read) {
      url.pathname = '/formularz/';
      return new Response(null, { status: 308, headers: { Location: url.pathname + url.search } });
    }
    if (url.pathname.startsWith('/formularz/')) {
      if (!read) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
      const response = url.pathname === '/formularz/locales/pl.json' ? await demoLocale(request, env) : await env.ASSETS.fetch(request);
      const result = new Response(response.body, response);
      result.headers.set('X-Content-Type-Options', 'nosniff');
      result.headers.set('X-Frame-Options', 'DENY');
      result.headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'");
      return result;
    }
    return portal.fetch(request, env, ctx);
  }
};
