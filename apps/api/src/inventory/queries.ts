import { and, asc, count, desc, eq, exists, gt, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import type {
  InventoryLot, InventoryMovement, InventoryOptions, InventoryReceipt, InventoryReceiptDetail,
  InventoryRemnant, InventorySummary, StockBalance,
} from '@tint/shared-types';
import type { inventoryQuerySchema } from '@tint/validation';
import type { z } from 'zod';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { filmRemnants, inventoryLots, purchaseItems, purchases, stockMovements } from '../database/inventory-schema.js';
import { materials, suppliers } from '../database/materials-schema.js';
import { jobMaterialUsage, stockReservations } from '../database/jobs-schema.js';

type Db = DatabaseConnection['db'];
type Query = z.infer<typeof inventoryQuerySchema>;

const stockValue = sql<number>`
  (${inventoryLots.originalCostCentavos} * ${inventoryLots.quantityBase} + ${inventoryLots.originalQuantityBase} / 2)
  / ${inventoryLots.originalQuantityBase}
`;

function page<T>(items: T[], total: number, query: Query) {
  return { items, total, page: query.page, pageSize: query.pageSize };
}

export function inventoryOptions(db: Db): InventoryOptions {
  return {
    materials: db.select({
      id: materials.id, name: materials.name, code: materials.code, kind: materials.kind, stockUnit: materials.stockUnit,
      purchaseQuantityBase: materials.purchaseQuantityBase, purchaseCostCentavos: materials.purchaseCostCentavos,
      rollWidthMm: materials.rollWidthMm, supplierId: materials.supplierId,
    }).from(materials).orderBy(asc(materials.name), asc(materials.id)).all(),
    suppliers: db.select({ id: suppliers.id, name: suppliers.name }).from(suppliers)
      .orderBy(asc(suppliers.name), asc(suppliers.id)).all(),
  };
}

function balances(db: Db): StockBalance[] {
  const lots = db.select({
    materialId: purchaseItems.materialId,
    quantity: sql<number>`sum(${inventoryLots.quantityBase})`.as('lot_quantity'),
    rolls: sql<number>`sum(case when ${purchaseItems.widthMm} is null then 0 else 1 end)`.as('roll_count'),
    value: sql<number>`sum(${stockValue})`.as('lot_value'),
  }).from(inventoryLots).innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .where(gt(inventoryLots.quantityBase, 0)).groupBy(purchaseItems.materialId).as('lot_totals');

  const remnants = db.select({
    materialId: purchaseItems.materialId,
    pieces: count().as('remnant_count'),
    area: sql<number>`sum(${filmRemnants.widthMm} * ${filmRemnants.lengthMm})`.as('remnant_area'),
    value: sql<number>`sum(${filmRemnants.costCentavos})`.as('remnant_value'),
  }).from(filmRemnants).innerJoin(inventoryLots, eq(inventoryLots.id, filmRemnants.lotId))
    .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .where(eq(filmRemnants.available, true)).groupBy(purchaseItems.materialId).as('remnant_totals');

  const reservationLots = alias(inventoryLots, 'reservation_lots');
  const reservationRemnant = alias(filmRemnants, 'reservation_remnant');
  const reserved = db.select({
    materialId: purchaseItems.materialId,
    quantity: sql<number>`sum(case when ${stockReservations.lotId} is not null then ${stockReservations.quantityBase} else 0 end)`.as('reserved_quantity'),
    remnants: sql<number>`count(${stockReservations.remnantId})`.as('reserved_remnants'),
  }).from(stockReservations).leftJoin(reservationRemnant, eq(reservationRemnant.id, stockReservations.remnantId))
    .innerJoin(reservationLots, eq(reservationLots.id, sql`coalesce(${stockReservations.lotId}, ${reservationRemnant.lotId})`))
    .innerJoin(purchaseItems, eq(purchaseItems.id, reservationLots.purchaseItemId))
    .where(isNull(stockReservations.releasedAt)).groupBy(purchaseItems.materialId).as('reserved_totals');

  return db.select({
    id: materials.id,
    code: materials.code,
    name: materials.name,
    kind: materials.kind,
    stockUnit: materials.stockUnit,
    threshold: materials.lowStockThresholdBase,
    quantityBase: sql<number>`coalesce(${lots.quantity}, 0)`,
    reservedBase: sql<number>`coalesce(${reserved.quantity}, 0)`,
    reservedRemnants: sql<number>`coalesce(${reserved.remnants}, 0)`,
    activeRolls: sql<number>`coalesce(${lots.rolls}, 0)`,
    activeRemnants: sql<number>`coalesce(${remnants.pieces}, 0)`,
    remnantAreaMm2: sql<number>`coalesce(${remnants.area}, 0)`,
    valueCentavos: sql<number>`coalesce(${lots.value}, 0) + coalesce(${remnants.value}, 0)`,
  }).from(materials).leftJoin(lots, eq(lots.materialId, materials.id))
    .leftJoin(remnants, eq(remnants.materialId, materials.id))
    .leftJoin(reserved, eq(reserved.materialId, materials.id))
    .orderBy(sql`lower(${materials.name})`, asc(materials.id)).all()
    .map((row) => ({ ...row, low: row.threshold !== null && row.quantityBase <= row.threshold }));
}

export function inventorySummary(db: Db): InventorySummary {
  const rows = balances(db);
  const alerts = rows.filter(({ low }) => low);
  return {
    valueCentavos: rows.reduce((value, row) => value + row.valueCentavos, 0),
    activeRolls: rows.reduce((value, row) => value + row.activeRolls, 0),
    activeRemnants: rows.reduce((value, row) => value + row.activeRemnants, 0),
    lowCount: alerts.length,
    alerts: alerts.slice(0, 5),
  };
}

export function listStock(db: Db, query: Query) {
  const term = query.q.toLowerCase();
  const rows = balances(db).filter((row) =>
    (query.filter !== 'low' || row.low)
    && (row.name.toLowerCase().includes(term) || row.code.toLowerCase().includes(term)));
  return page(rows.slice(offset(query), offset(query) + query.pageSize), rows.length, query);
}

export function listLots(db: Db, query: Query) {
  const where = and(
    search(query.q, materials.name, materials.code, sql`cast(${inventoryLots.id} as text)`),
    query.filter === 'active' ? gt(inventoryLots.quantityBase, 0) : undefined,
    query.filter === 'finished' ? eq(inventoryLots.quantityBase, 0) : undefined,
  );
  const selection = {
    id: inventoryLots.id,
    receiptId: purchases.id,
    source: purchases.source,
    receivedOn: purchases.receivedOn,
    materialName: materials.name,
    materialCode: materials.code,
    kind: materials.kind,
    stockUnit: materials.stockUnit,
    widthMm: purchaseItems.widthMm,
    originalQuantityBase: inventoryLots.originalQuantityBase,
    quantityBase: inventoryLots.quantityBase,
    reservedBase: sql<number>`(select coalesce(sum(${stockReservations.quantityBase}), 0) from ${stockReservations}
      where ${stockReservations.lotId} = ${inventoryLots.id} and ${stockReservations.releasedAt} is null)`,
    originalCostCentavos: inventoryLots.originalCostCentavos,
    valueCentavos: stockValue,
  };
  const rows = db.select(selection).from(inventoryLots)
    .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .innerJoin(materials, eq(materials.id, purchaseItems.materialId))
    .innerJoin(purchases, eq(purchases.id, purchaseItems.receiptId))
    .where(where).orderBy(desc(inventoryLots.id)).limit(query.pageSize).offset(offset(query)).all() satisfies InventoryLot[];
  const total = db.select({ total: count() }).from(inventoryLots)
    .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .innerJoin(materials, eq(materials.id, purchaseItems.materialId)).where(where).get()?.total ?? 0;
  return page(rows, total, query);
}

export function listRemnants(db: Db, query: Query) {
  const where = and(
    search(query.q, materials.name, materials.code, sql`cast(${filmRemnants.id} as text)`),
    query.filter === 'active' ? eq(filmRemnants.available, true) : undefined,
    query.filter === 'finished' ? eq(filmRemnants.available, false) : undefined,
  );
  const rows = db.select({
    id: filmRemnants.id,
    lotId: filmRemnants.lotId,
    materialName: materials.name,
    materialCode: materials.code,
    widthMm: filmRemnants.widthMm,
    lengthMm: filmRemnants.lengthMm,
    costCentavos: filmRemnants.costCentavos,
    available: filmRemnants.available,
    reserved: exists(db.select({ id: stockReservations.id }).from(stockReservations)
      .where(and(eq(stockReservations.remnantId, filmRemnants.id), isNull(stockReservations.releasedAt)))).mapWith(Boolean),
  }).from(filmRemnants)
    .innerJoin(inventoryLots, eq(inventoryLots.id, filmRemnants.lotId))
    .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .innerJoin(materials, eq(materials.id, purchaseItems.materialId))
    .where(where).orderBy(desc(filmRemnants.id)).limit(query.pageSize).offset(offset(query)).all() satisfies InventoryRemnant[];
  const total = db.select({ total: count() }).from(filmRemnants)
    .innerJoin(inventoryLots, eq(inventoryLots.id, filmRemnants.lotId))
    .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .innerJoin(materials, eq(materials.id, purchaseItems.materialId)).where(where).get()?.total ?? 0;
  return page(rows, total, query);
}

const receiptSelection = {
  id: purchases.id,
  source: purchases.source,
  supplierName: suppliers.name,
  receivedOn: purchases.receivedOn,
  reference: purchases.reference,
  note: purchases.note,
  lineCount: sql<number>`(select count(*) from ${purchaseItems} where ${purchaseItems.receiptId} = ${purchases.id})`,
  totalCentavos: sql<number>`(select coalesce(sum(${purchaseItems.costCentavos}), 0) from ${purchaseItems}
    where ${purchaseItems.receiptId} = ${purchases.id})`,
};

export function listReceipts(db: Db, query: Query) {
  const where = search(query.q, purchases.reference, suppliers.name, sql`cast(${purchases.id} as text)`);
  const rows = db.select(receiptSelection).from(purchases).leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
    .where(where).orderBy(desc(purchases.receivedOn), desc(purchases.id))
    .limit(query.pageSize).offset(offset(query)).all() satisfies InventoryReceipt[];
  const total = db.select({ total: count() }).from(purchases).leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
    .where(where).get()?.total ?? 0;
  return page(rows, total, query);
}

export function receiptDetail(db: Db, id: number): InventoryReceiptDetail | undefined {
  const receipt = db.select(receiptSelection).from(purchases).leftJoin(suppliers, eq(suppliers.id, purchases.supplierId))
    .where(eq(purchases.id, id)).get();
  if (!receipt) return undefined;
  const lines = db.select({
    id: purchaseItems.id, materialName: materials.name, materialCode: materials.code, stockUnit: materials.stockUnit,
    quantityBase: purchaseItems.quantityBase, rollCount: purchaseItems.rollCount,
    widthMm: purchaseItems.widthMm, costCentavos: purchaseItems.costCentavos,
  }).from(purchaseItems).innerJoin(materials, eq(materials.id, purchaseItems.materialId))
    .where(eq(purchaseItems.receiptId, id)).orderBy(asc(purchaseItems.id)).all();
  return { ...receipt, lines };
}

export function listMovements(db: Db, query: Query) {
  const where = search(query.q, materials.name, materials.code, stockMovements.note);
  const reversedBy = alias(stockMovements, 'reversed_by');
  const isReversed = exists(db.select({ id: reversedBy.id }).from(reversedBy)
    .where(eq(reversedBy.reversalOfId, stockMovements.id)));
  const rows = db.select({
    id: stockMovements.id, kind: stockMovements.kind, materialName: materials.name, materialCode: materials.code,
    stockUnit: materials.stockUnit, lotId: stockMovements.lotId, remnantId: stockMovements.remnantId,
    quantityDelta: stockMovements.quantityDelta, valueDeltaCentavos: stockMovements.valueDeltaCentavos,
    reversalOfId: stockMovements.reversalOfId, reversed: isReversed.mapWith(Boolean), jobId: jobMaterialUsage.jobId,
    createdAt: stockMovements.createdAt, note: stockMovements.note,
  }).from(stockMovements)
    .leftJoin(jobMaterialUsage, eq(jobMaterialUsage.movementId, sql`coalesce(${stockMovements.reversalOfId}, ${stockMovements.id})`))
    .innerJoin(inventoryLots, eq(inventoryLots.id, stockMovements.lotId))
    .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .innerJoin(materials, eq(materials.id, purchaseItems.materialId))
    .where(where).orderBy(desc(stockMovements.id)).limit(query.pageSize).offset(offset(query)).all() satisfies InventoryMovement[];
  const total = db.select({ total: count() }).from(stockMovements)
    .innerJoin(inventoryLots, eq(inventoryLots.id, stockMovements.lotId))
    .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .innerJoin(materials, eq(materials.id, purchaseItems.materialId)).where(where).get()?.total ?? 0;
  return page(rows, total, query);
}
