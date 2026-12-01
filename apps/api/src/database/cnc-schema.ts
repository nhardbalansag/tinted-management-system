import { sql } from 'drizzle-orm';
import { check, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { CutPlan } from '@tint/shared-types';
import { jobOrders } from './jobs-schema.js';

export const jobCutPlans = sqliteTable('job_cut_plans', {
  jobId: integer('job_id').notNull().references(() => jobOrders.id),
  planRevision: integer('plan_revision').notNull(),
  snapshot: text('snapshot', { mode: 'json' }).notNull().$type<CutPlan>(),
}, (row) => [
  primaryKey({ columns: [row.jobId, row.planRevision] }),
  check('cut_plan_revision_check', sql`typeof(${row.planRevision}) = 'integer' and ${row.planRevision} > 0`),
  check('cut_plan_snapshot_check', sql`
    json_valid(${row.snapshot})
    and json_extract(${row.snapshot}, '$.jobId') is ${row.jobId}
    and json_extract(${row.snapshot}, '$.planRevision') is ${row.planRevision}
    and json_extract(${row.snapshot}, '$.schemaVersion') is 1`),
]);
