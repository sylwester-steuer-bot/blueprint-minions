CREATE TABLE minion_runs (
  id TEXT PRIMARY KEY,
  task_number INTEGER NOT NULL REFERENCES tasks(number),
  state TEXT NOT NULL CHECK (state IN ('queued', 'running', 'succeeded', 'verified', 'human_required', 'rejected')),
  input_json TEXT NOT NULL,
  report_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE UNIQUE INDEX minion_one_active_run ON minion_runs(task_number) WHERE state IN ('queued', 'running');
CREATE INDEX minion_task_history ON minion_runs(task_number, created_at DESC);
