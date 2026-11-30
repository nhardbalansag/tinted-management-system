import { sql } from 'drizzle-orm';
import { check, foreignKey, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { vehicleVariants } from './vehicles-schema.js';

export const customers = sqliteTable('customers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  phone: text('phone').notNull(),
  email: text('email').notNull(),
  address: text('address').notNull(),
  notes: text('notes').notNull(),
  revision: integer('revision').notNull().default(1),
}, (row) => [
  index('customer_name_idx').on(sql`lower(${row.name})`, row.id),
  check('customer_name_check', sql`length(trim(${row.name})) BETWEEN 1 AND 120`),
  check('customer_revision_check', sql`typeof(${row.revision}) = 'integer' AND ${row.revision} > 0`),
]);

export const customerVehicles = sqliteTable('customer_vehicles', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  customerId: integer('customer_id').notNull().references(() => customers.id),
  make: text('make').notNull(),
  model: text('model').notNull(),
  year: integer('year'),
  plate: text('plate'),
  color: text('color').notNull(),
  variantId: integer('variant_id').references(() => vehicleVariants.id),
  notes: text('notes').notNull(),
  revision: integer('revision').notNull().default(1),
}, (row) => [
  uniqueIndex('customer_vehicle_scope_idx').on(row.customerId, row.id),
  uniqueIndex('customer_vehicle_plate_idx').on(row.customerId, row.plate),
  index('customer_vehicle_variant_idx').on(row.variantId),
  check('customer_vehicle_name_check', sql`length(trim(${row.make})) BETWEEN 1 AND 100 AND length(trim(${row.model})) BETWEEN 1 AND 100`),
  check('customer_vehicle_year_check', sql`${row.year} IS NULL OR (typeof(${row.year}) = 'integer' AND ${row.year} BETWEEN 1886 AND 2199)`),
  check('customer_vehicle_plate_check', sql`${row.plate} IS NULL OR (length(${row.plate}) BETWEEN 2 AND 16 AND ${row.plate} NOT GLOB '*[^A-Z0-9]*')`),
  check('customer_vehicle_revision_check', sql`typeof(${row.revision}) = 'integer' AND ${row.revision} > 0`),
]);

export const customerServiceHistory = sqliteTable('customer_service_history', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  customerId: integer('customer_id').notNull().references(() => customers.id),
  vehicleId: integer('vehicle_id'),
  serviceDate: text('service_date').notNull(),
  service: text('service').notNull(),
  reference: text('reference').notNull(),
  notes: text('notes').notNull(),
}, (row) => [
  foreignKey({
    columns: [row.customerId, row.vehicleId],
    foreignColumns: [customerVehicles.customerId, customerVehicles.id],
    name: 'customer_service_history_vehicle_scope_fk',
  }),
  index('customer_service_history_date_idx').on(row.customerId, row.serviceDate, row.id),
  index('customer_service_history_vehicle_idx').on(row.customerId, row.vehicleId),
  check('customer_service_history_service_check', sql`length(trim(${row.service})) BETWEEN 1 AND 120`),
  check('customer_service_history_date_check', sql`date(${row.serviceDate}, '+0 days') IS NOT NULL AND date(${row.serviceDate}, '+0 days') = ${row.serviceDate}`),
]);
