import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { auditActions, auditActors, auditEntities } from '@tint/shared-types';
import type { AuditAction, AuditActor, AuditEntity } from '@tint/shared-types';

function options(values: object) {
  return sql.raw(Object.keys(values).map((key) => "'" + key + "'").join(', '));
}

export const auditLogs = sqliteTable('audit_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  occurredAt: integer('occurred_at').notNull().default(sql`(cast(unixepoch('subsec') * 1000 as integer))`),
  actor: text('actor').notNull().$type<AuditActor>(),
  action: text('action').notNull().$type<AuditAction>(),
  entity: text('entity').notNull().$type<AuditEntity>(),
  entityId: integer('entity_id'),
  relatedId: integer('related_id'),
}, (row) => [
  index('audit_entity_idx').on(row.entity, row.id),
  check('audit_actor_check', sql`${row.actor} in (${options(auditActors)})`),
  check('audit_action_check', sql`${row.action} in (${options(auditActions)})`),
  check('audit_entity_check', sql`${row.entity} in (${options(auditEntities)})`),
  check('audit_values_check', sql`
    typeof(${row.occurredAt}) = 'integer' and ${row.occurredAt} > 0
    and (${row.entityId} is null or (typeof(${row.entityId}) = 'integer' and ${row.entityId} > 0))
    and (${row.relatedId} is null or (typeof(${row.relatedId}) = 'integer' and ${row.relatedId} > 0))`),
]);
