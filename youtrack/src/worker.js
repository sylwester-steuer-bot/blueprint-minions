import { publicAccessGate } from '../../src/public-access.js';
import { sharedAccountGate } from '../../src/account-routes.js';
import { authorizeOperator } from './operator-auth.js';
import { findTask, insertTask, listTasks, markdown, statuses, updateTask, validateTask } from './tasks.js';
import { detailView, errorView, listView, newView } from './views.js';
import { activeRun, latestRun, readRepairInput, startRepair } from './minion.js';
import { repairView } from './minion-views.js';

const security = {
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'DENY', 'Cache-Control': 'no-store',
  'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'none'; img-src 'self' data:; connect-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'"
};
const html = (body, status = 200) => new Response(body, { status, headers: { ...security, 'Content-Type': 'text/html; charset=utf-8' } });
const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { ...security, 'Content-Type': 'application/json; charset=utf-8', ...headers } });
const fail = (api, status, message) => api ? json({ error: message }, status) : html(errorView(status, message), status);
const redirect = (location) => new Response(null, { status: 303, headers: { ...security, Location: location } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const api = path === '/api' || path.startsWith('/api/');
    const read = request.method === 'GET' || request.method === 'HEAD';
    try {
      const publicResponse = publicAccessGate(request, env);
      if (publicResponse) return publicResponse;
      const accountResponse = await sharedAccountGate(request, env);
      if (accountResponse) return accountResponse;
      if (path.startsWith('/assets/') && read) return env.ASSETS.fetch(request);
      if (path === '/' && read) return redirect('/tasks');
      if (path === '/tasks/new' && read) return html(newView());
      const repair = path.match(/^\/(api\/)?tasks\/(agent[1-9]\d{0,14})\/repair$/);
      const runs = path.match(/^\/api\/tasks\/(agent[1-9]\d{0,14})\/runs$/);
      if (repair || runs) {
        const task = await findTask(env.DB, repair ? repair[2] : runs[1]);
        if (!task) return fail(api, 404, 'Nie znaleziono zgłoszenia.');
        if (runs && read) return json({ run: await latestRun(env.DB, task.number) });
        const operator = await authorizeOperator(request, env);
        if (!operator.authorized) return fail(api, 403, operator.error);
        if (repair && read && !api) {
          let health = env.MINION ? { ready: false } : undefined;
          if (env.MINION) {
            try { const response = await env.MINION.fetch(new Request('http://minion/health')); if (response.ok) health = await response.json(); }
            catch { health = { ready: false }; }
          }
          return html(repairView(task, { config: env.MINION_CONFIG, connected: Boolean(env.MINION), health, automaticOperator: operator.automatic }));
        }
        if (!repair || request.method !== 'POST') return new Response(null, { status: 405, headers: { ...security, Allow: runs ? 'GET, HEAD' : api ? 'POST' : 'GET, HEAD, POST' } });
        if ((request.headers.has('Origin') && request.headers.get('Origin') !== url.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') return fail(api, 403, 'Niedozwolone źródło żądania.');
        let input;
        try { input = await readRepairInput(request, api); }
        catch { return fail(api, 400, 'Niepoprawne dane naprawy.'); }
        if (operator.automatic) input.operatorToken = env.MINION_OPERATOR_TOKEN;
        const result = await startRepair(task, input, env);
        if (result.error) return api ? json({ error: result.error }, result.status) : html(repairView(task, { config: env.MINION_CONFIG, values: input, error: result.error, connected: Boolean(env.MINION), automaticOperator: operator.automatic }), result.status);
        return api ? json({ runId: result.id, path: task.path }, 202) : redirect(task.path);
      }
      const edit = path.match(/^\/tasks\/(agent[1-9]\d{0,14})\/edit$/);
      const apiEdit = request.method === 'PUT' && path.match(/^\/api\/tasks\/(agent[1-9]\d{0,14})$/);
      let existing;
      if (edit || apiEdit) {
        existing = await findTask(env.DB, (edit || apiEdit)[1]);
        if (!existing) return fail(api, 404, 'Nie znaleziono zgłoszenia.');
        if (!read && await activeRun(env.DB, existing.number)) return fail(api, 409, 'Edycja jest zablokowana na czas aktywnej naprawy AI.');
        if (read) return html(newView(existing, {}, existing));
        if (edit && request.method !== 'POST') return new Response(null, { status: 405, headers: { ...security, Allow: 'GET, HEAD, POST' } });
      }
      if (path === '/tasks' || path === '/api/tasks' || existing) {
        if (read) {
          const filters = { q: (url.searchParams.get('q') || '').trim(), status: url.searchParams.get('status') || '',
            limit: Number(url.searchParams.get('limit') ?? 50), offset: Number(url.searchParams.get('offset') ?? 0) };
          if (filters.q.length > 180 || (filters.status && !Object.hasOwn(statuses, filters.status)) ||
              !Number.isInteger(filters.limit) || filters.limit < 1 || filters.limit > 100 ||
              !Number.isSafeInteger(filters.offset) || filters.offset < 0) return fail(api, 400, 'Niepoprawne filtry lub zakres strony.');
          const result = await listTasks(env.DB, filters);
          return api ? json(result) : html(listView(result, filters));
        }
        if (request.method === 'POST' || apiEdit) {
          // Publiczny portal demo; odrzucamy próby wysłania formularza z innej witryny.
          const origin = request.headers.get('Origin');
          if ((origin && origin !== url.origin) || request.headers.get('Sec-Fetch-Site') === 'cross-site') return fail(api, 403, 'Niedozwolone źródło żądania.');
          if (Number(request.headers.get('Content-Length') || 0) > 65536) return fail(api, 413, 'Zgłoszenie jest zbyt duże.');
          const type = (request.headers.get('Content-Type') || '').split(';')[0].trim();
          if (!(api ? type === 'application/json' : type === 'application/x-www-form-urlencoded')) return fail(api, 415, 'Nieobsługiwany format danych.');
          // Ograniczenie także dla strumieni bez nagłówka Content-Length.
          const reader = request.body?.getReader();
          let size = 0;
          const chunks = [];
          if (reader) {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              size += value.byteLength;
              if (size > 65536) { await reader.cancel(); return fail(api, 413, 'Zgłoszenie jest zbyt duże.'); }
              chunks.push(value);
            }
          }
          const bytes = new Uint8Array(size);
          let position = 0;
          for (const chunk of chunks) { bytes.set(chunk, position); position += chunk.byteLength; }
          const text = new TextDecoder().decode(bytes);
          let input;
          try { input = api ? JSON.parse(text) : Object.fromEntries(new URLSearchParams(text)); }
          catch { return fail(api, 400, 'Niepoprawny JSON.'); }
          const { values, errors } = validateTask(input, existing?.status, existing?.pullRequestUrl);
          if (Object.keys(errors).length) return api ? json({ error: 'Niepoprawne dane zgłoszenia.', fields: errors }, 422) : html(newView(values, errors, existing), 422);
          const task = existing ? await updateTask(env.DB, existing, values) : await insertTask(env.DB, values);
          if (!task) return fail(api, 404, 'Nie znaleziono zgłoszenia.');
          return api ? json(task, existing ? 200 : 201, { Location: task.path }) : redirect(task.path);
        }
        return new Response(null, { status: 405, headers: { ...security, Allow: 'GET, HEAD, POST' } });
      }
      const match = path.match(/^\/(api\/)?tasks\/(agent[1-9]\d{0,14})(\.md)?$/);
      if (match && read && (!match[3] || match[1])) {
        const task = await findTask(env.DB, match[2]);
        if (!task) return fail(api, 404, 'Nie znaleziono zgłoszenia.');
        if (match[3]) return new Response(markdown(task), { headers: { ...security, 'Content-Type': 'text/markdown; charset=utf-8' } });
        return api ? json(task) : html(detailView(task, await latestRun(env.DB, task.number)));
      }
      return fail(api, 404, 'Nie znaleziono strony.');
    } catch (error) {
      console.error('Task portal request failed:', error);
      return fail(api, 503, 'Portal jest chwilowo niedostępny. Spróbuj ponownie później.');
    }
  }
};
