import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';

// Adapter lokalny/testowy; produkcyjny Worker używa rzeczywistego bindingu D1.
export function openDB(filename = ':memory:') {
  const sqlite = new DatabaseSync(filename);
  sqlite.exec('PRAGMA journal_mode = WAL');
  sqlite.exec('CREATE TABLE IF NOT EXISTS local_migrations (name TEXT PRIMARY KEY)');
  const applied = sqlite.prepare('SELECT name FROM local_migrations WHERE name = ?').get('0001_tasks.sql');
  if (!applied) {
    sqlite.exec('BEGIN IMMEDIATE');
    try {
      sqlite.exec(readFileSync(new URL('../migrations/0001_tasks.sql', import.meta.url), 'utf8'));
      sqlite.prepare('INSERT INTO local_migrations (name) VALUES (?)').run('0001_tasks.sql');
      sqlite.exec('COMMIT');
    } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
  }
  return {
    close() { sqlite.close(); },
    prepare(sql) {
      const statement = sqlite.prepare(sql);
      let params = [];
      return {
        bind(...args) { params = args; return this; },
        async first() { return statement.get(...params) || null; },
        async all() { return { results: statement.all(...params), success: true }; }
      };
    }
  };
}
