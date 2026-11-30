import { and, eq, isNull, ne, sql } from 'drizzle-orm';
import type { DatabaseConnection } from '../database/connection.js';
import { stockReservations } from '../database/jobs-schema.js';

type Reader = Pick<DatabaseConnection['db'], 'select'>;

export function reservedLotQuantity(db: Reader, lotId: number) {
  return db.select({ quantity: sql<number>`coalesce(sum(${stockReservations.quantityBase}), 0)` })
    .from(stockReservations).where(and(eq(stockReservations.lotId, lotId), isNull(stockReservations.releasedAt))).get()?.quantity ?? 0;
}

export function isRemnantReserved(db: Reader, remnantId: number) {
  return !!db.select({ id: stockReservations.id }).from(stockReservations)
    .where(and(eq(stockReservations.remnantId, remnantId), isNull(stockReservations.releasedAt))).get();
}

export function readReservedStock(db: Reader, exceptJobId?: number) {
  const rows = db.select({
    lotId: stockReservations.lotId, remnantId: stockReservations.remnantId, quantity: stockReservations.quantityBase,
  }).from(stockReservations).where(and(
    isNull(stockReservations.releasedAt), exceptJobId === undefined ? undefined : ne(stockReservations.jobId, exceptJobId),
  )).all();
  const lots = new Map<number, number>();
  const remnants = new Set<number>();
  for (const row of rows) {
    if (row.lotId !== null) lots.set(row.lotId, (lots.get(row.lotId) ?? 0) + row.quantity);
    if (row.remnantId !== null) remnants.add(row.remnantId);
  }
  return { lots, remnants };
}
