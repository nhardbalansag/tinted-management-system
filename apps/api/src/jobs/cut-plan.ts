import { and, desc, eq, isNull } from 'drizzle-orm';
import type { CalculatorStock, CutPlan, CutPlanSheet, EstimateLot } from '@tint/shared-types';
import { cutPlanSchema } from '@tint/validation';
import { getCalculatorStock } from '../calculator/stock.js';
import type { DatabaseConnection } from '../database/connection.js';
import { jobCutPlans } from '../database/cnc-schema.js';
import { stockReservations } from '../database/jobs-schema.js';
import { buildCutPlan } from './cut-plan-data.js';
import { planJobStock } from './plans.js';
import { assertOpenJob, jobSnapshot, JobError, readJob } from './service.js';

type Db = DatabaseConnection['db'];

function reservedFilmStock(db: Db, jobId: number) {
  const holds = db.select().from(stockReservations)
    .where(and(eq(stockReservations.jobId, jobId), isNull(stockReservations.releasedAt))).all();
  const byLot = new Map(holds.flatMap((hold) => hold.lotId === null ? [] : [[hold.lotId, hold.quantityBase] as const]));
  const byRemnant = new Set(holds.map(({ remnantId }) => remnantId));
  const current = getCalculatorStock(db, jobId);
  const restrict = <T extends EstimateLot>(lot: T): T[] => {
    const held = Math.min(byLot.get(lot.id) ?? 0, lot.availableBase);
    return held ? [{ ...lot, availableBase: held, physicalBase: lot.physicalBase ?? lot.availableBase }] : [];
  };
  const stock: CalculatorStock = {
    ...current,
    rolls: current.rolls.flatMap(restrict),
    remnants: current.remnants.filter(({ id }) => byRemnant.has(id)),
    supplyLots: current.supplyLots.flatMap(restrict),
  };
  const reservedAt = holds.reduce((latest, hold) => Math.max(latest, hold.reservedAt), 0);
  return { stock, reservedAt };
}

function validateStock(plan: CutPlan, stock: CalculatorStock) {
  const rolls = new Map(stock.rolls.map((roll) => [roll.id, roll]));
  const remnants = new Map(stock.remnants.map((remnant) => [remnant.id, remnant]));
  for (const sheet of plan.sheets) {
    const { kind, id, offsetAlongMm } = sheet.source;
    const roll = kind === 'roll' ? rolls.get(id) : undefined;
    const remnant = kind === 'remnant' ? remnants.get(id) : undefined;
    const source = roll ?? remnant;
    const available = roll?.availableBase ?? remnant?.lengthMm ?? 0;
    if (!source || source.materialId !== sheet.filmId || source.widthMm !== sheet.widthMm ||
      offsetAlongMm + sheet.lengthMm > available) {
      throw new JobError(409, 'The film reservations changed. Replan reservations to refresh the cut plan.');
    }
  }
}

export function getCutPlan(db: Db, jobId: number) {
  return db.transaction((tx) => {
    const job = readJob(tx, jobId);
    assertOpenJob(job);
    const saved = tx.select({ snapshot: jobCutPlans.snapshot }).from(jobCutPlans)
      .where(eq(jobCutPlans.jobId, jobId)).orderBy(desc(jobCutPlans.planRevision)).get();
    const { stock, reservedAt } = reservedFilmStock(tx, jobId);
    if (saved) {
      const plan = cutPlanSchema.parse(saved.snapshot);
      validateStock(plan, stock);
      return plan;
    }

    const snapshot = jobSnapshot(tx, job);
    if (!snapshot.lines.some(({ windows }) => windows.length)) return null;
    // Existing jobs can be planned from their own active holds without changing reservations.
    return buildCutPlan(job, snapshot, planJobStock(snapshot, stock), reservedAt || job.createdAt);
  });
}

export function getCutPlanExport(db: Db, jobId: number, revision: number) {
  const plan = getCutPlan(db, jobId);
  if (!plan) throw new JobError(404, 'This job has no film patterns.');
  if (plan.planRevision !== revision) throw new JobError(409, 'The cut plan changed. Refresh it before downloading.');
  if (plan.unplaced.length) throw new JobError(409, 'Reserve enough film to place every pattern before downloading.');
  return plan;
}

export function cutPlanSheetSvg(plan: CutPlan, sheet: CutPlanSheet) {
  const title = 'Rectangular blanks · Job ' + plan.jobId + ' · Revision ' + plan.planRevision + ' · Sheet ' + sheet.id;
  const pieces = sheet.placements.map(({ acrossMm, alongMm, widthMm, lengthMm, patternId }) =>
    `  <rect x="${acrossMm}" y="${alongMm}" width="${widthMm}" height="${lengthMm}" data-pattern-id="${patternId}"/>`);
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sheet.widthMm}mm" height="${sheet.lengthMm}mm"`,
    `     viewBox="0 0 ${sheet.widthMm} ${sheet.lengthMm}">`,
    '  <title>' + title + '</title>',
    '  <desc>Rectangular film blanks in millimetres. X runs across the film and Y runs along the feed.</desc>',
    '  <g fill="none" stroke="black" stroke-width="0.3">',
    ...pieces,
    '  </g>',
    '</svg>',
    '',
  ].join('\n');
}
