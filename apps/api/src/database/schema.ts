import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const users = sqliteTable('users', {
  id: integer('id').primaryKey().$type<1>(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: integer('created_at').notNull(),
}, (table) => [
  check('users_owner_only', sql`${table.id} = 1`),
]);

export const sessions = sqliteTable('sessions', {
  tokenDigest: text('token_digest').primaryKey().notNull(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: integer('expires_at').notNull(),
}, (table) => [
  index('sessions_expiry_idx').on(table.expiresAt),
]);

export const settings = sqliteTable('settings', {
  id: integer('id').primaryKey().$type<1>(),
  currency: text('currency').notNull(),
  timezone: text('timezone').notNull(),
}, (table) => [
  check('settings_singleton', sql`${table.id} = 1`),
]);

export * from './materials-schema.js';

export * from './inventory-schema.js';

export * from './vehicles-schema.js';

export * from './services-schema.js';

export * from './customers-schema.js';

export * from './quotations-schema.js';

export * from './jobs-schema.js';

export * from './finance-schema.js';

export * from './audit-schema.js';

export * from './cnc-schema.js';
