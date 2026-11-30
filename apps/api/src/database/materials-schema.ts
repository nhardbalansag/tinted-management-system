import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { FilmType, MaterialKind, StockUnitCode, UnitCode } from '@tint/shared-types';

export const materialCategories = sqliteTable('material_categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
}, (table) => [
  uniqueIndex('material_categories_name_idx').on(sql`lower(${table.name})`),
]);

export const suppliers = sqliteTable('suppliers', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  contactName: text('contact_name').notNull(),
  email: text('email').notNull(),
  phone: text('phone').notNull(),
  notes: text('notes').notNull(),
}, (table) => [
  uniqueIndex('suppliers_name_idx').on(sql`lower(${table.name})`),
]);

export const units = sqliteTable('units', {
  code: text('code').primaryKey().notNull().$type<UnitCode>(),
});

export const materials = sqliteTable('materials', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  code: text('code').notNull(),
  name: text('name').notNull(),
  kind: text('kind').notNull().$type<MaterialKind>(),
  categoryId: integer('category_id').notNull().references(() => materialCategories.id),
  supplierId: integer('supplier_id').references(() => suppliers.id),
  brand: text('brand').notNull(),
  stockUnit: text('stock_unit').notNull().$type<StockUnitCode>().references(() => units.code),
  purchaseUnit: text('purchase_unit').notNull().$type<UnitCode>().references(() => units.code),
  purchaseQuantityBase: integer('purchase_quantity_base').notNull(),
  purchaseCostCentavos: integer('purchase_cost_centavos').notNull(),
  lowStockThresholdBase: integer('low_stock_threshold_base'),
  filmType: text('film_type').$type<FilmType>(),
  rollWidthMm: integer('roll_width_mm'),
  vltBasisPoints: integer('vlt_basis_points'),
  warrantyMonths: integer('warranty_months'),
}, (table) => [
  uniqueIndex('materials_code_idx').on(table.code),
  index('materials_category_idx').on(table.categoryId),
  index('materials_supplier_idx').on(table.supplierId),
  check('materials_kind_check', sql`${table.kind} IN ('film', 'supply', 'equipment')`),
  check('materials_stock_unit_check', sql`${table.stockUnit} IN ('mm', 'ml', 'piece')`),
  check('materials_purchase_values_check', sql`
    typeof(${table.purchaseQuantityBase}) = 'integer' AND ${table.purchaseQuantityBase} BETWEEN 1 AND 1000000000
    AND typeof(${table.purchaseCostCentavos}) = 'integer' AND ${table.purchaseCostCentavos} BETWEEN 0 AND 9000000000
    AND (${table.lowStockThresholdBase} IS NULL OR (
      typeof(${table.lowStockThresholdBase}) = 'integer' AND ${table.lowStockThresholdBase} BETWEEN 0 AND 1000000000
    ))`),
  check('materials_film_values_check', sql`
    (${table.kind} = 'film' AND ${table.stockUnit} = 'mm' AND ${table.purchaseUnit} = 'roll'
      AND ${table.filmType} IS NOT NULL AND ${table.filmType} IN
        ('dyed', 'carbon', 'metallic', 'ceramic', 'nanoCeramic', 'security', 'clearHeatRejection')
      AND typeof(${table.rollWidthMm}) = 'integer' AND ${table.rollWidthMm} BETWEEN 1 AND 10000
      AND ${table.purchaseQuantityBase} <= 1000000
      AND typeof(${table.vltBasisPoints}) = 'integer' AND ${table.vltBasisPoints} BETWEEN 0 AND 10000
      AND (${table.warrantyMonths} IS NULL OR (
        typeof(${table.warrantyMonths}) = 'integer' AND ${table.warrantyMonths} BETWEEN 0 AND 600
      )))
    OR (${table.kind} != 'film' AND ${table.filmType} IS NULL AND ${table.rollWidthMm} IS NULL
      AND ${table.vltBasisPoints} IS NULL AND ${table.warrantyMonths} IS NULL)`),
  check('materials_equipment_packing_check', sql`
    ${table.kind} != 'equipment' OR (${table.stockUnit} = 'piece' AND ${table.purchaseUnit} IN ('piece', 'pack'))`),
  check('materials_supply_packing_check', sql`
    ${table.kind} != 'supply'
    OR (${table.stockUnit} = 'mm' AND ${table.purchaseUnit} IN ('mm', 'm', 'roll', 'pack'))
    OR (${table.stockUnit} = 'ml' AND ${table.purchaseUnit} IN ('ml', 'l', 'pack'))
    OR (${table.stockUnit} = 'piece' AND ${table.purchaseUnit} IN ('piece', 'roll', 'pack'))`),
]);
