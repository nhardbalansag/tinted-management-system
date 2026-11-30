import { sql } from 'drizzle-orm';
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { JobCosts, JobLaborRecord, JobStatus, JobUsageRecord, ReservationRelease, StockUnitCode } from '@tint/shared-types';
import { filmRemnants, inventoryLots, stockMovements } from './inventory-schema.js';
import { quotationDecisions } from './quotations-schema.js';

export const jobOrders = sqliteTable('job_orders', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  quotationId: integer('quotation_id').notNull().unique(),
  quotationVersion: integer('quotation_version').notNull(),
  quotationNumber: text('quotation_number').notNull(),
  customerName: text('customer_name').notNull(),
  vehicleLabel: text('vehicle_label').notNull(),
  salesCentavos: integer('sales_centavos').notNull(),
  status: text('status').notNull().$type<JobStatus>().default('scheduled'),
  revision: integer('revision').notNull().default(1),
  scheduledOn: text('scheduled_on'),
  createdAt: integer('created_at').notNull(),
  createdOn: text('created_on').notNull(),
  updatedAt: integer('updated_at').notNull(),
  startedAt: integer('started_at'),
  cancelledAt: integer('cancelled_at'),
  cancellationReason: text('cancellation_reason'),
  shortages: text('shortages', { mode: 'json' }).notNull().$type<string[]>(),
}, (row) => [
  foreignKey({
    columns: [row.quotationId, row.quotationVersion],
    foreignColumns: [quotationDecisions.quotationId, quotationDecisions.version],
    name: 'job_order_approved_version_fk',
  }),
  index('job_order_status_idx').on(row.status, row.updatedAt),
  check('job_order_status_check', sql`${row.status} IN ('scheduled','inProgress','completed','cancelled','reversed')`),
  check('job_order_amounts_check', sql`typeof(${row.revision}) = 'integer' AND ${row.revision} > 0
    AND typeof(${row.salesCentavos}) = 'integer' AND ${row.salesCentavos} >= 0`),
]);

export const stockReservations = sqliteTable('stock_reservations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  jobId: integer('job_id').notNull().references(() => jobOrders.id),
  lotId: integer('lot_id').references(() => inventoryLots.id),
  remnantId: integer('remnant_id').references(() => filmRemnants.id),
  materialName: text('material_name').notNull(),
  stockUnit: text('stock_unit').notNull().$type<StockUnitCode>(),
  quantityBase: integer('quantity_base').notNull(),
  reservedAt: integer('reserved_at').notNull(),
  releasedAt: integer('released_at'),
  releaseReason: text('release_reason').$type<ReservationRelease>(),
  usedBase: integer('used_base'),
}, (row) => [
  index('stock_reservation_job_idx').on(row.jobId, row.id),
  index('stock_reservation_active_lot_idx').on(row.lotId).where(sql`${row.releasedAt} IS NULL`),
  uniqueIndex('stock_reservation_active_job_lot_idx').on(row.jobId, row.lotId).where(sql`${row.releasedAt} IS NULL AND ${row.lotId} IS NOT NULL`),
  uniqueIndex('stock_reservation_active_remnant_idx').on(row.remnantId).where(sql`${row.releasedAt} IS NULL AND ${row.remnantId} IS NOT NULL`),
  check('stock_reservation_target_check', sql`typeof(${row.quantityBase}) = 'integer' AND ${row.quantityBase} > 0
    AND ((${row.lotId} IS NOT NULL AND ${row.remnantId} IS NULL AND ${row.stockUnit} IN ('mm','ml','piece'))
      OR (${row.lotId} IS NULL AND ${row.remnantId} IS NOT NULL AND ${row.quantityBase} = 1 AND ${row.stockUnit} = 'piece'))`),
  check('stock_reservation_release_check', sql`
    (${row.releasedAt} IS NULL AND ${row.releaseReason} IS NULL AND ${row.usedBase} IS NULL)
    OR (${row.releasedAt} IS NOT NULL AND ${row.releasedAt} >= ${row.reservedAt} AND ${row.releaseReason} IS NOT NULL
      AND ${row.releaseReason} IN ('replanned','cancelled','completed') AND typeof(${row.usedBase}) = 'integer'
      AND ${row.usedBase} BETWEEN 0 AND ${row.quantityBase} AND (${row.releaseReason} = 'completed' OR ${row.usedBase} = 0))`),
]);

export const jobCompletions = sqliteTable('job_completions', {
  jobId: integer('job_id').primaryKey().references(() => jobOrders.id),
  completedAt: integer('completed_at').notNull(),
  salesCentavos: integer('sales_centavos').notNull(),
  materialCentavos: integer('material_centavos').notNull(),
  laborCentavos: integer('labor_centavos').notNull(),
  totalCentavos: integer('total_centavos').notNull(),
  costs: text('costs', { mode: 'json' }).notNull().$type<JobCosts>(),
  note: text('note').notNull(),
});

export const jobMaterialUsage = sqliteTable('job_material_usage', {
  movementId: integer('movement_id').primaryKey().references(() => stockMovements.id),
  jobId: integer('job_id').notNull().references(() => jobCompletions.jobId),
  details: text('details', { mode: 'json' }).notNull().$type<Omit<JobUsageRecord, 'movementId'>>(),
}, (row) => [index('job_material_job_idx').on(row.jobId, row.movementId)]);

export const jobLabor = sqliteTable('job_labor', {
  jobId: integer('job_id').notNull().references(() => jobCompletions.jobId),
  serviceId: integer('service_id').notNull(),
  details: text('details', { mode: 'json' }).notNull().$type<Omit<JobLaborRecord, 'serviceId'>>(),
}, (row) => [primaryKey({ columns: [row.jobId, row.serviceId] })]);

export const jobReversals = sqliteTable('job_reversals', {
  jobId: integer('job_id').primaryKey().references(() => jobCompletions.jobId),
  reversedAt: integer('reversed_at').notNull(),
  reason: text('reason').notNull(),
});
