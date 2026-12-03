import { readFile,writeFile,access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
const file = new URL('../agent/.env', import.meta.url);
try { await access(file); console.log('Plik agent/.env już istnieje — zachowano jego zawartość.'); }
catch(error) {
  if(error.code !== 'ENOENT')throw error;
  const sample=await readFile(new URL('../agent/.env.example',import.meta.url),'utf8');
  await writeFile(file,sample.replace(/^MINION_OPERATOR_TOKEN=.*$/m,'MINION_OPERATOR_TOKEN='+randomBytes(32).toString('hex')),{flag:'wx',mode:0o600});
  console.log('Utworzono agent/.env z losowym kluczem operatora. Uzupełnij prywatnie OPENAI_API_KEY lub GEMINI_API_KEY oraz GITHUB_TOKEN.');
}
