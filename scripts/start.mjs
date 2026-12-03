import { mkdirSync, writeFileSync, readFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { randomBytes } from 'node:crypto';
import { startMinionBridge, remoteDB } from '../agent/src/bridge.js';
import { queries } from '../agent/src/queries.js';
import { assertServerStopped } from './reset-demo.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
let port = 3000;
if (args.length) {
  if (args.length !== 2 || args[0] !== '--port' || !/^\d+$/.test(args[1])) throw new Error('Użyj npm start lub npm start -- --port 3001.');
  port = Number(args[1]);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Port musi być w zakresie 1024–65535.');
}
await assertServerStopped(root, port);
mkdirSync(join(root, '.local'), { recursive: true });
const pidFile = join(root, '.local/server.pid');
const metadataFile = join(root, '.local/server.json');
const envFile = join(root, '.local/minion-dev.env');
writeFileSync(pidFile, String(process.pid));
writeFileSync(metadataFile, JSON.stringify({ pid: process.pid, root, port, startedAt: Date.now() - process.uptime() * 1000 }));
process.on('exit', () => {
  try { if (readFileSync(pidFile, 'utf8').trim() === String(process.pid)) { unlinkSync(pidFile); unlinkSync(metadataFile); unlinkSync(envFile); } } catch {}
});
const cli = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const runtimeEnv = { ...process.env, CI: 'true', CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV: 'true' };
for (const name of ['OPENAI_API_KEY', 'GEMINI_API_KEY', 'GITHUB_TOKEN', 'MINION_OPERATOR_TOKEN', 'DEMO_PASSWORD_HASH', 'DEMO_SESSION_SECRET']) delete runtimeEnv[name];
const migrated = spawnSync(process.execPath, [cli, 'd1', 'migrations', 'apply', 'minion-tasks', '--local'], { cwd: root, stdio: 'inherit', env: runtimeEnv });
if (migrated.status !== 0) process.exit(migrated.status || 1);
let fileEnv = {};
try { fileEnv = parseEnv(readFileSync(join(root, 'agent/.env'), 'utf8')); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
const agentEnv = { ...fileEnv, ...process.env };
const config = JSON.parse(readFileSync(join(root, 'agent/config.json'), 'utf8'));
const token = randomBytes(32).toString('hex');
const origin = `http://127.0.0.1:${port}`;
const bridge = await startMinionBridge({ origin, token, env: agentEnv });
const bindings = {
  LOCAL_MINION_ENABLED: 'true', MINION_BRIDGE_URL: bridge.url, MINION_BRIDGE_TOKEN: token,
  MINION_OPERATOR_TOKEN: agentEnv.MINION_OPERATOR_TOKEN || '',
  MINION_AUTH_MODE: agentEnv.MINION_AUTH_MODE || 'public',
  DEMO_LOGIN_USERNAME: agentEnv.DEMO_LOGIN_USERNAME || '', DEMO_PASSWORD_HASH: agentEnv.DEMO_PASSWORD_HASH || '', DEMO_SESSION_SECRET: agentEnv.DEMO_SESSION_SECRET || '',
  CF_ACCESS_TEAM_DOMAIN: agentEnv.CF_ACCESS_TEAM_DOMAIN || '', CF_ACCESS_AUD: agentEnv.CF_ACCESS_AUD || '',
  MINION_CONFIG_JSON: JSON.stringify({ repository: config.repository, sourceRoot: config.sourceRoot })
};
writeFileSync(envFile, Object.entries(bindings).map(([key, value]) => `${key}=${key === 'MINION_CONFIG_JSON' ? value : JSON.stringify(value)}`).join('\n') + '\n', { mode: 0o600 });
const server = spawn(process.execPath, [cli, 'dev', '--local', '--ip', '127.0.0.1', '--port', String(port), '--env-file', envFile], { cwd: root, stdio: 'inherit', env: runtimeEnv });
let closing = false;
async function shutdown(code = 0) {
  if (closing) return;
  closing = true;
  const timeout = setTimeout(() => { server.kill(); process.exit(code); }, 2000);
  timeout.unref();
  await bridge.close().catch(() => {});
  server.kill();
  process.exit(code);
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { void shutdown(); });
server.on('error', () => { console.error('Nie udało się uruchomić serwera aplikacji.'); void shutdown(1); });
server.on('exit', code => { void shutdown(code || 0); });
const DB = remoteDB({ origin, token });
let initialized = false;
for (let attempt = 0; attempt < 120 && !closing; attempt++) {
  try {
    await DB.prepare(queries.interrupted).all();
    await bridge.initialize();
    initialized = true;
    console.log(`Aplikacja: ${origin}/\nStan agenta: ${origin}/agent\nAgent podłączony. Gotowość zależy od konfiguracji i Dockera.`);
    break;
  } catch { await new Promise(resolve => setTimeout(resolve, 500)); }
}
if (!initialized && !closing) { console.error('Nie udało się połączyć agenta z lokalną bazą D1.'); await shutdown(1); }
