import { join } from 'node:path';
import { appendAudit } from '../audit.js';
import { loadConfig } from '../config.js';
import { backupFilename, publishSnapshot, restoreSnapshot } from './backups.js';
import { openDatabase } from './connection.js';

async function run([command, ...args]: string[]) {
  if (command === 'backup' && args.length <= 1) {
    const connection = openDatabase(loadConfig().databasePath);
    try {
      const path = await publishSnapshot(connection.sqlite, args[0] ?? join('backups', backupFilename()));
      appendAudit(connection.db, { actor: 'system', action: 'backupCreated', entity: 'backup' });
      console.log('Backup written and verified at ' + path);
    } finally {
      connection.sqlite.close();
    }
    return;
  }
  if (command === 'restore' && args.length === 2 && args[0] && args[1]) {
    const path = await restoreSnapshot(args[0], args[1]);
    console.log('Restored and verified database at ' + path);
    return;
  }
  throw new Error('Use npm run db:backup -- [backup.sqlite] or npm run db:restore -- <backup.sqlite> <new-database.sqlite>.');
}

try {
  await run(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Database recovery failed.');
  process.exitCode = 1;
}
