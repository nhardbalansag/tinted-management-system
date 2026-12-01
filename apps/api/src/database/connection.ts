import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import * as schema from './schema.js';

export interface DatabaseConnection {
  sqlite: Database.Database;
  db: BetterSQLite3Database<typeof schema>;
}

export function openDatabase(path: string, { create = false } = {}): DatabaseConnection {
  const sqlite = new Database(path, { fileMustExist: !create, timeout: 5_000 });
  try {
    sqlite.pragma('trusted_schema = OFF');
    sqlite.pragma('foreign_keys = ON');
    const journalMode = sqlite.pragma('journal_mode = WAL', { simple: true });
    if (path !== ':memory:' && journalMode !== 'wal') {
      throw new Error('SQLite could not enable WAL mode.');
    }
    sqlite.pragma('synchronous = FULL');
    return { sqlite, db: drizzle(sqlite, { schema }) };
  } catch (error) {
    sqlite.close();
    throw error;
  }
}
