import { validateRepair } from '../../agent/src/policy.js';

export const defaultRepairConfig = { repository: 'sylwester-steuer-bot/blueprint-minions', sourceRoot: 'formularz/public/' };
export async function readRepairInput(request, api) {
  const expected = api ? 'application/json' : 'application/x-www-form-urlencoded';
  if ((request.headers.get('Content-Type') || '').split(';')[0] !== expected) throw new Error('Nieobsługiwany format danych.');
  const reader = request.body?.getReader();
  const chunks = [];
  let size = 0;
  if (reader) for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 8192) { await reader.cancel(); throw new Error('Zbyt duże żądanie.'); }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  const text = new TextDecoder().decode(bytes);
  const input = api ? JSON.parse(text) : Object.fromEntries(new URLSearchParams(text));
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('Niepoprawne dane.');
  if (api) input.operatorToken = request.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  return input;
}
export function repairDefaults(task) {
  const line = (label) => task.acceptance.match(new RegExp(`^[- ]*${label}: (.+)$`, 'mi'))?.[1]?.replace(/\.$/, '') || '';
  return { pageContext: line('Miejsce na stronie') || `${task.service} — ${task.title}`, incorrectText: line('Aktualna etykieta'), correctText: line('Oczekiwana etykieta') };
}
export async function latestRun(db, number) {
  const row = await db.prepare('SELECT * FROM minion_runs WHERE task_number = ? ORDER BY created_at DESC, rowid DESC LIMIT 1').bind(number).first();
  return row ? { id: row.id, state: row.state, createdAt: row.created_at, report: JSON.parse(row.report_json) } : null;
}
export async function activeRun(db, number) {
  return db.prepare("SELECT id FROM minion_runs WHERE task_number = ? AND state IN ('queued', 'running')").bind(number).first();
}
export async function startRepair(task, input, env) {
  if (!env.MINION) return { status: 503, error: 'Agent nie jest podłączony.' };
  const token = env.MINION_OPERATOR_TOKEN || '';
  if (token.length < 32 || input.operatorToken !== token) return { status: 403, error: 'Nieprawidłowy klucz operatora.' };
  const config = env.MINION_CONFIG || defaultRepairConfig;
  let repair;
  try {
    repair = validateRepair({ taskId: task.id, description: `${task.title}\n${task.story}\n${task.acceptance}`, location: input.location, pageContext: input.pageContext, incorrectText: input.incorrectText, correctText: input.correctText, repository: config.repository }, config);
  } catch (error) { return { status: 422, error: error.message }; }
  if (!['open', 'in_progress', 'rejected'].includes(task.status)) return { status: 409, error: 'Zgłoszenie jest w weryfikacji lub zostało zamknięte. Najpierw zmień jego status.' };
  if (await activeRun(env.DB, task.number)) return { status: 409, error: 'Naprawa tego zgłoszenia już trwa.' };
  try {
    const health = await env.MINION.fetch(new Request('http://minion/health'));
    if (!health.ok || !(await health.json()).ready) return { status: 503, error: 'Agent nie jest gotowy. Operator musi uzupełnić konfigurację agenta.' };
  } catch { return { status: 503, error: 'Agent jest niedostępny.' }; }
  const id = crypto.randomUUID();
  let row;
  try {
    row = await env.DB.prepare("INSERT INTO minion_runs (id, task_number, state, input_json) SELECT ?, number, 'queued', ? FROM tasks WHERE number = ? AND status IN ('open', 'in_progress', 'rejected') AND title = ? AND story = ? AND acceptance = ? AND service = ? AND priority = ? AND status = ? AND NOT EXISTS (SELECT 1 FROM minion_runs WHERE task_number = ? AND state IN ('queued', 'running')) RETURNING id")
      .bind(id, JSON.stringify(repair), task.number, task.title, task.story, task.acceptance, task.service, task.priority, task.status, task.number).first();
  } catch { return { status: 409, error: 'Nie można uruchomić kolejnej instancji dla tego zgłoszenia.' }; }
  if (!row) return { status: 409, error: 'Stan zgłoszenia się zmienił. Odśwież stronę.' };
  await env.DB.prepare("UPDATE tasks SET status = 'in_progress' WHERE number = ? RETURNING number").bind(task.number).first();
  try {
    const response = await env.MINION.fetch(new Request('http://minion/runs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id }) }));
    if (response.status !== 202) throw new Error('Rejected');
  } catch {
    const report = { state: 'human_required', message: 'Nie udało się przekazać zadania agentowi. Wymagana ręczna kontrola przed ponownym uruchomieniem.' };
    await env.DB.prepare('UPDATE minion_runs SET state = ?, report_json = ? WHERE id = ? RETURNING id').bind(report.state, JSON.stringify(report), id).first();
    await env.DB.prepare("UPDATE tasks SET status = ? WHERE number = ? AND status = 'in_progress' RETURNING number").bind(task.status, task.number).first();
    return { status: 503, error: report.message };
  }
  return { status: 202, id };
}
