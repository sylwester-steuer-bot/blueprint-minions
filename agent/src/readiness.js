import { llmStatus } from './llm.js';
﻿import { command, minimalEnv } from './process.js';

export async function checkLocalReadiness(env, { config, run = command, fetcher = fetch } = {}) {
  const llm = llmStatus(env);
  const checks = [
    { name: llm.configured ? `Model ${llm.provider === 'gemini' ? 'Gemini' : 'OpenAI'}: ${llm.model}` : llm.error, ok: llm.configured },
    { name: 'Token GitHub', ok: Boolean(env.GITHUB_TOKEN) },
    { name: 'Klucz operatora (minimum 32 znaki)', ok: (env.MINION_OPERATOR_TOKEN || '').length >= 32 }
  ];
  const options = { env: minimalEnv(), timeout: 5000 };
  try { await run('git', ['--version'], options); checks.push({ name: 'Git', ok: true }); }
  catch { checks.push({ name: 'Git', ok: false }); }
  let docker = false;
  try { docker = (await run('docker', ['info', '--format', '{{.OSType}}'], options)).trim() === 'linux'; } catch {}
  checks.push({ name: 'Docker Desktop — silnik kontenerów Linux', ok: docker });
  let image = false;
  if (docker) {
    try { await run('docker', ['image', 'inspect', env.MINION_SANDBOX_IMAGE || 'blueprint-minion:visual'], options); image = true; } catch {}
  }
  checks.push({ name: 'Obraz kontenera do weryfikacji', ok: image });
  if (env.GITHUB_TOKEN && config?.repository) {
    let accessible = false;
    try {
      const response = await fetcher(`https://api.github.com/repos/${config.repository}`, {
        headers: { Authorization: `Bearer ${env.GITHUB_TOKEN}`, Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(8000)
      });
      accessible = response.ok && (env.MINION_PUBLISH_PR !== 'true' || (await response.json()).permissions?.push === true);
    } catch {}
    checks.push({ name: env.MINION_PUBLISH_PR === 'true' ? 'Dostęp do repozytorium i publikacji gałęzi' : 'Dostęp do repozytorium GitHub', ok: accessible });
  }
  return { ready: checks.every(check => check.ok), checks, llm, visualCheckConfigured: Boolean(config?.visualCheck), publishEnabled: env.MINION_PUBLISH_PR === 'true' };
}
