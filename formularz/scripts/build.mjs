import { cp, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const messages = JSON.parse(await readFile(new URL('public/locales/pl.json', root), 'utf8'));
const html = await readFile(new URL('public/index.html', root), 'utf8');
const keys = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((match) => match[1]);
for (const key of [...keys, 'claim.success']) {
  if (typeof messages[key] !== 'string' || !messages[key].trim()) {
    throw new Error(`Brak tłumaczenia: ${key}`);
  }
}
await mkdir(new URL('dist/', root), { recursive: true });
await cp(new URL('public/', root), new URL('dist/', root), { recursive: true });
console.log(`Gotowe: ${fileURLToPath(new URL('dist/', root))}`);
