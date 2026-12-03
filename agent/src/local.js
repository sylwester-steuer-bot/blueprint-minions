import { queries } from './queries.js';
import { checkLocalReadiness } from './readiness.js';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { command, minimalEnv } from './process.js';
import { DockerWorkspace } from './sandbox.js';
import { createLLMPlanner } from './llm.js';
import { githubPublisher } from './github.js';
import { runMinion } from './runner.js';

export async function createLocalMinion(DB, { env = process.env, checkReady, executeRepair = runMinion } = {}) {
  const config = JSON.parse(await readFile(new URL('../config.json', import.meta.url), 'utf8'));
  if (!/^[\w.-]+\/[\w.-]+$/.test(config.repository) || !/^[\w./-]+$/.test(config.baseBranch) || config.baseBranch.startsWith('-')) throw new Error('Niepoprawna konfiguracja repozytorium.');
  // Nie wznawiamy automatycznie przerwanych runów — mogły już utworzyć gałąź lub PR.
  const interrupted = await DB.prepare(queries.interrupted).all();
  for (const row of interrupted.results) {
    await DB.prepare(queries.reopenInterrupted).bind(row.task_number).first();
  }
  await DB.prepare(queries.markInterrupted)
    .bind(JSON.stringify({ state: 'human_required', message: 'Proces lokalny został przerwany. Sprawdź gałąź i GitHub przed ponownym uruchomieniem.' })).all();
  let queue = Promise.resolve();
  const scheduled = new Set();
  let lastHealth;
  let healthTime = 0;
  async function readiness() {
    if (!lastHealth || Date.now() - healthTime > 15000) {
      lastHealth = await checkLocalReadiness(env, { config });
      healthTime = Date.now();
    }
    return lastHealth;
  }
  async function execute(id) {
    const row = await DB.prepare(queries.claimRun).bind(id).first();
    if (!row) return;
    const workspace = new DockerWorkspace({ root: fileURLToPath(new URL('../.local/workspaces/', import.meta.url)), repository: config.repository, baseBranch: config.baseBranch, token: env.GITHUB_TOKEN, image: env.MINION_SANDBOX_IMAGE || 'blueprint-minion:visual', runId: id });
    let report;
    try {
      const llm = createLLMPlanner(env);
      report = await executeRepair(JSON.parse(row.input_json), {
        config, workspace, publishEnabled: env.MINION_PUBLISH_PR === 'true',
        planner: llm.planner,
        publish: githubPublisher({ token: env.GITHUB_TOKEN, repository: config.repository, baseBranch: config.baseBranch }),
        onProgress: async message => {
          await DB.prepare(queries.progress).bind(JSON.stringify({ state: 'running', message, llm: { provider: llm.provider, model: llm.model } }), id).first();
        }
      });
      report.llm = { provider: llm.provider, model: llm.model };
    } catch { report = { state: 'human_required', message: 'Przerwano wykonanie agenta. Wymagana ręczna kontrola.' }; }
    await DB.prepare(queries.completeRun).bind(report.state, JSON.stringify(report), id).first();
    await DB.prepare(queries.completeTask).bind(report.state === 'succeeded' ? 'code_review' : 'open', report.state, report.pullRequestUrl || '', row.task_number).first();
  }
  return {
    config,
    async fetch(request) {
      if (request.method === 'GET') {
        const health = await (checkReady || readiness)();
        return Response.json(typeof health === 'boolean' ? { ready: health } : health);
      }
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
