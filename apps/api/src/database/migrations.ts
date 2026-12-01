import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import type { DatabaseConnection } from './connection.js';

export const migrationsDirectory = fileURLToPath(new URL('../../drizzle/', import.meta.url));

export function applyMigrations(connection: DatabaseConnection) {
  migrate(connection.db, { migrationsFolder: migrationsDirectory });
}
