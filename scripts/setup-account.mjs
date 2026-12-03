import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {parseEnv} from 'node:util';
import {hashPassword,accountConfigured} from '../src/shared-account.js';
const file=new URL('../agent/.env',import.meta.url), output=new URL('../.local/shared-account.txt',import.meta.url);
let text;try{text=await readFile(file,'utf8');}catch(error){if(error.code!=='ENOENT')throw error;text=await readFile(new URL('../agent/.env.example',import.meta.url),'utf8');}
const env=parseEnv(text), rotate=process.argv.includes('--rotate');
if(process.argv.slice(2).some(x=>x!=='--rotate'))throw Error('Użyj npm run account:setup lub npm run account:setup -- --rotate.');
if(accountConfigured(env)&&!rotate){console.log('Wspólne konto jest skonfigurowane. Zachowano login, hasło i sesje. Zmiana danych: npm run account:setup -- --rotate.');}
else {
 const password=randomBytes(24).toString('base64url');
 const values={DEMO_LOGIN_USERNAME:env.DEMO_LOGIN_USERNAME||'minion',DEMO_PASSWORD_HASH:await hashPassword(password),DEMO_SESSION_SECRET:randomBytes(32).toString('hex'),MINION_AUTH_MODE:'shared-account'};
 if(!env.MINION_OPERATOR_TOKEN)values.MINION_OPERATOR_TOKEN=randomBytes(32).toString('hex');
 for(const [name,value] of Object.entries(values)){const line=name+'='+JSON.stringify(value);const pattern=new RegExp('^'+name+'=.*$','m');text=pattern.test(text)?text.replace(pattern,()=>line):text+'\n'+line+'\n';}
 await mkdir(new URL('../.local/',import.meta.url),{recursive:true});
 // Keep the new credentials locally for the operator; never print them to logs.
 await writeFile(output,`Wspólne konto Blueprint Minions\n\nLogin: ${values.DEMO_LOGIN_USERNAME}\nHasło: ${password}\n\nDane prywatne. Nie dodawaj tego pliku do Git.\nHasło przekazuj znajomym prywatnie. Sesja trwa 12 godzin.\n`,{mode:0o600});
 await writeFile(file,text,{mode:0o600});
 console.log('Skonfigurowano wspólne konto. Prywatne dane zapisano w .local/shared-account.txt; nie wyświetlono ich w terminalu. Uruchom aplikację ponownie, aby wczytać konfigurację.');
}
