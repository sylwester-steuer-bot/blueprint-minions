export function validateRepair(input, config) {
  if (!input || typeof input !== 'object') throw new Error('Niepoprawne dane naprawy.');
  for (const [key, max] of [['taskId', 30], ['description', 22000], ['incorrectText', 200], ['correctText', 200], ['repository', 160]]) {
    if (typeof input[key] !== 'string' || !input[key].trim() || input[key].length > max) throw new Error(`Niepoprawne pole: ${key}.`);
  }
  if (!/^agent[1-9]\d{0,14}$/.test(input.taskId)) throw new Error('Niepoprawny identyfikator zgłoszenia.');
  if (input.repository !== config.repository) throw new Error('Repozytorium nie jest dozwolone.');
  if (input.location !== undefined && (typeof input.location !== 'string' || input.location.length > 240)) throw new Error('Niepoprawna lokalizacja w kodzie.');
  if (input.pageContext !== undefined && (typeof input.pageContext !== 'string' || input.pageContext.length > 500 || /[\0]/.test(input.pageContext))) throw new Error('Niepoprawny opis miejsca na stronie.');
  const pageContext = input.pageContext?.trim() || input.description.slice(0,500);
  const path = input.location?.trim() || config.sourceRoot;
  if (!path.startsWith(config.sourceRoot) || path.includes('\\') || path.split('/').some(s => s === '..' || s === '.' || s.startsWith('.')) || /[\0\r\n]/.test(path)) throw new Error('Lokalizacja poza dozwolonym kodem aplikacji.');
  if (input.incorrectText === input.correctText || /[\r\n\0]/.test(input.incorrectText + input.correctText)) throw new Error('Naprawa musi dotyczyć pojedynczego tekstu, a nie bloku kodu.');
  // Mała zmiana tekstu, bez dodawania znaczników ani składni wykonywalnej.
  if (/[<>`{};\\]/.test(input.incorrectText + input.correctText)) throw new Error('Tekst zawiera niedozwoloną składnię kodu.');
  const ratio = Math.max(input.incorrectText.length, input.correctText.length);
  if (editDistance(input.incorrectText, input.correctText) > Math.max(3, Math.floor(ratio * 0.25))) throw new Error('Zmiana wykracza poza poprawę literówki.');
  return { ...input, location: path, pageContext };
}

export function editDistance(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

export function findCandidates(files, input, config) {
  const candidates = [];
  for (const [path, content] of files) {
    if (!(path === input.location || path.startsWith(input.location.endsWith('/') ? input.location : input.location + '/'))) continue;
    if (!path.startsWith(config.sourceRoot) || !/\.(json|html|txt)$/.test(path) || /(^|\/)(package|tsconfig|wrangler)[^/]*$/.test(path)) continue;
    if (content.length > 200000 || content.includes('\0')) continue;
    let from = 0;
    let occurrence = 0;
    while (true) {
      const start = content.indexOf(input.incorrectText, from);
      if (start < 0) break;
      const index = occurrence++;
      from = start + input.incorrectText.length;
      if (path.endsWith('.html')) {
        const prefix = content.slice(0, start).toLowerCase();
        if (prefix.lastIndexOf('<') > prefix.lastIndexOf('>') || prefix.lastIndexOf('<!--') > prefix.lastIndexOf('-->') || ['script', 'style'].some(tag => prefix.lastIndexOf(`<${tag}`) > prefix.lastIndexOf(`</${tag}`))) continue;
      }
      candidates.push({ path, occurrence: index, start, context: content.slice(Math.max(0, start - 180), Math.min(content.length, start + input.incorrectText.length + 180)) });
      if (candidates.length > 40) throw Object.assign(new Error('Zbyt wiele wystąpień — zawęź lokalizację.'), {code:'TOO_MANY_CANDIDATES'});
    }
  }
  return candidates;
}

export function planEdits(files, candidates, decision, input) {
  if (decision.action !== 'fix' || !Array.isArray(decision.changes) || !decision.changes.length) throw new Error('Nie można jednoznacznie ustalić poprawki.');
  const chosen = [];
  for (const change of decision.changes) {
    const candidate = candidates.find(c => c.path === change.path && c.occurrence === change.occurrence);
    if (!candidate || chosen.includes(candidate)) throw new Error('Model wskazał niedozwolone lub powtórzone wystąpienie.');
    chosen.push(candidate);
  }
  const edits = new Map();
  for (const path of new Set(chosen.map(c => c.path))) {
    const original = files.get(path);
    let text = original;
    for (const c of chosen.filter(c => c.path === path).sort((a, b) => b.start - a.start)) text = text.slice(0, c.start) + input.correctText + text.slice(c.start + input.incorrectText.length);
    if (path.endsWith('.json')) {
      const before = JSON.parse(original), after = JSON.parse(text);
      function compare(a, b) {
        if (typeof a === 'string') {
          if (a !== b && (typeof b !== 'string' || a.split(input.incorrectText).join(input.correctText) !== b)) throw new Error('Zmiana JSON wykracza poza tekst tłumaczenia.');
        } else if (a && typeof a === 'object') {
          if (!b || typeof b !== 'object' || JSON.stringify(Object.keys(a)) !== JSON.stringify(Object.keys(b))) throw new Error('Zmiana struktury danych jest zabroniona.');
          for (const key of Object.keys(a)) compare(a[key], b[key]);
        } else if (a !== b) throw new Error('Zmiana danych jest zabroniona.');
      }
      compare(before, after);
    }
    edits.set(path, text);
  }
  return edits;
}
