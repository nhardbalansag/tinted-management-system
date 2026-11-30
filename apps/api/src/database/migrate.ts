import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { loadConfig } from '../config.js';
import { openDatabase } from './connection.js';
import { applyMigrations } from './migrations.js';

const { databasePath } = loadConfig();
mkdirSync(dirname(databasePath), { recursive: true, mode: 0o700 });
const connection = openDatabase(databasePath, { create: true });

try {
  applyMigrations(connection);
  console.log('Database migrations applied.');
} finally {
  connection.sqlite.close();
}
