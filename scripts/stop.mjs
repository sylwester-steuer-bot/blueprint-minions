import { readFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('../', import.meta.url));
try {
  const info = JSON.parse(await readFile(join(root, '.local/server.json'), 'utf8'));
  if (!Number.isSafeInteger(info.pid) || info.pid <= 0 || info.root !== root || !Number.isFinite(info.startedAt)) throw new Error('Niepoprawny zapis procesu serwera.');
  if (process.platform === 'win32') {
    const query = `$p=Get-CimInstance Win32_Process -Filter 'ProcessId=${info.pid}'; if($p){ [pscustomobject]@{command=$p.CommandLine;created=$p.CreationDate.ToUniversalTime().ToString('o')} | ConvertTo-Json -Compress }`;
    const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', query], { encoding: 'utf8' });
    if (result.status !== 0) throw new Error('Nie można potwierdzić procesu serwera.');
    if (result.stdout.trim()) {
      const processInfo = JSON.parse(result.stdout.replace(/^\uFEFF/, ''));
      if (!Number.isFinite(Date.parse(processInfo.created)) || !processInfo.command.replaceAll('\\', '/').includes('scripts/start.mjs') || Math.abs(Date.parse(processInfo.created) - info.startedAt) > 5000) throw new Error('Zapisany PID należy do innego procesu. Zatrzymanie anulowane.');
      const stopped = spawnSync('taskkill.exe', ['/PID', String(info.pid), '/T', '/F'], { encoding: 'utf8' });
      if (stopped.status !== 0) throw new Error('Nie udało się zatrzymać serwera.');
    }
  } else {
    const command = spawnSync('ps', ['-p', String(info.pid), '-o', 'command='], { encoding: 'utf8' });
    const started = spawnSync('ps', ['-p', String(info.pid), '-o', 'lstart='], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
    if (command.status === 0 && command.stdout.trim()) {
      const created = Date.parse(started.stdout.trim());
      if (!command.stdout.includes('scripts/start.mjs') || !Number.isFinite(created) || Math.abs(created - info.startedAt) > 5000) throw new Error('Zapisany PID należy do innego procesu. Zatrzymanie anulowane.');
    } else {
      try { process.kill(info.pid, 0); throw new Error('Nie można potwierdzić procesu serwera.'); }
      catch (error) { if (error.code !== 'ESRCH') throw error; }
    }
    // The start script handles SIGTERM and forwards it to Wrangler.
    try { process.kill(info.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; }
    for (let attempt = 0; attempt < 50; attempt++) {
      let running = true;
      try { process.kill(info.pid, 0); } catch { running = false; }
      if (!running) break;
      if (attempt === 49) throw new Error('Serwer nie zakończył pracy. Sprawdź jego terminal.');
      await new Promise(resolve => setTimeout(resolve, 100));
    }
  }
  await rm(join(root, '.local/server.pid'), { force: true });
  await rm(join(root, '.local/server.json'), { force: true });
  console.log('Lokalny serwer zatrzymany.');
} catch (error) {
  if (error.code === 'ENOENT') console.log('Brak zapisanego serwera. Jeśli działa w innym terminalu, zatrzymaj go przez Ctrl+C.');
  else { console.error(error.message); process.exitCode = 1; }
}
