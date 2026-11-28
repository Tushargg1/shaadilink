import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getConfig } from '../config.js';
import { applySchema } from './schema.js';

let dbInstance: DatabaseSync | null = null;
let currentDbPath: string | null = null;

export function openDatabase(dbPath: string, uploadDir: string): DatabaseSync {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  fs.mkdirSync(uploadDir, { recursive: true });

  const db = new DatabaseSync(dbPath, { timeout: 5000 });
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  applySchema(db);
  return db;
}

export function getDb(): DatabaseSync {
  const cfg = getConfig();
  if (!dbInstance || currentDbPath !== cfg.DB_PATH) {
    closeDb();
    dbInstance = openDatabase(cfg.DB_PATH, cfg.UPLOAD_DIR);
    currentDbPath = cfg.DB_PATH;
  }
  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      // Ignore already-closed errors
    }
    dbInstance = null;
    currentDbPath = null;
  }
}

export function resetDbForTests(tmpDir?: string, wipeFiles = false): DatabaseSync {
  closeDb();
  if (tmpDir) {
    process.env.DATA_DIR = tmpDir;
    delete process.env.DB_PATH;
    delete process.env.UPLOAD_DIR;
  }
  const cfg = getConfig();
  if (wipeFiles && fs.existsSync(cfg.DATA_DIR)) {
    for (const suffix of ['', '-wal', '-shm']) {
      const candidate = `${cfg.DB_PATH}${suffix}`;
      if (fs.existsSync(candidate)) {
        fs.rmSync(candidate, { force: true });
      }
    }
    if (fs.existsSync(cfg.UPLOAD_DIR)) {
      fs.rmSync(cfg.UPLOAD_DIR, { recursive: true, force: true });
    }
  }
  return getDb();
}

export function withTransaction<T>(
  db: DatabaseSync,
  fn: () => T,
  immediate = false,
): T {
  db.exec(immediate ? 'BEGIN IMMEDIATE' : 'BEGIN');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback errors if transaction was already rolled back
    }
    throw err;
  }
}
