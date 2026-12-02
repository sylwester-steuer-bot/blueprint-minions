import { spawn } from 'node:child_process';

export function command(binary, args, { cwd, env = process.env, timeout = 120000 } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(binary, args, { cwd, env, shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const output = [];
    let size = 0;
    const collect = chunk => {
      size += chunk.length;
      if (size <= 1000000) output.push(chunk);
      else child.kill();
    };
    child.stdout.on('data', collect); child.stderr.on('data', collect);
    const timer = setTimeout(() => child.kill(), timeout);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', (code, signal) => {
      clearTimeout(timer);
      const text = Buffer.concat(output).toString('utf8');
      if (code !== 0 || signal) reject(new Error(`${binary}: ${signal || code}\n${text.slice(-6000)}`));
      else resolve(text);
    });
  });
}

// Testy projektu nie otrzymują sekretów ani pełnego środowiska procesu agenta.
export function minimalEnv() {
  return Object.fromEntries(['PATH', 'Path', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'HOME', 'USERPROFILE', 'DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_CONFIG', 'COMSPEC', 'PATHEXT'].filter(key => process.env[key]).map(key => [key, process.env[key]]));
}
