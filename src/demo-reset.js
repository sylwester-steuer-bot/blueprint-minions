import { initialDemoTask } from './demo-data.js';

export const validResetId = value => typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const guard = "EXISTS (SELECT 1 FROM demo_backups WHERE id = ? AND applied = 0)";

export async function demoSummary(db) {
  return db.prepare("SELECT (SELECT count(*) FROM tasks) AS tasks, (SELECT count(*) FROM minion_runs) AS runs, (SELECT count(*) FROM minion_runs WHERE state IN ('queued','running')) AS active").first();
}

export async function resetSharedDemo(db, { origin, requestId }) {
  if (!validResetId(requestId)) throw new Error('Niepoprawny identyfikator resetu.');
  const task = initialDemoTask(origin);
  const snapshot = `INSERT INTO demo_backups(id,tasks_json,runs_json,sequence_json,label_override,previous_reset_id)
    SELECT ?,
      (SELECT json_group_array(json_object('number',number,'title',title,'story',story,'acceptance',acceptance,'service',service,'priority',priority,'status',status,'created_at',created_at,'pull_request_url',pull_request_url)) FROM tasks),
      (SELECT json_group_array(json_object('id',id,'task_number',task_number,'state',state,'input_json',input_json,'report_json',report_json,'created_at',created_at,'updated_at',updated_at)) FROM minion_runs),
      (SELECT json_object('name',name,'seq',seq) FROM sqlite_sequence WHERE name='tasks'),
      (SELECT label_override FROM demo_state WHERE id=1),
      (SELECT last_reset_id FROM demo_state WHERE id=1)
    WHERE NOT EXISTS (SELECT 1 FROM minion_runs WHERE state IN ('queued','running'))
      AND NOT EXISTS (SELECT 1 FROM demo_backups WHERE id=?) RETURNING id`;
  const results = await db.batch([
    db.prepare(snapshot).bind(requestId,requestId),
    db.prepare(`DELETE FROM minion_runs WHERE ${guard}`).bind(requestId),
    db.prepare(`DELETE FROM tasks WHERE ${guard}`).bind(requestId),
    db.prepare(`DELETE FROM sqlite_sequence WHERE name='tasks' AND ${guard}`).bind(requestId),
    db.prepare(`INSERT INTO tasks(number,title,story,acceptance,service,priority,status,pull_request_url) SELECT 1,?,?,?,?,?,'open','' WHERE ${guard}`)
      .bind(task.title,task.story,task.acceptance,task.service,task.priority,requestId),
    db.prepare(`UPDATE demo_state SET label_override=?,last_reset_id=? WHERE id=1 AND ${guard}`).bind('Zgłoś szkodęę',requestId,requestId),
    db.prepare('UPDATE demo_backups SET applied=1 WHERE id=? AND applied=0 RETURNING id').bind(requestId)
  ]);
  if (results[0].results.length) return { id: requestId, repeated: false };
  const previous = await db.prepare('SELECT id FROM demo_backups WHERE id=? AND applied=1').bind(requestId).first();
  return previous ? { id:requestId, repeated:true } : { blocked:true };
}

export async function demoBackup(db, id) {
  if (!validResetId(id)) return null;
  const row = await db.prepare('SELECT * FROM demo_backups WHERE id=? AND applied=1').bind(id).first();
  if (!row) return null;
  return { version:1, id:row.id, createdAt:row.created_at, tasks:JSON.parse(row.tasks_json), runs:JSON.parse(row.runs_json), sequence:JSON.parse(row.sequence_json || 'null'), presentation:{submitLabelOverride:row.label_override,previousResetId:row.previous_reset_id} };
}
