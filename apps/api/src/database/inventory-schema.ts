import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import type { MovementKind, ReceiptSource } from '@tint/shared-types';
import { materials, suppliers } from './materials-schema.js';

export const purchases = sqliteTable('purchases', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  source: text('source').notNull().$type<ReceiptSource>(),
  supplierId: integer('supplier_id').references(() => suppliers.id),
  receivedOn: text('received_on').notNull(),
  reference: text('reference').notNull(),
  note: text('note').notNull(),
  createdAt: integer('created_at').notNull(),
}, (row) => [
  index('purchases_supplier_idx').on(row.supplierId),
  index('purchases_received_idx').on(row.receivedOn),
  check('purchase_source_check', sql`${row.source} IN ('purchase', 'opening', 'countIncrease')`),
]);

export const purchaseItems = sqliteTable('purchase_items', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  receiptId: integer('receipt_id').notNull().references(() => purchases.id),
  materialId: integer('material_id').notNull().references(() => materials.id),
  quantityBase: integer('quantity_base').notNull(),
  rollCount: integer('roll_count').notNull(),
  widthMm: integer('width_mm'),
  costCentavos: integer('cost_centavos').notNull(),
}, (row) => [
  index('purchase_items_receipt_idx').on(row.receiptId),
  index('purchase_items_material_idx').on(row.materialId),
  check('purchase_item_values_check', sql`
    typeof(${row.quantityBase}) = 'integer' AND ${row.quantityBase} BETWEEN 1 AND 1000000000
    AND typeof(${row.costCentavos}) = 'integer' AND ${row.costCentavos} BETWEEN 0 AND 9000000000
    AND typeof(${row.rollCount}) = 'integer' AND ${row.rollCount} BETWEEN 1 AND 100
    AND (${row.widthMm} IS NOT NULL OR ${row.rollCount} = 1)
    AND (${row.widthMm} IS NULL OR (typeof(${row.widthMm}) = 'integer' AND ${row.widthMm} BETWEEN 1 AND 10000
      AND ${row.quantityBase} <= 1000000))`),
]);

export const inventoryLots = sqliteTable('inventory_lots', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  purchaseItemId: integer('purchase_item_id').notNull().references(() => purchaseItems.id),
  quantityBase: integer('quantity_base').notNull(),
  originalQuantityBase: integer('original_quantity_base').notNull(),
  originalCostCentavos: integer('original_cost_centavos').notNull(),
}, (row) => [
  index('inventory_lot_item_idx').on(row.purchaseItemId),
  check('inventory_lot_bounds_check', sql`
    typeof(${row.originalQuantityBase}) = 'integer' AND ${row.originalQuantityBase} BETWEEN 1 AND 1000000000
    AND typeof(${row.quantityBase}) = 'integer' AND ${row.quantityBase} BETWEEN 0 AND ${row.originalQuantityBase}
    AND typeof(${row.originalCostCentavos}) = 'integer' AND ${row.originalCostCentavos} BETWEEN 0 AND 9000000000`),
]);

export const filmRemnants = sqliteTable('film_remnants', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  lotId: integer('lot_id').notNull().references(() => inventoryLots.id),
  sourceMovementId: integer('source_movement_id').notNull().unique().references((): AnySQLiteColumn => stockMovements.id),
  widthMm: integer('width_mm').notNull(),
  lengthMm: integer('length_mm').notNull(),
  costCentavos: integer('cost_centavos').notNull(),
  available: integer('available', { mode: 'boolean' }).notNull(),
}, (row) => [
  index('film_remnant_lot_idx').on(row.lotId),
  check('film_remnant_values_check', sql`
    typeof(${row.widthMm}) = 'integer' AND ${row.widthMm} BETWEEN 1 AND 10000
    AND typeof(${row.lengthMm}) = 'integer' AND ${row.lengthMm} BETWEEN 1 AND 1000000
    AND typeof(${row.costCentavos}) = 'integer' AND ${row.costCentavos} BETWEEN 0 AND 9000000000
    AND ${row.available} IN (0, 1)`),
]);

export const stockMovements = sqliteTable('stock_movements', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  kind: text('kind').notNull().$type<MovementKind>(),
  lotId: integer('lot_id').notNull().references(() => inventoryLots.id),
  remnantId: integer('remnant_id').references(() => filmRemnants.id),
  reversalOfId: integer('reversal_of_id').unique().references((): AnySQLiteColumn => stockMovements.id),
  quantityDelta: integer('quantity_delta').notNull(),
  valueDeltaCentavos: integer('value_delta_centavos').notNull(),
  createdAt: integer('created_at').notNull(),
  note: text('note').notNull(),
}, (row) => [
  index('stock_movement_lot_idx').on(row.lotId, row.id),
  index('stock_movement_remnant_idx').on(row.remnantId),
  check('stock_movement_kind_check', sql`${row.kind} IN
    ('received', 'opening', 'countIncrease', 'used', 'damaged', 'waste', 'returned', 'countDecrease', 'remnantAdded', 'reversal')`),
  check('stock_movement_target_check', sql`
    ((${row.remnantId} IS NULL AND ${row.quantityDelta} != 0)
      OR (${row.remnantId} IS NOT NULL AND ${row.quantityDelta} = 0))
    AND ((${row.kind} = 'reversal' AND ${row.reversalOfId} IS NOT NULL)
      OR (${row.kind} != 'reversal' AND ${row.reversalOfId} IS NULL))`),
]);

export const inventoryOperations = sqliteTable('inventory_operations', {
  id: text('id').primaryKey().notNull(),
  digest: text('digest').notNull(),
  resultId: integer('result_id').notNull(),
});
