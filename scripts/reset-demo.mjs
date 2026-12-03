import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { connect } from 'node:net';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';

const projectRoot = fileURLToPath(new URL('../', import.meta.url));

export function resetSQL(migration) {
  const start = migration.indexOf('INSERT INTO tasks (');
  if (start < 0) throw new Error('Nie znaleziono początkowego zgłoszenia US-01.');
  return "UPDATE demo_state SET label_override=NULL,last_reset_id=NULL WHERE id=1;\nDELETE FROM minion_runs;\nDELETE FROM tasks;\nDELETE FROM sqlite_sequence WHERE name = 'tasks';\n" + migration.slice(start).replace('Docelowa aplikacja: https://minion.e-steuer.cloud.', 'Docelowa aplikacja: http://127.0.0.1:3000/formularz/.').trim() + '\n';
}

export function resetLabel(source) {
  const messages = JSON.parse(source);
  if (typeof messages['claim.submit'] !== 'string') throw new Error('Brak etykiety claim.submit.');
  return source.replace(/("claim\.submit"\s*:\s*)"(?:[^"\\]|\\.)*"/, (_, prefix) => prefix + JSON.stringify('Zgłoś szkodęę'));
}

export async function assertServerStopped(root, port = 3000) {
  try {
    const pid = Number((await readFile(join(root, '.local/server.pid'), 'utf8')).trim());
    if (Number.isSafeInteger(pid) && pid > 0) {
      let running = false;
      try { process.kill(pid, 0); running = true; } catch (error) { if (error.code !== 'ESRCH') throw error; }
      if (running) throw new Error('Najpierw zatrzymaj lokalny serwer (Ctrl+C w jego terminalu).');
    }
  } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const listening = await new Promise(resolve => {
    const socket = connect({ host: '127.0.0.1', port });
    socket.setTimeout(1000);
    socket.once('connect', () => { socket.destroy(); resolve(true); });
    socket.once('error', () => resolve(false));
    socket.once('timeout', () => { socket.destroy(); resolve(false); });
  });
  if (listening) throw new Error(`Najpierw zatrzymaj serwer na porcie ${port}.`);
}

function runNode(root, args) {
  const result = spawnSync(process.execPath, args, {
    cwd: root, encoding: 'utf8', env: { ...process.env, CI: 'true' }, maxBuffer: 20 * 1024 * 1024
  });
  if (result.error || result.status !== 0) throw new Error(result.error?.message || result.stderr || result.stdout || 'Polecenie nie powiodło się.');
  return result.stdout;
}

export async function resetDemo({ root = projectRoot, confirm = async () => false,
  checkStopped = assertServerStopped, invoke, build, port = 3000 } = {}) {
  await checkStopped(root, port);
  if (!await confirm()) return { cancelled: true };
  const wrangler = invoke || (args => runNode(root, [join(root, 'node_modules/wrangler/bin/wrangler.js'), ...args]));
  await wrangler(['d1', 'migrations', 'apply', 'minion-tasks', '--local']);
  const count = JSON.parse(await wrangler(['d1', 'execute', 'minion-tasks', '--local', '--json', '--command',
    "SELECT count(*) AS active FROM minion_runs WHERE state IN ('queued', 'running')"]));
  if (count[0]?.results?.[0]?.active !== 0) throw new Error('Istnieje aktywny lub przerwany przebieg agenta. Zakończ go i sprawdź raport przed resetem.');
  const dictionary = join(root, 'formularz/public/locales/pl.json');
  const original = await readFile(dictionary, 'utf8');
  const restored = resetLabel(original);
  const sql = resetSQL(await readFile(join(root, 'youtrack/migrations/0001_tasks.sql'), 'utf8'));
  const backup = join(root, '.local/demo-backups', new Date().toISOString().replace(/[:.]/g, '-') + '-' + randomUUID());
  await mkdir(backup, { recursive: true });
  // Export must succeed before any demo data or source text is replaced.
  await wrangler(['d1', 'export', 'minion-tasks', '--local', '--output', join(backup, 'database.sql')]);
  await writeFile(join(backup, 'pl.json'), original);
  await writeFile(join(backup, 'reset.sql'), sql);
  await writeFile(join(backup, 'README.txt'), 'Kopia sprzed resetu demonstracji. database.sql: eksport lokalnego D1; pl.json: poprzedni słownik. Reset nie zmienia Git ani GitHub.\n');
  try {
    await wrangler(['d1', 'execute', 'minion-tasks', '--local', '--file', join(backup, 'reset.sql')]);
    await writeFile(dictionary, restored);
    await (build || (() => runNode(root, [join(root, 'scripts/build.mjs')])))();
  } catch (error) {
    throw new Error(`Reset nie został ukończony. Kopia danych: ${backup}. ${error.message}`);
  }
  return { backup, cancelled: false };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => arg !== '--yes')) throw new Error('Obsługiwany argument: --yes (pomija potwierdzenie).');
    console.log('Reset przywróci tylko US-01 ze statusem Otwarte, usunie lokalne zgłoszenia, raporty i adresy PR oraz przywróci etykietę „Zgłoś szkodęę”.');
    console.log('Przed zmianami powstanie kopia w .local/demo-backups/. Gałęzie, PR-y na GitHub i pozostałe pliki kodu pozostaną zachowane.');
    const result = await resetDemo({ confirm: async () => {
      if (args.includes('--yes')) return true;
      if (!process.stdin.isTTY) throw new Error('Uruchom w terminalu i potwierdź RESET; w automatyzacji użyj --yes.');
      const rl = createInterface({ input: process.stdin, output: process.stdout });
      try { return (await rl.question('Aby przywrócić demonstrację, wpisz RESET: ')).trim() === 'RESET'; }
      finally { rl.close(); }
    } });
    console.log(result.cancelled ? 'Anulowano. Dane pozostają bez zmian.' : `Demonstracja przywrócona. Kopia: ${result.backup}\nUruchom npm start.`);
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
