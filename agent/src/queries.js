// Closed set of database operations used by the local dispatcher.
export const queries = Object.freeze({
  "interrupted": "SELECT task_number FROM minion_runs WHERE state IN ('queued', 'running')",
  "reopenInterrupted": "UPDATE tasks SET status = 'open' WHERE number = ? AND status = 'in_progress' RETURNING number",
  "markInterrupted": "UPDATE minion_runs SET state = 'human_required', report_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE state IN ('queued', 'running') RETURNING id",
  "claimRun": "UPDATE minion_runs SET state = 'running' WHERE id = ? AND state = 'queued' RETURNING *",
  "progress": "UPDATE minion_runs SET report_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? RETURNING id",
  "completeRun": "UPDATE minion_runs SET state = ?, report_json = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ? RETURNING id",
  "completeTask": "UPDATE tasks SET status = ?, pull_request_url = CASE WHEN ? = 'succeeded' THEN ? ELSE pull_request_url END WHERE number = ? AND status = 'in_progress' RETURNING number"
});
