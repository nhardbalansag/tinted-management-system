import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { VehicleBody, WindowPosition } from '@tint/shared-types';
import { materials } from './materials-schema.js';

export const vehicleMakes = sqliteTable('vehicle_makes', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
}, (row) => [
  uniqueIndex('vehicle_make_name_idx').on(sql`lower(${row.name})`),
]);

export const vehicleModels = sqliteTable('vehicle_models', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  makeId: integer('make_id').notNull().references(() => vehicleMakes.id),
  name: text('name').notNull(),
}, (row) => [
  uniqueIndex('vehicle_model_make_name_idx').on(row.makeId, sql`lower(${row.name})`),
]);

export const vehicleVariants = sqliteTable('vehicle_variants', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  modelId: integer('model_id').notNull().references(() => vehicleModels.id),
  name: text('name').notNull(),
  generation: text('generation').notNull(),
  yearFrom: integer('year_from').notNull(),
  yearTo: integer('year_to').notNull(),
  body: text('body').notNull().$type<VehicleBody>(),
  imageUrl: text('image_url').notNull(),
  notes: text('notes').notNull(),
  revision: integer('revision').notNull().default(1),
}, (row) => [
  uniqueIndex('vehicle_variant_identity_idx').on(
    row.modelId, row.yearFrom, row.yearTo, row.body, sql`lower(${row.generation})`, sql`lower(${row.name})`,
  ),
  check('vehicle_variant_years_check', sql`
    typeof(${row.yearFrom}) = 'integer' AND typeof(${row.yearTo}) = 'integer'
    AND ${row.yearFrom} >= 1886 AND ${row.yearTo} <= 2199 AND ${row.yearFrom} <= ${row.yearTo}`),
  check('vehicle_variant_body_check', sql`${row.body} IN ('hatchback', 'sedan', 'suv', 'mpv', 'pickup', 'van', 'truck', 'custom')`),
  check('vehicle_variant_revision_check', sql`typeof(${row.revision}) = 'integer' AND ${row.revision} > 0`),
]);

export const vehicleWindows = sqliteTable('vehicle_windows', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  variantId: integer('variant_id').notNull().references(() => vehicleVariants.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  position: text('position').notNull().$type<WindowPosition>(),
  widthMm: integer('width_mm').notNull(),
  heightMm: integer('height_mm').notNull(),
  quantity: integer('quantity').notNull(),
  allowanceMm: integer('allowance_mm').notNull(),
  optional: integer('optional', { mode: 'boolean' }).notNull(),
  filmId: integer('film_id').references(() => materials.id),
  vltBasisPoints: integer('vlt_basis_points'),
  sortOrder: integer('sort_order').notNull(),
}, (row) => [
  index('vehicle_window_variant_idx').on(row.variantId, row.sortOrder),
  index('vehicle_window_film_idx').on(row.filmId),
  check('vehicle_window_position_check', sql`${row.position} IN
    ('windshield', 'frontSide', 'rearSide', 'rearWindshield', 'quarter', 'sunroof', 'custom')`),
  check('vehicle_window_dimensions_check', sql`
    typeof(${row.widthMm}) = 'integer' AND ${row.widthMm} BETWEEN 1 AND 10000
    AND typeof(${row.heightMm}) = 'integer' AND ${row.heightMm} BETWEEN 1 AND 10000
    AND typeof(${row.quantity}) = 'integer' AND ${row.quantity} BETWEEN 1 AND 50
    AND typeof(${row.allowanceMm}) = 'integer' AND ${row.allowanceMm} BETWEEN 0 AND 500
    AND ${row.optional} IN (0, 1)
    AND (${row.vltBasisPoints} IS NULL OR (typeof(${row.vltBasisPoints}) = 'integer' AND ${row.vltBasisPoints} BETWEEN 0 AND 10000))
    AND typeof(${row.sortOrder}) = 'integer' AND ${row.sortOrder} BETWEEN 0 AND 29`),
]);
