import { createHash } from 'node:crypto';
import { chmod, link, lstat, mkdir, mkdtempDisposable } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { readMigrationFiles } from 'drizzle-orm/migrator';
import { appendAudit } from '../audit.js';
import { applyMigrations, migrationsDirectory } from './migrations.js';
import * as schema from './schema.js';

export const workspaceApplicationId = 0x54494e54;

export class BackupError extends Error {}

function verifyIntegrity(sqlite: Database.Database) {
  if (sqlite.pragma('integrity_check', { simple: true }) !== 'ok' ||
    sqlite.prepare('PRAGMA foreign_key_check').get()) {
    throw new BackupError('The database did not pass its integrity checks.');
  }
}

export function verifyWorkspaceSchema(sqlite: Database.Database, restoring = false) {
  if (sqlite.pragma('application_id', { simple: true }) !== workspaceApplicationId) {
    throw new BackupError('Choose a Tint Shop backup created after applying the audit migration.');
  }
  const expected = readMigrationFiles({ migrationsFolder: migrationsDirectory });
  // The same migrations can be checked out with either line ending on different hosts.
  const knownHashes = expected.map(({ sql, hash }) => {
    const lf = sql.join('--> statement-breakpoint').replace(/\r\n/g, '\n');
    const digest = (contents: string) => createHash('sha256').update(contents).digest('hex');
    return new Set([hash, digest(lf), digest(lf.replace(/\n/g, '\r\n'))]);
  });
  const history = sqlite.prepare<[], { hash: string; createdAt: number }>(
    'SELECT hash, created_at AS createdAt FROM __drizzle_migrations ORDER BY created_at',
  ).all();
  if (!history.length || history.length > expected.length || (!restoring && history.length !== expected.length) ||
    history.some(({ hash, createdAt }, index) => !knownHashes[index]?.has(hash) || createdAt !== expected[index]?.folderMillis) ||
    !sqlite.prepare('SELECT 1 FROM settings WHERE id = 1').get() ||
    !sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'audit_logs' AND type = 'table'").get() ||
    (!restoring && !sqlite.prepare("SELECT 1 FROM sqlite_schema WHERE name = 'job_cut_plans' AND type = 'table'").get())) {
    throw new BackupError('The database does not match a supported Tint Shop schema.');
  }
}

export async function prepareSnapshot(source: Database.Database, destination: string, restoring = false) {
  await source.backup(destination);
  await chmod(destination, 0o600);
  const sqlite = new Database(destination, { fileMustExist: true });
  try {
    sqlite.pragma('trusted_schema = OFF');
    sqlite.pragma('foreign_keys = ON');
    sqlite.pragma('synchronous = FULL');
    verifyWorkspaceSchema(sqlite, restoring);
    verifyIntegrity(sqlite);
    if (sqlite.pragma('journal_mode = DELETE', { simple: true }) !== 'delete') {
      throw new BackupError('Could not make a standalone database snapshot.');
    }
    sqlite.pragma('secure_delete = ON');
    sqlite.prepare('DELETE FROM sessions').run();
    if (restoring) {
      const connection = { sqlite, db: drizzle(sqlite, { schema }) };
      applyMigrations(connection);
      appendAudit(connection.db, { actor: 'system', action: 'restored', entity: 'backup' });
    }
    // Also clear old free pages left by sessions removed before the snapshot.
    sqlite.exec('VACUUM');
    verifyIntegrity(sqlite);
  } finally {
    sqlite.close();
  }
}

async function checkDestination(target: string) {
  for (const suffix of ['', '-wal', '-shm', '-journal']) {
    try {
      await lstat(target + suffix);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'ENOENT') continue;
      throw error;
    }
    throw new BackupError('The destination or its SQLite sidecar already exists. Choose a new database filename.');
  }
}

export async function publishSnapshot(source: Database.Database, destination: string, restoring = false) {
  const target = resolve(destination);
  const parent = dirname(target);
  await checkDestination(target);
  await mkdir(parent, { recursive: true, mode: 0o700 });
  const scratch = await mkdtempDisposable(join(parent, '.tint-snapshot-'));
  try {
    const staged = join(scratch.path, 'snapshot.sqlite');
    await prepareSnapshot(source, staged, restoring);
    await checkDestination(target);
    try {
      // Publish a completed file atomically and refuse to replace any existing path.
      await link(staged, target);
    } catch (error) {
      if (error instanceof Error && 'code' in error && error.code === 'EEXIST') {
        throw new BackupError('The destination already exists. Choose a new database filename.');
      }
      throw error;
    }
    return target;
  } finally {
    await scratch.remove();
  }
}

export function backupFilename() {
  return 'tint-shop-' + new Date().toISOString().replace(/[:.]/g, '-') + '.sqlite';
}

export async function restoreSnapshot(sourcePath: string, destination: string) {
  const source = new Database(resolve(sourcePath), { readonly: true, fileMustExist: true, timeout: 5000 });
  try {
    source.pragma('trusted_schema = OFF');
    return await publishSnapshot(source, destination, true);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'SQLITE_NOTADB') {
      throw new BackupError('The selected file is not a readable SQLite backup: ' + basename(sourcePath));
    }
    throw error;
  } finally {
    source.close();
  }
}
