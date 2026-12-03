import { spawnSync } from 'node:child_process';
import { accessSync } from 'node:fs';
const update = process.argv.includes('--update-baselines');
if (process.argv.slice(2).some(arg => arg !== '--update-baselines')) throw new Error('Nieobsługiwane argumenty testu wizualnego.');
if (!update) for (const viewport of ['desktop','mobile']) accessSync(`/opt/visual/baselines/${viewport}/form.png`);
const result = spawnSync(process.execPath, ['/opt/visual/node_modules/@playwright/test/cli.js','test','--config','/opt/visual/playwright.config.mjs',`--update-snapshots=${update ? 'all' : 'none'}`], { cwd: process.cwd(), stdio: 'inherit', env: { ...process.env, CI: 'true' } });
process.exit(result.status ?? 1);
