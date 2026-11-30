import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { PricingMethod, ServiceCoverage, WindowPosition } from '@tint/shared-types';
import { materials } from './materials-schema.js';
import { vehicleVariants } from './vehicles-schema.js';

export const laborRates = sqliteTable('labor_rates', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  hourlyCentavos: integer('hourly_centavos').notNull(),
}, (row) => [
  uniqueIndex('labor_rates_name_idx').on(sql`lower(${row.name})`),
  check('labor_rates_amount_check', sql`typeof(${row.hourlyCentavos}) = 'integer' AND ${row.hourlyCentavos} BETWEEN 0 AND 9000000000`),
]);

export const servicePackages = sqliteTable('service_packages', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  revision: integer('revision').notNull().default(1),
  name: text('name').notNull(),
  description: text('description').notNull(),
  coverage: text('coverage').notNull().$type<ServiceCoverage>(),
  includeOptional: integer('include_optional', { mode: 'boolean' }).notNull(),
  filmId: integer('film_id').references(() => materials.id),
  wasteBasisPoints: integer('waste_basis_points').notNull(),
  allowRotation: integer('allow_rotation', { mode: 'boolean' }).notNull(),
  laborRateId: integer('labor_rate_id').references(() => laborRates.id),
  laborMinutes: integer('labor_minutes').notNull(),
  equipmentCentavos: integer('equipment_centavos').notNull(),
  additionalCentavos: integer('additional_centavos').notNull(),
  overheadType: text('overhead_type').notNull().$type<'fixed' | 'percent'>(),
  overheadValue: integer('overhead_value').notNull(),
  priceMethod: text('price_method').$type<PricingMethod>(),
  priceValue: integer('price_value'),
}, (row) => [
  uniqueIndex('service_packages_name_idx').on(sql`lower(${row.name})`),
  index('service_package_film_idx').on(row.filmId),
  index('service_package_labor_idx').on(row.laborRateId),
  check('service_package_scope_check', sql`
    ${row.coverage} IN ('all', 'positions', 'none') AND (${row.coverage} != 'none' OR ${row.filmId} IS NULL)
    AND ${row.includeOptional} IN (0, 1) AND ${row.allowRotation} IN (0, 1)`),
  check('service_package_inputs_check', sql`
    typeof(${row.revision}) = 'integer' AND ${row.revision} >= 1
    AND typeof(${row.wasteBasisPoints}) = 'integer' AND ${row.wasteBasisPoints} BETWEEN 0 AND 10000
    AND typeof(${row.laborMinutes}) = 'integer' AND ${row.laborMinutes} BETWEEN 0 AND 6000
    AND (${row.laborMinutes} = 0 OR ${row.laborRateId} IS NOT NULL)
    AND typeof(${row.equipmentCentavos}) = 'integer' AND ${row.equipmentCentavos} BETWEEN 0 AND 9000000000
    AND typeof(${row.additionalCentavos}) = 'integer' AND ${row.additionalCentavos} BETWEEN 0 AND 9000000000
    AND typeof(${row.overheadValue}) = 'integer'
    AND ((${row.overheadType} = 'fixed' AND ${row.overheadValue} BETWEEN 0 AND 9000000000)
      OR (${row.overheadType} = 'percent' AND ${row.overheadValue} BETWEEN 0 AND 10000))`),
  check('service_package_price_check', sql`
    (${row.priceMethod} IS NULL AND ${row.priceValue} IS NULL)
    OR (${row.priceMethod} IS NOT NULL AND typeof(${row.priceValue}) = 'integer' AND (
      (${row.priceMethod} IN ('manual', 'fixedProfit') AND ${row.priceValue} BETWEEN 0 AND 9000000000)
      OR (${row.priceMethod} = 'markup' AND ${row.priceValue} BETWEEN 0 AND 100000)
      OR (${row.priceMethod} = 'margin' AND ${row.priceValue} BETWEEN 0 AND 9999)
    ))`),
]);

export const serviceWindows = sqliteTable('service_windows', {
  packageId: integer('package_id').notNull().references(() => servicePackages.id, { onDelete: 'cascade' }),
  position: text('position').notNull().$type<WindowPosition>(),
}, (row) => [
  primaryKey({ columns: [row.packageId, row.position] }),
  check('service_window_position_check', sql`${row.position} IN
    ('windshield', 'frontSide', 'rearSide', 'rearWindshield', 'quarter', 'sunroof', 'custom')`),
]);

export const serviceMaterials = sqliteTable('service_materials', {
  packageId: integer('package_id').notNull().references(() => servicePackages.id, { onDelete: 'cascade' }),
  materialId: integer('material_id').notNull().references(() => materials.id),
  quantityBase: integer('quantity_base').notNull(),
}, (row) => [
  primaryKey({ columns: [row.packageId, row.materialId] }),
  index('service_material_idx').on(row.materialId),
  check('service_material_quantity_check', sql`typeof(${row.quantityBase}) = 'integer' AND ${row.quantityBase} BETWEEN 1 AND 1000000000`),
]);

export const pricingDefaults = sqliteTable('pricing_defaults', {
  id: integer('id').primaryKey().$type<1>(),
  method: text('method').notNull().$type<PricingMethod>(),
  value: integer('value').notNull(),
  minimumProfitCentavos: integer('minimum_profit_centavos').notNull(),
  maxDiscountBasisPoints: integer('max_discount_basis_points').notNull(),
  roundingCentavos: integer('rounding_centavos').notNull(),
}, (row) => [
  check('pricing_defaults_singleton', sql`${row.id} = 1`),
  check('pricing_default_values_check', sql`
    typeof(${row.value}) = 'integer' AND (
      (${row.method} IN ('manual', 'fixedProfit') AND ${row.value} BETWEEN 0 AND 9000000000)
      OR (${row.method} = 'markup' AND ${row.value} BETWEEN 0 AND 100000)
      OR (${row.method} = 'margin' AND ${row.value} BETWEEN 0 AND 9999))
    AND typeof(${row.minimumProfitCentavos}) = 'integer' AND ${row.minimumProfitCentavos} BETWEEN 0 AND 9000000000
    AND typeof(${row.maxDiscountBasisPoints}) = 'integer' AND ${row.maxDiscountBasisPoints} BETWEEN 0 AND 10000
    AND typeof(${row.roundingCentavos}) = 'integer' AND ${row.roundingCentavos} BETWEEN 1 AND 9000000000`),
]);

export const serviceVehiclePrices = sqliteTable('service_vehicle_prices', {
  packageId: integer('package_id').notNull().references(() => servicePackages.id, { onDelete: 'cascade' }),
  vehicleId: integer('vehicle_id').notNull().references(() => vehicleVariants.id),
  method: text('method').notNull().$type<PricingMethod>(),
  value: integer('value').notNull(),
}, (row) => [
  primaryKey({ columns: [row.packageId, row.vehicleId] }),
  index('service_vehicle_price_vehicle_idx').on(row.vehicleId),
  check('service_vehicle_price_check', sql`
    typeof(${row.value}) = 'integer' AND (
      (${row.method} IN ('manual', 'fixedProfit') AND ${row.value} BETWEEN 0 AND 9000000000)
      OR (${row.method} = 'markup' AND ${row.value} BETWEEN 0 AND 100000)
      OR (${row.method} = 'margin' AND ${row.value} BETWEEN 0 AND 9999))`),
]);
