import { cp, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
for (const script of ['youtrack/scripts/build.mjs', 'formularz/scripts/build.mjs']) {
  const result = spawnSync(process.execPath, [fileURLToPath(new URL(script, root))], { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status || 1);
}
const check = spawnSync(process.execPath, ['--check', fileURLToPath(new URL('src/worker.js', root))], { stdio: 'inherit' });
if (check.status !== 0) process.exit(check.status || 1);
await mkdir(new URL('dist/', root), { recursive: true });
await cp(new URL('youtrack/public/assets/', root), new URL('dist/assets/', root), { recursive: true });
await cp(new URL('formularz/public/', root), new URL('dist/formularz/', root), { recursive: true });
console.log('Wspólna aplikacja gotowa: portal /tasks, formularz /formularz/.');
