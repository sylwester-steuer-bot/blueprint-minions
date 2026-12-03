import {readFile,writeFile,mkdir,lstat} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {resolve,dirname,join} from 'node:path';
const root='/tmp/minion-work';
const input=JSON.parse(await new Response(process.stdin).text());
const {action,payload:p={}}=input;
const cleanEnv={PATH:process.env.PATH,HOME:'/tmp',PLAYWRIGHT_BROWSERS_PATH:'/ms-playwright',CI:'true',GIT_TERMINAL_PROMPT:'0'};
function command(bin,args,{cwd=root,token}={}){
 const env={...cleanEnv};if(token)Object.assign(env,{GIT_CONFIG_COUNT:'2',GIT_CONFIG_KEY_0:'credential.helper',GIT_CONFIG_VALUE_0:'',GIT_CONFIG_KEY_1:'http.https://github.com/.extraheader',GIT_CONFIG_VALUE_1:'Authorization: Basic '+Buffer.from('x-access-token:'+token).toString('base64')});
 const result=spawnSync(bin,args,{cwd,env,encoding:'utf8',timeout:120000,maxBuffer:16000000,shell:false});
 if(result.status!==0)throw Error('Polecenie nie powiodło się.');return result.stdout;
}
const git=(args,options={})=>command('git',['-c','core.hooksPath=/dev/null','-c','core.autocrlf=false',...args],options);
async function safe(name,base=root,existing=true){
 if(typeof name!=='string'||name.includes('\\')||name.startsWith('/')||name.split('/').some(s=>!s||s==='.'||s==='..'||s.startsWith('.'))||/[\0\r\n]/.test(name))throw Error('Niedozwolona ścieżka.');
 const path=resolve(base,name);if(!path.startsWith(base+'/'))throw Error('Niedozwolona ścieżka.');let current=base;
 for(const part of name.split('/')){current=join(current,part);try{if((await lstat(current)).isSymbolicLink())throw Error('Dowiązanie symboliczne.');}catch(error){if(error.code!=='ENOENT'||existing)throw error;}}
 return path;
}
async function files(){const result=[];let total=0;for(const name of git(['ls-files','-z']).split('\0').filter(Boolean)){
 if(name.split('/').some(s=>s.startsWith('.')))continue;
 let path;try{path=await safe(name);}catch{continue;}const info=await lstat(path);if(!info.isFile()||info.size>200000)continue;const content=await readFile(path,'utf8');if(content.includes('\0'))continue;total+=Buffer.byteLength(content);if(total>12000000)throw Error('Repozytorium przekracza limit.');result.push([name,content]);}return result;}
let result;
try{
 if(action==='prepare'){
  if(!/^[\w.-]+\/[\w.-]+$/.test(p.repository)||!/^minion\/agent[1-9]\d{0,14}-[a-f0-9-]{36}$/.test(p.branch)||!/^[\w./-]+$/.test(p.baseBranch)||p.baseBranch.startsWith('-'))throw Error('Niepoprawny profil.');
  command('git',['-c','core.hooksPath=/dev/null','-c','core.autocrlf=false','clone','--no-hardlinks','--single-branch','--branch',p.baseBranch,'https://github.com/'+p.repository+'.git',root],{cwd:'/tmp',token:p.token});git(['checkout','-b',p.branch]);result={branch:p.branch};
 }else if(action==='files'){result=await files();}
 else if(action==='write'){
  for(const [name,text] of p.edits){if(typeof text!=='string'||text.length>200000)throw Error('Za duży plik.');await writeFile(await safe(name),text);}result={ok:true};
 }else if(action==='diff'){
  const changed=git(['diff','--name-only','-z']).split('\0').filter(Boolean).sort();if(JSON.stringify(changed)!==JSON.stringify(p.edits.map(([name])=>name).sort()))throw Error('Nieprawidłowy diff.');git(['diff','--check']);for(const [name,text]of p.edits)if(await readFile(await safe(name),'utf8')!==text)throw Error('Nieprawidłowa zmiana.');result={ok:true};
 }else if(action==='publish'){
  const branch=git(['branch','--show-current']).trim();if(branch!==p.branch||!branch.startsWith('minion/'+p.taskId+'-'))throw Error('Niedozwolona gałąź.');
  git(['add','--',...p.paths]);git(['-c','user.name=Typo Minion','-c','user.email=minion@users.noreply.github.com','commit','-m',p.taskId+': poprawa literówki']);git(['push','origin','HEAD:refs/heads/'+branch],{token:p.token});result={ok:true};
 }else if(action==='check'){
  const directory='/tmp/check-'+crypto.randomUUID();await mkdir(directory);for(const [name,text]of p.files){const path=await safe(name,directory,false);await mkdir(dirname(path),{recursive:true});await writeFile(path,text);}
  result=[];for(const check of p.checks){let ok=true;try{command(check.command[0],check.command.slice(1),{cwd:directory});}catch{ok=false;}result.push({name:check.name,ok});}
 }else if(action==='probe'){
  let internet=false;try{await fetch('https://example.com',{signal:AbortSignal.timeout(3000)});internet=true;}catch{}
  const capabilities=(await readFile('/proc/self/status','utf8')).match(/^CapEff:\s*(\S+)/m)?.[1];
  result={node:process.version,git:command('git',['--version'],{cwd:'/tmp'}).trim(),internet,isolatedUser:process.getuid()===1000&&/^0+$/.test(capabilities||''),secretsPresent:['GITHUB_TOKEN','OPENAI_API_KEY','GEMINI_API_KEY','MINION_OPERATOR_TOKEN'].some(name=>Boolean(process.env[name]))};
 }else throw Error('Niedozwolona operacja.');
 process.stdout.write(JSON.stringify({result}));
}catch{process.stdout.write(JSON.stringify({error:'Operacja środowiska wykonawczego nie powiodła się.'}));process.exitCode=1;}
