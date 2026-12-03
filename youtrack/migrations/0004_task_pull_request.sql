ALTER TABLE tasks ADD COLUMN pull_request_url TEXT NOT NULL DEFAULT '';

-- Preserve the PR from the newest successful run when upgrading an existing database.
UPDATE tasks SET pull_request_url = coalesce((
  SELECT json_extract(report_json, '$.pullRequestUrl') FROM minion_runs
  WHERE task_number = tasks.number AND state = 'succeeded' AND json_valid(report_json)
  ORDER BY created_at DESC, rowid DESC LIMIT 1
), '');
