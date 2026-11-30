import { desc, eq } from 'drizzle-orm';
import { roundCentavos } from '@tint/calculation-engine';
import type { JobCompletionInput, JobCosts, JobLaborRecord, JobUsageRecord, QuotationSnapshot } from '@tint/shared-types';
import { getCalculatorStock } from '../calculator/stock.js';
import type { DatabaseConnection } from '../database/connection.js';
import { filmRemnants, stockMovements } from '../database/inventory-schema.js';
import { jobCompletions, jobLabor, jobMaterialUsage, jobOrders, jobReversals } from '../database/jobs-schema.js';
import { recordOperation } from '../database/operations.js';
import { applyOutgoing, applyStockReversal } from '../inventory/service.js';
import { closeJobReservations, jobStockOptions, stockKey } from './plans.js';
import { checkJobRevision, estimatedCosts, JobError, jobNumber, jobSnapshot, readJob, sumCentavos } from './service.js';

type Db = DatabaseConnection['db'];

function actualLabor(snapshot: QuotationSnapshot, input: JobCompletionInput['labor']): JobLaborRecord[] {
  const minutesByService = new Map(input.map((row) => [row.serviceId, row.minutes]));
  if (minutesByService.size !== snapshot.lines.length) throw new JobError(400, 'Enter actual labor minutes for every service.');
  return snapshot.lines.map(({ service, labor }) => {
    const minutes = minutesByService.get(service.id);
    if (minutes === undefined) throw new JobError(400, 'Enter labor for services on this job.');
    if (!labor && minutes > 0) throw new JobError(400, service.name + ' has no quoted labor rate. Enter zero minutes.');
    const hourlyCentavos = labor?.hourlyCentavos ?? 0;
    return {
      serviceId: service.id, name: service.name, minutes, hourlyCentavos,
      costCentavos: roundCentavos(BigInt(hourlyCentavos) * BigInt(minutes), 60n),
    };
  });
}

export function completeJob(db: Db, id: number, input: JobCompletionInput) {
  return recordOperation(db, 'job-completion', { ...input, jobId: id }, (tx) => {
    const job = readJob(tx, id);
    checkJobRevision(job, input.revision);
    if (job.status !== 'inProgress') throw new JobError(409, 'Only an in-progress job can be completed.');
    const snapshot = jobSnapshot(tx, job);
    const labor = actualLabor(snapshot, input.labor);
    const available = new Map(jobStockOptions(getCalculatorStock(tx, id)).map((row) => [stockKey(row.kind, row.id), row]));
    const choices = input.usage.map((entry) => {
      const option = available.get(stockKey(entry.kind, entry.id));
      const quantityBase = entry.kind === 'remnant' ? 1 : entry.quantityBase;
      if (!option || quantityBase > option.availableBase) {
        throw new JobError(409, 'A selected stock item has insufficient unreserved quantity for this job. Refresh available stock.');
      }
      return { entry, option, quantityBase };
    });

    const now = Date.now();
    const number = jobNumber(job);
    closeJobReservations(tx, id, 'completed', now, input.usage);
    const used = choices.map(({ entry, option, quantityBase }): JobUsageRecord => {
      const movementId = applyOutgoing(tx, {
        reason: 'used', lotId: entry.kind === 'remnant' ? null : entry.id,
        remnantId: entry.kind === 'remnant' ? entry.id : null,
        quantityBase: entry.kind === 'remnant' ? null : quantityBase,
        remnant: entry.kind === 'roll' ? entry.offcut : null, note: 'Job order ' + number,
      });
      const movement = tx.select({ value: stockMovements.valueDeltaCentavos }).from(stockMovements)
        .where(eq(stockMovements.id, movementId)).get();
      if (!movement) throw new Error('Missing job stock movement.');
      const offcut = entry.kind === 'roll' && entry.offcut ? tx.select({
        widthMm: filmRemnants.widthMm, lengthMm: filmRemnants.lengthMm, costCentavos: filmRemnants.costCentavos,
      }).from(filmRemnants).where(eq(filmRemnants.sourceMovementId, movementId)).get() : null;
      return {
        movementId, kind: entry.kind, stockId: entry.id, materialName: option.materialName, stockUnit: option.stockUnit, quantityBase,
        costCentavos: -movement.value - (offcut?.costCentavos ?? 0), offcut: offcut ?? null,
      };
    });
    const { overheadCentavos, equipmentCentavos, additionalCentavos } = estimatedCosts(snapshot);
    const materialCentavos = sumCentavos(used.map((row) => row.costCentavos));
    const laborCentavos = sumCentavos(labor.map((row) => row.costCentavos));
    const totalCentavos = sumCentavos([materialCentavos, laborCentavos, overheadCentavos, equipmentCentavos, additionalCentavos]);
    const costs: JobCosts = { materialCentavos, laborCentavos, overheadCentavos, equipmentCentavos, additionalCentavos, totalCentavos };
    tx.insert(jobCompletions).values({
      jobId: id, completedAt: now, salesCentavos: job.salesCentavos, materialCentavos, laborCentavos, totalCentavos, costs, note: input.note,
    }).run();
    for (const { movementId, ...details } of used) tx.insert(jobMaterialUsage).values({ movementId, jobId: id, details }).run();
    for (const { serviceId, ...details } of labor) tx.insert(jobLabor).values({ serviceId, jobId: id, details }).run();
    tx.update(jobOrders).set({ status: 'completed', revision: job.revision + 1, updatedAt: now }).where(eq(jobOrders.id, id)).run();
    return id;
  });
}

export function reverseJob(db: Db, id: number, input: { revision: number; reason: string; requestId: string }) {
  return recordOperation(db, 'job-reversal', { ...input, jobId: id }, (tx) => {
    const job = readJob(tx, id);
    checkJobRevision(job, input.revision);
    if (job.status !== 'completed') throw new JobError(409, 'Only a completed job can be reversed.');
    const movements = tx.select({ id: jobMaterialUsage.movementId }).from(jobMaterialUsage)
      .where(eq(jobMaterialUsage.jobId, id)).orderBy(desc(jobMaterialUsage.movementId)).all();
    for (const movement of movements) {
      applyStockReversal(tx, { movementId: movement.id, note: 'Job reversal ' + jobNumber(job) + ' · ' + input.reason }, true);
    }
    const now = Date.now();
    tx.insert(jobReversals).values({ jobId: id, reversedAt: now, reason: input.reason }).run();
    tx.update(jobOrders).set({ status: 'reversed', revision: job.revision + 1, updatedAt: now }).where(eq(jobOrders.id, id)).run();
    return id;
  });
}
