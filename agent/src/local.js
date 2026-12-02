import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { command, minimalEnv } from './process.js';
import { DockerWorkspace } from './sandbox.js';
import { openAIPlanner } from './openai.js';
import { githubPublisher } from './github.js';
import { runMinion } from './runner.js';

export async function createLocalMinion(DB, { env = process.env, checkReady, executeRepair = runMinion } = {}) {
  const config = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
  if (!/^[\w.-]+\/[\w.-]+$/.test(config.repository) || !/^[\w./-]+$/.test(config.baseBranch) || config.baseBranch.startsWith('-')) throw new Error('Niepoprawna konfiguracja repozytorium.');
  // Nie wznawiamy automatycznie przerwanych runów — mogły już utworzyć gałąź lub PR.
  const interrupted = await DB.prepare("SELECT task_number FROM minion_runs WHERE state IN ('queued', 'running')").all();
  for (const row of interrupted.results) {
    await DB.prepare("UPDATE tasks SET status = 'open' WHERE number = ? AND status = 'in_progress' RETURNING number").bind(row.task_number).first();
  }
  await DB.prepare("UPDATE minion_runs SET state = 'human_required', report_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE state IN ('queued', 'running') RETURNING id")
    .bind(JSON.stringify({ state: 'human_required', message: 'Proces lokalny został przerwany. Sprawdź gałąź i GitHub przed ponownym uruchomieniem.' })).all();
  let queue = Promise.resolve();
  const scheduled = new Set();
  async function readiness() {
    if (!env.OPENAI_API_KEY || !env.GITHUB_TOKEN || !env.OPENAI_MODEL || (env.MINION_OPERATOR_TOKEN || '').length < 32) return false;
    try {
      await command('docker', ['image', 'inspect', env.MINION_SANDBOX_IMAGE || 'node:24-bookworm-slim'], { env: minimalEnv(), timeout: 10000 });
      const response = await fetch(`https://api.github.com/repos/${config.repository}`, { headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) });
      return response.ok && (await response.json()).permissions?.push === true;
    } catch { return false; }
  }
  async function execute(id) {
    const row = await DB.prepare("UPDATE minion_runs SET state = 'running' WHERE id = ? AND state = 'queued' RETURNING *").bind(id).first();
    if (!row) return;
    const workspace = new DockerWorkspace({ root: fileURLToPath(new URL('../.local/workspaces/', import.meta.url)), repository: config.repository, baseBranch: config.baseBranch, token: env.GITHUB_TOKEN, image: env.MINION_SANDBOX_IMAGE || 'node:24-bookworm-slim', runId: id });
    let report;
    try {
      report = await executeRepair(JSON.parse(row.input_json), {
        config, workspace, publishEnabled: env.MINION_PUBLISH_PR === 'true',
        planner: openAIPlanner({ apiKey: env.OPENAI_API_KEY, model: env.OPENAI_MODEL }),
        publish: githubPublisher({ token: env.GITHUB_TOKEN, repository: config.repository, baseBranch: config.baseBranch }),
        onProgress: async message => {
          await DB.prepare("UPDATE minion_runs SET report_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? RETURNING id").bind(JSON.stringify({ state: 'running', message }), id).first();
        }
      });
    } catch { report = { state: 'human_required', message: 'Przerwano wykonanie agenta. Wymagana ręczna kontrola.' }; }
    await DB.prepare("UPDATE minion_runs SET state = ?, report_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? RETURNING id").bind(report.state, JSON.stringify(report), id).first();
    await DB.prepare("UPDATE tasks SET status = ? WHERE number = ? AND status = 'in_progress' RETURNING number").bind(report.state === 'succeeded' ? 'code_review' : 'open', row.task_number).first();
  }
  return {
    config,
    async fetch(request) {
      if (request.method === 'GET') return Response.json({ ready: await (checkReady || readiness)() });
      const { id } = await request.json();
      if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/.test(id)) return Response.json({ error: 'Niepoprawny run.' }, { status: 400 });
      if (!scheduled.has(id)) {
        scheduled.add(id);
        queue = queue.then(() => execute(id)).catch(() => {}).finally(() => scheduled.delete(id));
      }
      return Response.json({ accepted: true }, { status: 202 });
    },
    idle: () => queue
  };
}
