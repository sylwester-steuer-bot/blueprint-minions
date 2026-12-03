CREATE TABLE demo_backups (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  tasks_json TEXT NOT NULL,
  runs_json TEXT NOT NULL,
  sequence_json TEXT,
  label_override TEXT,
  previous_reset_id TEXT,
  applied INTEGER NOT NULL DEFAULT 0 CHECK (applied IN (0, 1))
);
CREATE INDEX demo_backups_created ON demo_backups(created_at DESC);
CREATE TABLE demo_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  label_override TEXT,
  last_reset_id TEXT REFERENCES demo_backups(id)
);
INSERT INTO demo_state(id) VALUES (1);
