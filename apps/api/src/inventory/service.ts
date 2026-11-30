import { createHash } from 'node:crypto';
import { and, desc, eq, isNull, ne, notExists } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { allocateStockCost } from '@tint/calculation-engine';
import { materialLimits } from '@tint/shared-types';
import type { InventoryReverseInput, ReceiptInput, StockMovementInput } from '@tint/shared-types';
import type { DatabaseConnection } from '../database/connection.js';
import {
  filmRemnants, inventoryLots, inventoryOperations, purchaseItems, purchases, stockMovements,
} from '../database/inventory-schema.js';
import { materials, suppliers } from '../database/materials-schema.js';
import { jobMaterialUsage } from '../database/jobs-schema.js';
import { isRemnantReserved, reservedLotQuantity } from './reservations.js';

type Db = DatabaseConnection['db'];
type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0];
type NewMovement = Omit<typeof stockMovements.$inferInsert, 'id' | 'createdAt'>;

export class InventoryError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) {
    super(message);
  }
}

export function recordOperation<T extends {requestId: string}>(
  db: Db, name: string, input: T, write: (tx: Transaction) => number,
) {
  const digest = createHash('sha256').update(JSON.stringify([name, input])).digest('hex');
  return db.transaction((tx) => {
    const existing = tx.select().from(inventoryOperations).where(eq(inventoryOperations.id, input.requestId)).get();
    if (existing) {
      if (existing.digest !== digest) throw new InventoryError(409, 'This request was already used with different details.');
      return { id: existing.resultId, replayed: true };
    }
    const resultId = write(tx);
    tx.insert(inventoryOperations).values({ id: input.requestId, digest, resultId }).run();
    return { id: resultId, replayed: false };
  }, { behavior: 'immediate' });
}

function recordMovement(tx: Transaction, movement: NewMovement) {
  return tx.insert(stockMovements).values({ ...movement, createdAt: Date.now() })
    .returning({ id: stockMovements.id }).get().id;
}

export function recordReceipt(db: Db, input: ReceiptInput) {
  return recordOperation(db, 'receipt', input, (tx) => {
    if (input.supplierId !== null && !tx.select({ id: suppliers.id }).from(suppliers)
      .where(eq(suppliers.id, input.supplierId)).get()) {
      throw new InventoryError(400, 'Choose an existing supplier.');
    }

    const { source, supplierId, receivedOn, reference, note } = input;
    const receipt = tx.insert(purchases).values({ source, supplierId, receivedOn, reference, note, createdAt: Date.now() })
      .returning({ id: purchases.id }).get();

    for (const [index, line] of input.lines.entries()) {
      const material = tx.select({ kind: materials.kind }).from(materials).where(eq(materials.id, line.materialId)).get();
      if (!material) throw new InventoryError(400, 'Choose an existing material on line ' + (index + 1) + '.');
      const film = material.kind === 'film';
      if (film ? line.widthMm === null || line.quantityBase > materialLimits.rollLengthMm
        : line.widthMm !== null || line.rollCount !== 1) {
        throw new InventoryError(400, 'Check the roll dimensions and quantities on line ' + (index + 1) + '.');
      }

      const item = tx.insert(purchaseItems).values({ ...line, receiptId: receipt.id })
        .returning({ id: purchaseItems.id }).get();
      let allocated = 0;
      for (let roll = 1; roll <= line.rollCount; roll += 1) {
        const next = allocateStockCost(line.costCentavos, roll, line.rollCount);
        const cost = next - allocated;
        allocated = next;
        const lot = tx.insert(inventoryLots).values({
          purchaseItemId: item.id,
          quantityBase: line.quantityBase,
          originalQuantityBase: line.quantityBase,
          originalCostCentavos: cost,
        }).returning({ id: inventoryLots.id }).get();

        recordMovement(tx, {
          kind: source === 'purchase' ? 'received' : source,
          lotId: lot.id, quantityDelta: line.quantityBase, valueDeltaCentavos: cost, note,
        });
      }
    }

    return receipt.id;
  });
}

function getLot(tx: Transaction, id: number) {
  const result = tx.select({ lot: inventoryLots, widthMm: purchaseItems.widthMm, source: purchases.source, kind: materials.kind })
    .from(inventoryLots).innerJoin(purchaseItems, eq(inventoryLots.purchaseItemId, purchaseItems.id))
    .innerJoin(purchases, eq(purchaseItems.receiptId, purchases.id))
    .innerJoin(materials, eq(purchaseItems.materialId, materials.id))
    .where(eq(inventoryLots.id, id)).get();
  if (!result) throw new InventoryError(404, 'The lot or roll was not found.');
  return result;
}

export function applyOutgoing(tx: Transaction, input: Omit<StockMovementInput, 'requestId'>) {
  const { reason, note } = input;
  if (input.remnantId !== null) {
    const remnant = tx.select().from(filmRemnants).where(eq(filmRemnants.id, input.remnantId)).get();
    if (!remnant) throw new InventoryError(404, 'The remnant was not found.');
    if (!remnant.available) throw new InventoryError(409, 'This remnant is already out of stock.');
    if (isRemnantReserved(tx, remnant.id)) throw new InventoryError(409, 'This remnant is reserved for a job order.');
    tx.update(filmRemnants).set({ available: false }).where(eq(filmRemnants.id, remnant.id)).run();
    return recordMovement(tx, {
      kind: reason, lotId: remnant.lotId, remnantId: remnant.id,
      quantityDelta: 0, valueDeltaCentavos: -remnant.costCentavos, note,
    });
  }

  const quantity = input.quantityBase;
  if (input.lotId === null || quantity === null) throw new InventoryError(400, 'Choose a lot and quantity.');
  const { lot, widthMm, source, kind } = getLot(tx, input.lotId);
  if (kind === 'equipment' && reason === 'used') {
    throw new InventoryError(400, 'Use of reusable equipment does not remove it from stock.');
  }
  if (quantity > lot.quantityBase) throw new InventoryError(409, 'The quantity exceeds the stock remaining in this lot.');
  if (reason === 'returned' && source !== 'purchase') {
    throw new InventoryError(400, 'Supplier returns apply to purchased stock.');
  }
  const remaining = lot.quantityBase - quantity;
  if (remaining < reservedLotQuantity(tx, lot.id)) {
    throw new InventoryError(409, 'This change would use stock reserved for a job order.');
  }
  const removedCost = allocateStockCost(lot.originalCostCentavos, lot.quantityBase, lot.originalQuantityBase)
    - allocateStockCost(lot.originalCostCentavos, remaining, lot.originalQuantityBase);

  tx.update(inventoryLots).set({ quantityBase: remaining }).where(eq(inventoryLots.id, lot.id)).run();
  const movement = recordMovement(tx, {
    kind: reason, lotId: lot.id, quantityDelta: -quantity, valueDeltaCentavos: -removedCost, note,
  });

  if (input.remnant) {
    const { widthMm: remnantWidth, lengthMm } = input.remnant;
    if (widthMm === null || remnantWidth > widthMm || lengthMm > quantity) {
      throw new InventoryError(400, 'The remnant must fit within the removed section of the roll.');
    }

    const cost = allocateStockCost(removedCost, remnantWidth * lengthMm, widthMm * quantity);
    const remnant = tx.insert(filmRemnants).values({
      lotId: lot.id, sourceMovementId: movement, widthMm: remnantWidth, lengthMm, costCentavos: cost, available: true,
    }).returning({ id: filmRemnants.id }).get();
    recordMovement(tx, {
      kind: 'remnantAdded', lotId: lot.id, remnantId: remnant.id,
      quantityDelta: 0, valueDeltaCentavos: cost, note,
    });
  }

  return movement;
}

export function recordOutgoing(db: Db, input: StockMovementInput) {
  return recordOperation(db, 'movement', input, (tx) => applyOutgoing(tx, input));
}

export function applyStockReversal(tx: Transaction, input: Omit<InventoryReverseInput, 'requestId'>, jobReversal = false) {
  const original = tx.select().from(stockMovements).where(eq(stockMovements.id, input.movementId)).get();
  if (!original) throw new InventoryError(404, 'The stock movement was not found.');
  if (!jobReversal && tx.select({ id: jobMaterialUsage.movementId }).from(jobMaterialUsage)
    .where(eq(jobMaterialUsage.movementId, original.id)).get()) {
    throw new InventoryError(409, 'Reverse this completion from its job order.');
  }
  if (original.kind === 'reversal' || original.kind === 'remnantAdded') {
    throw new InventoryError(400, 'Reverse the originating lot movement for a saved remnant.');
  }

  const reversal = alias(stockMovements, 'reversal');
  const latest = tx.select({ id: stockMovements.id }).from(stockMovements).where(and(
    eq(stockMovements.lotId, original.lotId),
    original.remnantId === null ? isNull(stockMovements.remnantId) : eq(stockMovements.remnantId, original.remnantId),
    ne(stockMovements.kind, 'reversal'),
    notExists(tx.select({ id: reversal.id }).from(reversal).where(eq(reversal.reversalOfId, stockMovements.id))),
  )).orderBy(desc(stockMovements.id)).limit(1).get();

  if (latest?.id !== original.id) throw new InventoryError(409, 'Reverse the latest unreversed movement for this stock item first.');

  if (original.remnantId !== null) {
    tx.update(filmRemnants).set({ available: true }).where(eq(filmRemnants.id, original.remnantId)).run();
  } else {
    const { lot } = getLot(tx, original.lotId);
    const restoreTo = lot.quantityBase - original.quantityDelta;
    if (restoreTo < 0 || restoreTo > lot.originalQuantityBase) {
      throw new InventoryError(409, 'This reversal would put the lot balance outside its original quantity.');
    }
    if (restoreTo < reservedLotQuantity(tx, lot.id)) {
      throw new InventoryError(409, 'This reversal would remove stock reserved for a job order.');
    }
    const remnant = tx.select().from(filmRemnants).where(eq(filmRemnants.sourceMovementId, original.id)).get();
    if (remnant) {
      if (!remnant.available) {
        throw new InventoryError(409, 'Restore the saved remnant before reversing the original cut.');
      }
      if (isRemnantReserved(tx, remnant.id)) throw new InventoryError(409, 'The saved remnant is reserved for a job order.');
      const saved = tx.select({ id: stockMovements.id }).from(stockMovements)
        .where(and(eq(stockMovements.remnantId, remnant.id), eq(stockMovements.kind, 'remnantAdded'))).get();
      if (!saved) throw new Error('Missing remnant movement.');
      tx.update(filmRemnants).set({ available: false }).where(eq(filmRemnants.id, remnant.id)).run();
      recordMovement(tx, {
        kind: 'reversal', lotId: lot.id, remnantId: remnant.id, reversalOfId: saved.id,
        quantityDelta: 0, valueDeltaCentavos: -remnant.costCentavos, note: input.note,
      });
    }

    tx.update(inventoryLots).set({ quantityBase: restoreTo }).where(eq(inventoryLots.id, lot.id)).run();
  }

  return recordMovement(tx, {
    kind: 'reversal', lotId: original.lotId, remnantId: original.remnantId, reversalOfId: original.id,
    quantityDelta: -original.quantityDelta, valueDeltaCentavos: -original.valueDeltaCentavos, note: input.note,
  });
}

export function reverseMovement(db: Db, input: InventoryReverseInput) {
  return recordOperation(db, 'reverse', input, (tx) => applyStockReversal(tx, input));
}
