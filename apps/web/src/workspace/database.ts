import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import initSqlJs from 'sql.js';
import type { Database } from 'sql.js';
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url';
import journal from '../../../api/drizzle/meta/_journal.json';
import { appendAudit } from '../../../api/src/audit.js';
import { readSnapshot, saveSnapshot, WorkspaceConflict } from './storage.js';
import { workspaceQueries } from './sqlite.js';

const files = import.meta.glob<string>('../../../api/drizzle/*.sql', { eager: true, query: '?raw', import: 'default' });
const digest = (text: string) => bytesToHex(sha256(new TextEncoder().encode(text)));
const migrations = journal.entries.map(({ tag, when }) => {
  const sql = files['../../../api/drizzle/' + tag + '.sql'];
  if (!sql) throw new Error('A workspace migration is missing.');
  const lf = sql.replace(/\r\n/g, '\n');
  const hash = digest(sql);
  return { sql, hash, when, known: new Set([hash, digest(lf), digest(lf.replace(/\n/g, '\r\n'))]) };
});
const applicationId = 0x54494e54;
const fileSignature = 'SQLite format 3\u0000';
let sqliteReady: ReturnType<typeof initSqlJs> | undefined;

function sqlJs() {
  sqliteReady ??= initSqlJs({ locateFile: () => wasmUrl }).catch((error: unknown) => {
    sqliteReady = undefined;
    throw error;
  });
  return sqliteReady;
}

function checkIntegrity(sqlite: Database) {
  if (sqlite.exec('PRAGMA integrity_check')[0]?.values[0]?.[0] !== 'ok' || sqlite.exec('PRAGMA foreign_key_check').length) {
    throw new Error('The database backup failed its integrity checks.');
  }
}

async function openDatabase(bytes?: Uint8Array<ArrayBuffer>, importing = false) {
  const SQL = await sqlJs();
  const sqlite = new SQL.Database(bytes);
  try {
    sqlite.run('PRAGMA foreign_keys = ON; PRAGMA trusted_schema = OFF;');
    if (bytes && sqlite.exec('PRAGMA application_id')[0]?.values[0]?.[0] !== applicationId) {
      throw new Error('Choose a Tint Shop SQLite backup.');
    }
    if (importing) checkIntegrity(sqlite);

    if (!bytes) sqlite.run('CREATE TABLE __drizzle_migrations (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)');
    const rows = sqlite.exec('SELECT hash, created_at FROM __drizzle_migrations ORDER BY created_at')[0]?.values ?? [];
    if (rows.length > migrations.length || (bytes && rows.length === 0) || rows.some(([hash, when], index) =>
      typeof hash !== 'string' || !migrations[index]?.known.has(hash) || when !== migrations[index]?.when)) {
      throw new Error('The database backup uses an unsupported workspace version.');
    }

    const pending = migrations.slice(rows.length);
    if (pending.length) {
      sqlite.run('BEGIN IMMEDIATE');
      for (const migration of pending) {
        sqlite.run(migration.sql);
        sqlite.run('INSERT INTO __drizzle_migrations (hash, created_at) VALUES (?, ?)', [migration.hash, migration.when]);
      }
      sqlite.run('COMMIT');
    }
    if (!sqlite.exec('SELECT id FROM settings WHERE id = 1').length) {
      throw new Error('Workspace settings are missing.');
    }
    return { sqlite, versionChanged: pending.length > 0 };
  } catch (error) {
    sqlite.close();
    throw error;
  }
}

export async function initializeWorkspace(): Promise<void> {
  const snapshot = await readSnapshot();
  const { sqlite, versionChanged } = await openDatabase(snapshot?.bytes);
  try {
    if (!snapshot || versionChanged) await saveSnapshot(snapshot?.revision ?? 0, new Uint8Array(sqlite.export()));
  } catch (error) {
    if (!(error instanceof WorkspaceConflict)) throw error;
    await initializeWorkspace();
  } finally {
    sqlite.close();
  }
}

export async function withWorkspace<Result>(
  action: (sqlite: Database, db: ReturnType<typeof workspaceQueries>) => Promise<Result> | Result,
  persist: (result: Result) => boolean = () => false,
) {
  const snapshot = await readSnapshot();
  const { sqlite } = await openDatabase(snapshot?.bytes);
  try {
    const result = await action(sqlite, workspaceQueries(sqlite));
    if (persist(result)) await saveSnapshot(snapshot?.revision ?? 0, new Uint8Array(sqlite.export()));
    return result;
  } finally {
    sqlite.close();
  }
}

export async function exportWorkspace() {
  return await withWorkspace((sqlite, db) => {
    checkIntegrity(sqlite);
    appendAudit(db, { actor: 'owner', action: 'backupCreated', entity: 'backup' });
    const bytes = new Uint8Array(sqlite.export());
    const filename = 'tint-shop-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite';
    return { filename, file: new Blob([bytes], { type: 'application/vnd.sqlite3' }) };
  }, () => true);
}

export async function importWorkspace(file: File) {
  const snapshot = await readSnapshot();
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (new TextDecoder().decode(bytes.subarray(0, fileSignature.length)) !== fileSignature) {
    throw new Error('Choose a Tint Shop SQLite backup.');
  }
  const { sqlite } = await openDatabase(bytes, true);
  try {
    sqlite.run('PRAGMA secure_delete = ON; DELETE FROM sessions; DELETE FROM users; VACUUM;');
    checkIntegrity(sqlite);
    appendAudit(workspaceQueries(sqlite), { actor: 'system', action: 'restored', entity: 'backup' });
    await saveSnapshot(snapshot?.revision ?? 0, new Uint8Array(sqlite.export()));
  } finally {
    sqlite.close();
  }
}
