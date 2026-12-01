import { z } from 'zod';
import { auditActions, auditActors, auditEntities } from '@tint/shared-types';
import type { AuditAction, AuditActor, AuditEntity, AuditEntry } from '@tint/shared-types';
import { catalogIdSchema, catalogQuerySchema } from './materials.js';

const action = z.enum(Object.keys(auditActions) as AuditAction[]);
const actor = z.enum(Object.keys(auditActors) as AuditActor[]);
const entity = z.enum(Object.keys(auditEntities) as AuditEntity[]);

export const auditQuerySchema = catalogQuerySchema.pick({ page: true, pageSize: true }).extend({
  entity: entity.optional(),
});

export const auditEntrySchema = z.object({
  id: catalogIdSchema,
  occurredAt: z.number().int().positive(),
  action, actor, entity,
  entityId: catalogIdSchema.nullable(),
  relatedId: catalogIdSchema.nullable(),
}) satisfies z.ZodType<AuditEntry>;

export const auditPageSchema = z.object({
  items: z.array(auditEntrySchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().positive(),
  pageSize: z.number().int().positive(),
});

export const backupInputSchema = z.strictObject({ password: z.string().min(1).max(128) });
