import { and, asc, eq, gt, or } from 'drizzle-orm';
import type { CalculatorStock } from '@tint/shared-types';
import type { DatabaseConnection } from '../database/connection.js';
import { filmRemnants, inventoryLots, purchaseItems, purchases } from '../database/inventory-schema.js';
import { materials } from '../database/materials-schema.js';

export function getCalculatorStock(db: DatabaseConnection['db']): CalculatorStock {
  return db.transaction((tx) => {
    const entries = tx.select({
      id: materials.id, name: materials.name, code: materials.code, kind: materials.kind, stockUnit: materials.stockUnit,
      widthMm: materials.rollWidthMm, quantityBase: materials.purchaseQuantityBase, costCentavos: materials.purchaseCostCentavos,
    }).from(materials).where(or(eq(materials.kind, 'film'), eq(materials.kind, 'supply')))
      .orderBy(asc(materials.name), asc(materials.id)).all();

    const lots = tx.select({
      id: inventoryLots.id, materialId: purchaseItems.materialId, kind: materials.kind, widthMm: purchaseItems.widthMm,
      receivedOn: purchases.receivedOn, availableBase: inventoryLots.quantityBase, originalBase: inventoryLots.originalQuantityBase,
      originalCostCentavos: inventoryLots.originalCostCentavos,
    }).from(inventoryLots).innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
      .innerJoin(purchases, eq(purchases.id, purchaseItems.receiptId))
      .innerJoin(materials, eq(materials.id, purchaseItems.materialId))
      .where(and(gt(inventoryLots.quantityBase, 0), or(eq(materials.kind, 'film'), eq(materials.kind, 'supply'))))
      .orderBy(asc(inventoryLots.id)).all();

    const remnants = tx.select({
      id: filmRemnants.id, materialId: purchaseItems.materialId, widthMm: filmRemnants.widthMm,
      lengthMm: filmRemnants.lengthMm, costCentavos: filmRemnants.costCentavos,
    }).from(filmRemnants).innerJoin(inventoryLots, eq(inventoryLots.id, filmRemnants.lotId))
      .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
      .where(eq(filmRemnants.available, true)).orderBy(asc(filmRemnants.id)).all();

    return {
      films: entries.flatMap(({ kind, widthMm, quantityBase, id, code, name, costCentavos }) =>
        kind === 'film' && widthMm !== null ? [{ id, code, name, widthMm, lengthMm: quantityBase, costCentavos }] : []),
      supplies: entries.flatMap(({ kind, id, code, name, stockUnit, quantityBase, costCentavos }) =>
        kind === 'supply' ? [{ id, code, name, stockUnit, quantityBase, costCentavos }] : []),
      rolls: lots.flatMap(({ kind, widthMm, ...lot }) =>
        kind === 'film' && widthMm !== null ? [{ ...lot, widthMm }] : []),
      supplyLots: lots.flatMap(({ kind, id, materialId, receivedOn, availableBase, originalBase, originalCostCentavos }) =>
        kind === 'supply' ? [{ id, materialId, receivedOn, availableBase, originalBase, originalCostCentavos }] : []),
      remnants,
    };
  });
}
