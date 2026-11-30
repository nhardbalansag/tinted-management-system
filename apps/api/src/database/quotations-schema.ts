import { sql } from 'drizzle-orm';
import { check, foreignKey, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { QuotationDecisionKind, QuotationSnapshot, QuotationStatus, ServiceDiscount } from '@tint/shared-types';
import { customers, customerVehicles } from './customers-schema.js';
import { servicePackages } from './services-schema.js';
import { vehicleVariants } from './vehicles-schema.js';

export const quotations = sqliteTable('quotations', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  customerId: integer('customer_id').notNull().references(() => customers.id),
  customerVehicleId: integer('customer_vehicle_id'),
  templateId: integer('template_id').references(() => vehicleVariants.id),
  number: text('number').unique(),
  status: text('status').notNull().$type<QuotationStatus>().default('draft'),
  revision: integer('revision').notNull().default(1),
  latestVersion: integer('latest_version').notNull().default(0),
  shopName: text('shop_name').notNull(),
  shopContact: text('shop_contact').notNull(),
  validUntil: text('valid_until'),
  terms: text('terms').notNull(),
  warranty: text('warranty').notNull(),
  updatedAt: integer('updated_at').notNull(),
}, (row) => [
  foreignKey({
    columns: [row.customerId, row.customerVehicleId],
    foreignColumns: [customerVehicles.customerId, customerVehicles.id],
    name: 'quotation_customer_vehicle_scope_fk',
  }),
  index('quotation_customer_idx').on(row.customerId, row.customerVehicleId),
  index('quotation_template_idx').on(row.templateId),
  index('quotation_status_date_idx').on(row.status, row.updatedAt),
  check('quotation_status_check', sql`
    ${row.status} IN ('draft', 'issued', 'approved', 'declined')
    AND (${row.status} = 'draft' OR ${row.latestVersion} > 0)
    AND ((${row.latestVersion} = 0 AND ${row.number} IS NULL) OR (${row.latestVersion} > 0 AND ${row.number} IS NOT NULL))`),
  check('quotation_revision_check', sql`typeof(${row.revision}) = 'integer' AND ${row.revision} >= 1
    AND typeof(${row.latestVersion}) = 'integer' AND ${row.latestVersion} >= 0`),
]);

export const quotationItems = sqliteTable('quotation_items', {
  quotationId: integer('quotation_id').notNull().references(() => quotations.id),
  position: integer('position').notNull(),
  packageId: integer('package_id').notNull().references(() => servicePackages.id),
  discountType: text('discount_type').notNull().$type<ServiceDiscount['type']>(),
  discountValue: integer('discount_value').notNull(),
}, (row) => [
  primaryKey({ columns: [row.quotationId, row.position] }),
  uniqueIndex('quotation_item_package_idx').on(row.quotationId, row.packageId),
  index('quotation_item_service_idx').on(row.packageId),
  check('quotation_item_position_check', sql`typeof(${row.position}) = 'integer' AND ${row.position} BETWEEN 0 AND 11`),
  check('quotation_item_discount_check', sql`
    typeof(${row.discountValue}) = 'integer' AND (
      (${row.discountType} = 'percent' AND ${row.discountValue} BETWEEN 0 AND 10000)
      OR (${row.discountType} = 'fixed' AND ${row.discountValue} BETWEEN 0 AND 9000000000)
    )`),
]);

export const quotationVersions = sqliteTable('quotation_versions', {
  quotationId: integer('quotation_id').notNull().references(() => quotations.id),
  version: integer('version').notNull(),
  issuedAt: integer('issued_at').notNull(),
  issuedOn: text('issued_on').notNull(),
  validUntil: text('valid_until').notNull(),
  sellingCentavos: integer('selling_centavos').notNull(),
  snapshot: text('snapshot', { mode: 'json' }).notNull().$type<QuotationSnapshot>(),
}, (row) => [
  primaryKey({ columns: [row.quotationId, row.version] }),
  check('quotation_version_check', sql`typeof(${row.version}) = 'integer' AND ${row.version} >= 1
    AND typeof(${row.sellingCentavos}) = 'integer' AND ${row.sellingCentavos} >= 0 AND ${row.validUntil} >= ${row.issuedOn}`),
]);

export const quotationDecisions = sqliteTable('quotation_decisions', {
  quotationId: integer('quotation_id').notNull(),
  version: integer('version').notNull(),
  outcome: text('outcome').notNull().$type<QuotationDecisionKind>(),
  recordedAt: integer('recorded_at').notNull(),
  reference: text('reference').notNull(),
}, (row) => [
  primaryKey({ columns: [row.quotationId, row.version] }),
  foreignKey({
    columns: [row.quotationId, row.version],
    foreignColumns: [quotationVersions.quotationId, quotationVersions.version],
    name: 'quotation_decision_version_fk',
  }),
  check('quotation_decision_check', sql`${row.outcome} IN ('approved', 'declined')`),
]);
