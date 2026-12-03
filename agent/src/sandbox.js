import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, lstat, writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { command, minimalEnv } from './process.js';

export function createBranchName(taskId) {
  if (!/^agent[1-9]\d{0,14}$/.test(taskId)) throw new Error('Niepoprawny identyfikator zgłoszenia.');
  return `minion/${taskId}-${randomUUID()}`;
}

export class DockerWorkspace {
  constructor({ root, repository, baseBranch, image, token, runId }) { Object.assign(this, { root, repository, baseBranch, image, token, runId }); }
  async prepare(taskId) {
    await mkdir(this.root, { recursive: true });
    this.directory = await mkdtemp(join(this.root, `${taskId}-`));
    this.branch = createBranchName(taskId);
    this.gitEnv = { ...minimalEnv(), GIT_TERMINAL_PROMPT: '0', GIT_CONFIG_COUNT: '2', GIT_CONFIG_KEY_0: 'credential.helper', GIT_CONFIG_VALUE_0: '', GIT_CONFIG_KEY_1: 'http.https://github.com/.extraheader', GIT_CONFIG_VALUE_1: `Authorization: Basic ${Buffer.from(`x-access-token:${this.token}`).toString('base64')}` };
    await command('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.autocrlf=false', 'clone', '--no-hardlinks', '--single-branch', '--branch', this.baseBranch, `https://github.com/${this.repository}.git`, this.directory], { env: this.gitEnv });
    await this.git(['checkout', '-b', this.branch]);
    return { branch: this.branch };
  }
  git(args) { return command('git', ['-c', 'core.hooksPath=/dev/null', '-c', 'core.autocrlf=false', ...args], { cwd: this.directory, env: this.gitEnv }); }
  async files() {
    const names = (await this.git(['ls-files', '-z'])).split('\0').filter(Boolean);
    const result = new Map();
    for (const name of names) {
      const file = await this.safePath(name);
      if (!file) continue;
      const stat = await lstat(file);
      if (!stat.isFile() || stat.size > 200000) continue;
      result.set(name, await readFile(file, 'utf8'));
    }
    return result;
  }
  async safePath(name) {
    const file = resolve(this.directory, name);
    if (!file.startsWith(resolve(this.directory) + sep) || name.includes('\\')) throw new Error('Niedozwolona ścieżka.');
    let current = this.directory;
    for (const part of name.split('/')) {
      current = join(current, part);
      if ((await lstat(current)).isSymbolicLink()) return null;
    }
    return file;
  }
  async write(edits) {
    for (const [name, text] of edits) {
      const file = await this.safePath(name);
      if (!file) throw new Error('Dowiązania symboliczne są niedozwolone.');
      await writeFile(file, text);
    }
  }
  async reset(originals) { await this.write(originals); }
  async verify(edits, checks) {
    const results = [];
    try {
      const changed = (await this.git(['diff', '--name-only', '-z'])).split('\0').filter(Boolean).sort();
      if (JSON.stringify(changed) !== JSON.stringify([...edits.keys()].sort())) throw new Error('Diff zawiera niewłaściwy zakres plików.');
      await this.git(['-c', 'core.whitespace=blank-at-eol,blank-at-eof,space-before-tab,cr-at-eol', 'diff', '--check']);
      for (const [path, expected] of edits) if (await readFile(await this.safePath(path), 'utf8') !== expected) throw new Error('Plik różni się od zatwierdzonej zamiany tekstu.');
      results.push({ name: 'Zakres diff i obecność poprawnego tekstu', ok: true });
    } catch { results.push({ name: 'Zakres diff i obecność poprawnego tekstu', ok: false }); }
    for (const check of checks) {
      const container = `minion-${this.runId}-${results.length}`;
      try {
        // Repo jest montowane tylko do odczytu. Build pracuje na kopii w kontenerze.
        const script = 'import{cpSync}from"node:fs";import{spawnSync}from"node:child_process";cpSync("/source","/tmp/project",{recursive:true,filter:p=>!p.includes("/.git")});const [bin,...args]=JSON.parse(process.argv[1]);const r=spawnSync(bin,args,{cwd:"/tmp/project",stdio:"inherit",shell:false});process.exit(r.status??1);';
        await command('docker', ['run', '--rm', '--name', container, '--network=none', '--cap-drop=ALL', '--security-opt=no-new-privileges', '--pids-limit=256', '--memory=1g', '--cpus=1', '--read-only', '--user=1000:1000', '--tmpfs', '/tmp:rw,exec,size=536870912,mode=1777', '--mount', `type=bind,source=${this.directory},target=/source,readonly`, this.image, 'node', '-e', script, JSON.stringify(check.command)], { env: minimalEnv(), timeout: 120000 });
        results.push({ name: check.name, ok: true });
      } catch { results.push({ name: check.name, ok: false }); }
      finally { await command('docker', ['rm', '-f', container], { env: minimalEnv(), timeout: 10000 }).catch(() => {}); }
    }
    return results;
  }
  async commitAndPush(paths, taskId) {
    if (!this.branch?.startsWith(`minion/${taskId}-`) || this.branch === this.baseBranch) throw new Error('Niedozwolona gałąź publikacji.');
    await this.git(['add', '--', ...paths]);
    await this.git(['-c', 'user.name=Typo Minion', '-c', 'user.email=minion@users.noreply.github.com', 'commit', '-m', `${taskId}: poprawa literówki`]);
    await this.git(['push', 'origin', `HEAD:refs/heads/${this.branch}`]);
  }
}
