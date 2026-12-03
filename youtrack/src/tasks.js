export const priorities = { low: 'Niski', normal: 'Normalny', high: 'Wysoki' };
export const statuses = { open: 'Otwarte', in_progress: 'W realizacji', code_review: 'Code Review', testing: 'Testy', done: 'Zamknięte', rejected: 'Odrzucone' };

export const isPullRequestUrl = value => typeof value === 'string' && value.length <= 500 && /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/[1-9]\d*$/.test(value);

export function taskDTO(row) {
  return { id: `agent${row.number}`, number: row.number, title: row.title, story: row.story,
    acceptance: row.acceptance, service: row.service, priority: row.priority,
    status: row.status, pullRequestUrl: row.pull_request_url || '', createdAt: row.created_at, path: `/tasks/agent${row.number}` };
}

export function validateTask(input, currentStatus, currentPR = '') {
  const errors = {};
  const values = {};
  for (const [key, label, min, max] of [
    ['title', 'Tytuł', 5, 180], ['story', 'User story', 20, 10000],
    ['acceptance', 'Kryteria akceptacji', 10, 10000], ['service', 'Serwis', 1, 80]
  ]) {
    values[key] = typeof input?.[key] === 'string' ? input[key].trim() : '';
    if (values[key].length < min || values[key].length > max) errors[key] = `${label}: wymagane od ${min} do ${max} znaków.`;
  }
  values.priority = typeof input?.priority === 'string' ? input.priority : 'normal';
  if (!Object.hasOwn(priorities, values.priority)) errors.priority = 'Wybierz poprawny priorytet.';
  if (currentStatus !== undefined) {
    values.status = input?.status === undefined ? currentStatus : input.status;
    if (typeof values.status !== 'string' || !Object.hasOwn(statuses, values.status)) errors.status = 'Wybierz poprawny status.';
  }
  values.pullRequestUrl = input?.pullRequestUrl === undefined ? currentPR : typeof input.pullRequestUrl === 'string' ? input.pullRequestUrl.trim() : null;
  if (values.pullRequestUrl !== '' && !isPullRequestUrl(values.pullRequestUrl)) errors.pullRequestUrl = 'Podaj adres GitHub Pull Request, np. https://github.com/wlasciciel/repo/pull/42.';
  return { values, errors };
}

export async function insertTask(db, values) {
  // Numer jest nadawany atomowo przez bazę. Klient nie wybiera identyfikatora.
  const row = await db.prepare('INSERT INTO tasks (title, story, acceptance, service, priority, pull_request_url) VALUES (?, ?, ?, ?, ?, ?) RETURNING *')
    .bind(values.title, values.story, values.acceptance, values.service, values.priority, values.pullRequestUrl || '').first();
  return taskDTO(row);
}

export async function findTask(db, id) {
  if (!/^agent[1-9]\d{0,14}$/.test(id)) return null;
  const row = await db.prepare('SELECT * FROM tasks WHERE number = ?').bind(Number(id.slice(5))).first();
  return row ? taskDTO(row) : null;
}

export async function updateTask(db, task, values) {
  const row = await db.prepare('UPDATE tasks SET title = ?, story = ?, acceptance = ?, service = ?, priority = ?, status = ?, pull_request_url = ? WHERE number = ? RETURNING *')
    .bind(values.title, values.story, values.acceptance, values.service, values.priority, values.status, values.pullRequestUrl ?? task.pullRequestUrl ?? '', task.number).first();
  return row ? taskDTO(row) : null;
}

export async function listTasks(db, { status = '', q = '', limit = 50, offset = 0 } = {}) {
  const where = [];
  const args = [];
  if (status) { where.push('status = ?'); args.push(status); }
  if (q) {
    where.push("(instr(lower(title), lower(?)) > 0 OR instr(lower(service), lower(?)) > 0 OR ('agent' || number) = ?)");
    args.push(q, q, q.toLowerCase());
  }
  const clause = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const result = await db.prepare(`SELECT * FROM tasks ${clause} ORDER BY number DESC LIMIT ? OFFSET ?`).bind(...args, limit, offset).all();
  const count = await db.prepare(`SELECT count(*) AS total FROM tasks ${clause}`).bind(...args).first();
  return { tasks: result.results.map(taskDTO), total: count.total, limit, offset };
}

export function markdown(task) {
  return `# ${task.id}: ${task.title}\n\nSerwis: ${task.service}\nStatus: ${task.status}\nPriorytet: ${task.priority}\nPull Request: ${task.pullRequestUrl || 'Jeszcze nie wystawiono'}\n\n## User story\n\n${task.story}\n\n## Kryteria akceptacji\n\n${task.acceptance}\n`;
}
