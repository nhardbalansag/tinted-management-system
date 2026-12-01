import { and, eq, isNull } from 'drizzle-orm';
import { afterEstimatedDraw, calculateFilmPlan } from '@tint/calculation-engine';
import type { CalculatorStock, JobStockOption, JobUsageInput, QuotationSnapshot, ReservationRelease } from '@tint/shared-types';
import { getCalculatorStock } from '../calculator/stock.js';
import type { DatabaseConnection } from '../database/connection.js';
import { jobCutPlans } from '../database/cnc-schema.js';
import { stockReservations } from '../database/jobs-schema.js';
import { buildCutPlan } from './cut-plan-data.js';
import type { CutPlanJob } from './cut-plan-data.js';

type Db = DatabaseConnection['db'];
type Transaction = Parameters<Parameters<Db['transaction']>[0]>[0];

export const stockKey = (kind: JobStockOption['kind'], id: number) => kind + ':' + id;

export function jobStockOptions(stock: CalculatorStock): JobStockOption[] {
  const films = new Map(stock.films.map((row) => [row.id, row]));
  const supplies = new Map(stock.supplies.map((row) => [row.id, row]));
  return [
    ...stock.rolls.map((row): JobStockOption => ({
      kind: 'roll', id: row.id, materialName: films.get(row.materialId)?.name ?? 'Film', materialCode: films.get(row.materialId)?.code ?? '',
      stockUnit: 'mm', availableBase: row.availableBase, widthMm: row.widthMm, lengthMm: row.availableBase,
    })),
    ...stock.remnants.map((row): JobStockOption => ({
      kind: 'remnant', id: row.id, materialName: films.get(row.materialId)?.name ?? 'Film', materialCode: films.get(row.materialId)?.code ?? '',
      stockUnit: 'piece', availableBase: 1, widthMm: row.widthMm, lengthMm: row.lengthMm,
    })),
    ...stock.supplyLots.map((row): JobStockOption => ({
      kind: 'supply', id: row.id, materialName: supplies.get(row.materialId)?.name ?? 'Supply', materialCode: supplies.get(row.materialId)?.code ?? '',
      stockUnit: supplies.get(row.materialId)?.stockUnit ?? 'piece', availableBase: row.availableBase, widthMm: null, lengthMm: null,
    })),
  ];
}

export function planJobStock(snapshot: QuotationSnapshot, initialStock: CalculatorStock) {
  const frozen = new Map(snapshot.lines.flatMap(({ materials }) => materials.map((item) => [item.id, item])));
  let stock: CalculatorStock = {
    ...initialStock,
    films: [...frozen.values()].flatMap((item) => item.rollWidthMm === null ? [] : [{
      id: item.id, code: item.code, name: item.name, widthMm: item.rollWidthMm,
      lengthMm: item.purchaseQuantityBase, costCentavos: item.purchaseCostCentavos,
    }]),
    supplies: [...frozen.values()].flatMap((item) => item.rollWidthMm !== null ? [] : [{
      id: item.id, code: item.code, name: item.name, stockUnit: item.stockUnit,
      quantityBase: item.purchaseQuantityBase, costCentavos: item.purchaseCostCentavos,
    }]),
  };

  return snapshot.lines.map((line) => {
    const plan = calculateFilmPlan({
      mode: 'template', windows: line.windows.map((window, sourceIndex) => ({ ...window, sourceIndex })),
      supplies: line.service.consumables, wasteBasisPoints: line.service.wasteBasisPoints,
      minOffcutEdgeMm: 100, useRemnants: true,
    }, stock);
    stock = afterEstimatedDraw(stock, plan);
    return plan;
  });
}

export function reserveJobStock(tx: Transaction, job: CutPlanJob, snapshot: QuotationSnapshot, now: number) {
  const stock = getCalculatorStock(tx);
  const options = new Map(jobStockOptions(stock).map((row) => [stockKey(row.kind, row.id), row]));
  const calculations = planJobStock(snapshot, stock);
  const wanted = new Map<string, number>();
  const shortages: string[] = [];
  const add = (key: string, quantityBase: number) => wanted.set(key, (wanted.get(key) ?? 0) + quantityBase);

  for (const [index, plan] of calculations.entries()) {
    const line = snapshot.lines[index]!;

    for (const film of plan.films) {
      for (const placement of film.plans) {
        add(stockKey(placement.type, placement.id), placement.type === 'remnant' ? 1 : placement.drawLengthMm);
      }
      if (film.unplaced.length) shortages.push(line.service.name + ' · ' + film.name + ' · ' + film.unplaced.length + ' unplaced cuts');
    }
    for (const supply of plan.supplies) {
      for (const lot of supply.lots) add(stockKey('supply', lot.id), lot.quantityBase);
      if (supply.stockCostCentavos === null) {
        const missing = supply.quantityBase - supply.lots.reduce((sum, lot) => sum + lot.quantityBase, 0);
        shortages.push(line.service.name + ' · ' + supply.name + ' · short by ' + missing + ' ' + supply.stockUnit);
      }
    }
  }

  const reservations: (typeof stockReservations.$inferInsert)[] = [];
  for (const [key, quantityBase] of wanted) {
    const option = options.get(key);
    if (!option) throw new Error('The stock estimate returned an unknown reservation target.');
    reservations.push({
      jobId: job.id, lotId: option.kind === 'remnant' ? null : option.id, remnantId: option.kind === 'remnant' ? option.id : null,
      materialName: option.materialName, stockUnit: option.stockUnit, quantityBase, reservedAt: now,
    });
  }
  for (let start = 0; start < reservations.length; start += 100) {
    tx.insert(stockReservations).values(reservations.slice(start, start + 100)).run();
  }
  const cutPlan = buildCutPlan(job, snapshot, calculations, now);
  if (cutPlan) tx.insert(jobCutPlans).values({ jobId: job.id, planRevision: job.revision, snapshot: cutPlan }).run();
  return shortages;
}

export function closeJobReservations(tx: Transaction, jobId: number, releaseReason: ReservationRelease, now: number,
  actual: JobUsageInput[] = []) {
  const key = (kind: JobUsageInput['kind'], id: number) => (kind === 'remnant' ? 'remnant:' : 'lot:') + id;
  const consumed = new Map(actual.map((row) => [key(row.kind, row.id), row.kind === 'remnant' ? 1 : row.quantityBase]));
  const condition = and(eq(stockReservations.jobId, jobId), isNull(stockReservations.releasedAt));
  const rows = tx.select().from(stockReservations).where(condition).all();
  for (const row of rows) {
    const quantity = row.lotId === null ? consumed.get('remnant:' + row.remnantId) : consumed.get('lot:' + row.lotId);
    tx.update(stockReservations).set({
      releasedAt: Math.max(now, row.reservedAt), releaseReason, usedBase: Math.min(row.quantityBase, quantity ?? 0),
    }).where(eq(stockReservations.id, row.id)).run();
  }
}
