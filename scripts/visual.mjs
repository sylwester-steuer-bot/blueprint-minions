import { spawnSync } from 'node:child_process';
import { mkdir, chmod, realpath } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const root = fileURLToPath(new URL('../', import.meta.url));
const args = process.argv.slice(2);
let update = false, source = join(root, 'formularz/public');
while(args.length) {
  const arg = args.shift();
  if(arg === '--update-baselines') update = true;
  else if(arg === '--source' && args[0]) source = resolve(args.shift());
  else throw new Error('Użyj --update-baselines albo --source <katalog public>.');
}
source = await realpath(source);
if(source.includes(',')) throw new Error('Ścieżka źródłowa nie może zawierać przecinka.');
const reports = join(root,'.local/visual-reports',new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID());
await mkdir(reports,{recursive:true});
await chmod(reports,0o777).catch(()=>{});
const command = 'import{cpSync,existsSync,mkdirSync}from"node:fs";import{spawnSync}from"node:child_process";mkdirSync("/tmp/project/formularz",{recursive:true});cpSync("/source","/tmp/project/formularz/public",{recursive:true});const r=spawnSync(process.execPath,["/opt/visual/check.mjs",...JSON.parse(process.argv[1])],{cwd:"/tmp/project",stdio:"inherit"});if(existsSync("/tmp/visual-results"))cpSync("/tmp/visual-results","/results",{recursive:true});process.exit(r.status??1);';
const container = 'minion-visual-'+randomUUID();
const dockerArgs = ['run','--rm','--name',container,'--network=none','--cap-drop=ALL','--security-opt=no-new-privileges','--pids-limit=256','--memory=1g','--cpus=1','--read-only','--user=1000:1000','--tmpfs','/tmp:rw,exec,size=536870912,mode=1777','--mount',`type=bind,source=${source},target=/source,readonly`,'--mount',`type=bind,source=${reports},target=/results`];
if(update)dockerArgs.push('--mount',`type=bind,source=${join(root,'agent/visual/baselines')},target=/opt/visual/baselines`);
dockerArgs.push('blueprint-minion:visual','node','-e',command,JSON.stringify(update?['--update-baselines']:[]));
const result = spawnSync('docker',dockerArgs,{cwd:root,stdio:'inherit',windowsHide:true,timeout:120000});
spawnSync('docker',['rm','-f',container],{stdio:'ignore',windowsHide:true});
console.log('Raporty wizualne: '+reports);
if(result.error)console.error(result.error.message);
process.exitCode = result.status ?? 1;
