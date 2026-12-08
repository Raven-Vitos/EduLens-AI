import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { seedDemo } from './seed'

export type DB = DatabaseSync

export const SCHEMA = `
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
CREATE TABLE IF NOT EXISTS institutions (id INTEGER PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS classes (id INTEGER PRIMARY KEY, institution_id INTEGER NOT NULL REFERENCES institutions(id), name TEXT NOT NULL, grade INTEGER);
CREATE TABLE IF NOT EXISTS students (id INTEGER PRIMARY KEY, class_id INTEGER NOT NULL REFERENCES classes(id), code TEXT NOT NULL UNIQUE, display_name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','teacher','student','manager')),
  institution_id INTEGER REFERENCES institutions(id), student_id INTEGER REFERENCES students(id)
);
CREATE TABLE IF NOT EXISTS teacher_classes (teacher_id INTEGER NOT NULL REFERENCES users(id), class_id INTEGER NOT NULL REFERENCES classes(id), PRIMARY KEY (teacher_id, class_id));
CREATE TABLE IF NOT EXISTS subjects (id INTEGER PRIMARY KEY, institution_id INTEGER NOT NULL REFERENCES institutions(id), name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS topics (id INTEGER PRIMARY KEY, subject_id INTEGER NOT NULL REFERENCES subjects(id), name TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS results (
  id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id), topic_id INTEGER NOT NULL REFERENCES topics(id),
  date TEXT NOT NULL, score REAL NOT NULL CHECK (score >= 0), max_score REAL NOT NULL CHECK (max_score > 0),
  work_type TEXT NOT NULL, error_category TEXT, attendance TEXT, created_by INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')),
  CHECK (score <= max_score)
);
CREATE INDEX IF NOT EXISTS idx_results_student ON results(student_id);
CREATE INDEX IF NOT EXISTS idx_results_topic ON results(topic_id);
CREATE TABLE IF NOT EXISTS recommendations (
  id INTEGER PRIMARY KEY, student_id INTEGER NOT NULL REFERENCES students(id), subject_id INTEGER NOT NULL REFERENCES subjects(id),
  source TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved')),
  content TEXT NOT NULL, created_by INTEGER, approved_by INTEGER, created_at TEXT NOT NULL DEFAULT (datetime('now')), updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id), expires_at INTEGER NOT NULL);
`

export function openDb(path: string, seed = true): DB {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(SCHEMA)
  tx(db, () => {
    if (!db.prepare("SELECT name FROM pragma_table_info('results') WHERE name = 'work_id'").get()) {
      db.exec('ALTER TABLE results ADD COLUMN work_id TEXT')
    }
    db.exec('CREATE INDEX IF NOT EXISTS idx_results_import ON results(student_id, topic_id, date, work_id)')
  }, true)
  const row = db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number }
  if (seed && row.c === 0) seedDemo(db)
  return db
}

let _db: DB | null = null
export function useDb(): DB {
  if (!_db) _db = openDb(resolve(process.env.DB_PATH || '.data/edulens.sqlite'))
  return _db
}

export function tx<T>(db: DB, fn: () => T, immediate = false): T {
  db.exec(immediate ? 'BEGIN IMMEDIATE' : 'BEGIN')
  try { const r = fn(); db.exec('COMMIT'); return r } catch (e) { db.exec('ROLLBACK'); throw e }
}
