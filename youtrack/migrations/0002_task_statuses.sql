-- Rozszerzenie CHECK wymaga odtworzenia tabeli. Zachowujemy wszystkie dane
-- oraz najwyższy kiedykolwiek przydzielony numer, także po usunięciu rekordów.
CREATE TABLE tasks_status_sequence_backup (seq INTEGER NOT NULL);
INSERT INTO tasks_status_sequence_backup SELECT seq FROM sqlite_sequence WHERE name = 'tasks';

CREATE TABLE tasks_new (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  story TEXT NOT NULL,
  acceptance TEXT NOT NULL,
  service TEXT NOT NULL,
  priority TEXT NOT NULL CHECK (priority IN ('low', 'normal', 'high')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_progress', 'code_review', 'testing', 'done', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO tasks_new (number, title, story, acceptance, service, priority, status, created_at)
SELECT number, title, story, acceptance, service, priority, status, created_at FROM tasks;

DROP TABLE tasks;
ALTER TABLE tasks_new RENAME TO tasks;
UPDATE sqlite_sequence SET seq = max(seq, coalesce((SELECT seq FROM tasks_status_sequence_backup), 0)) WHERE name = 'tasks';
DROP TABLE tasks_status_sequence_backup;
