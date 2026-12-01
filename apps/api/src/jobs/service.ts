import { and, asc, count, desc, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { roundCentavos } from '@tint/calculation-engine';
import { businessDefaults } from '@tint/shared-types';
import type { InventoryReservation, JobCosts, JobDetail, JobReservation, JobStatus, JobSummary, QuotationSnapshot } from '@tint/shared-types';
import { appendAudit } from '../audit.js';
import { getCalculatorStock } from '../calculator/stock.js';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { inventoryLots, purchaseItems } from '../database/inventory-schema.js';
import { jobCompletions, jobLabor, jobMaterialUsage, jobOrders, jobReversals, stockReservations } from '../database/jobs-schema.js';
import { quotations } from '../database/quotations-schema.js';
import { getQuotationVersion } from '../quotations/service.js';
import { closeJobReservations, jobStockOptions, reserveJobStock } from './plans.js';

type Db = DatabaseConnection['db'];
type Job = typeof jobOrders.$inferSelect;
export const jobNumberExpression = sql`printf('JO-%s-%04d', substr(${jobOrders.createdOn}, 1, 4), ${jobOrders.id})`;
const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: businessDefaults.timezone, dateStyle: 'short' });

export class JobError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) { super(message); }
}

export function jobNumber(job: Pick<Job, 'createdOn' | 'id'>) {
  return 'JO-' + job.createdOn.slice(0, 4) + '-' + String(job.id).padStart(4, '0');
}

export function sumCentavos(values: number[]) {
  return roundCentavos(values.reduce((sum, value) => sum + BigInt(value), 0n), 1n);
}

function jobSummary(row: Job): JobSummary {
  const { id, quotationId, quotationNumber, quotationVersion, customerName, vehicleLabel, salesCentavos, status, scheduledOn, updatedAt } = row;
  return { id, number: jobNumber(row), quotationId, quotationNumber, quotationVersion, customerName, vehicleLabel,
    salesCentavos, status, scheduledOn, updatedAt };
}

export function listJobs(db: Db, query: { q: string; page: number; pageSize: number; status?: JobStatus }) {
  const where = and(
    search(query.q, jobNumberExpression, jobOrders.quotationNumber, jobOrders.customerName, jobOrders.vehicleLabel),
    query.status ? eq(jobOrders.status, query.status) : undefined,
  );
  return db.transaction((tx) => {
    const rows = tx.select().from(jobOrders).where(where)
      .orderBy(desc(jobOrders.updatedAt), desc(jobOrders.id)).limit(query.pageSize).offset(offset(query)).all();
    const total = tx.select({ total: count() }).from(jobOrders).where(where).get()?.total ?? 0;
    return { items: rows.map(jobSummary), total, page: query.page, pageSize: query.pageSize };
  });
}

export function findJobForQuotation(db: Db, quotationId: number) {
  const job = db.select({ id: jobOrders.id }).from(jobOrders).where(eq(jobOrders.quotationId, quotationId)).get();
  return job ?? null;
}

export function readJob(db: Db, id: number) {
  const job = db.select().from(jobOrders).where(eq(jobOrders.id, id)).get();
  if (!job) throw new JobError(404, 'The job order was not found.');
  return job;
}

export function jobSnapshot(db: Db, job: Job) {
  return getQuotationVersion(db, job.quotationId, job.quotationVersion).snapshot;
}

export function estimatedCosts(snapshot: QuotationSnapshot): JobCosts {
  const costs = snapshot.lines.map((line) => line.estimate.cost);
  return {
    materialCentavos: sumCentavos(costs.flatMap((cost) => [cost.filmCentavos, cost.supplyCentavos])),
    laborCentavos: sumCentavos(costs.map((cost) => cost.laborCentavos)),
    equipmentCentavos: sumCentavos(costs.map((cost) => cost.equipmentCentavos)),
    overheadCentavos: sumCentavos(costs.map((cost) => cost.overheadCentavos)),
    additionalCentavos: sumCentavos(costs.map((cost) => cost.additionalCentavos)),
    totalCentavos: snapshot.totals.costCentavos,
  };
}

function reservationRecord({ reservation, widthMm }: {
  reservation: typeof stockReservations.$inferSelect; widthMm: number | null;
}): JobReservation {
  return {
    id: reservation.id,
    kind: reservation.remnantId !== null ? 'remnant' : widthMm === null ? 'supply' : 'roll',
    stockId: reservation.remnantId ?? reservation.lotId!, materialName: reservation.materialName, stockUnit: reservation.stockUnit,
    quantityBase: reservation.quantityBase, reservedAt: reservation.reservedAt, releasedAt: reservation.releasedAt,
    releaseReason: reservation.releaseReason, usedBase: reservation.usedBase,
  };
}

export function listStockReservations(db: Db, query: { q: string; page: number; pageSize: number; filter: string }) {
  const where = and(
    search(query.q, stockReservations.materialName, jobNumberExpression, jobOrders.quotationNumber),
    query.filter === 'active' ? isNull(stockReservations.releasedAt) : undefined,
    query.filter === 'finished' ? isNotNull(stockReservations.releasedAt) : undefined,
  );
  return db.transaction((tx) => {
    const rows = tx.select({ reservation: stockReservations, widthMm: purchaseItems.widthMm, jobId: jobOrders.id, createdOn: jobOrders.createdOn })
      .from(stockReservations).innerJoin(jobOrders, eq(jobOrders.id, stockReservations.jobId))
      .leftJoin(inventoryLots, eq(inventoryLots.id, stockReservations.lotId))
      .leftJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
      .where(where).orderBy(desc(stockReservations.id)).limit(query.pageSize).offset(offset(query)).all();
    const total = tx.select({ total: count() }).from(stockReservations)
      .innerJoin(jobOrders, eq(jobOrders.id, stockReservations.jobId)).where(where).get()?.total ?? 0;
    const items: InventoryReservation[] = rows.map((row) => ({
      ...reservationRecord(row), jobId: row.jobId, jobNumber: jobNumber({ id: row.jobId, createdOn: row.createdOn }),
    }));
    return { items, total, page: query.page, pageSize: query.pageSize };
  });
}

export function getJob(db: Db, id: number): JobDetail {
  return db.transaction((tx) => {
    const row = readJob(tx, id);
    const snapshot = jobSnapshot(tx, row);
    const reservedRows = tx.select({ reservation: stockReservations, widthMm: purchaseItems.widthMm })
      .from(stockReservations).leftJoin(inventoryLots, eq(inventoryLots.id, stockReservations.lotId))
      .leftJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
      .where(eq(stockReservations.jobId, id)).orderBy(desc(stockReservations.id)).all();
    const reservations = reservedRows.map(reservationRecord);
    const completed = tx.select({
      completedAt: jobCompletions.completedAt, costs: jobCompletions.costs, salesCentavos: jobCompletions.salesCentavos, note: jobCompletions.note,
    }).from(jobCompletions).where(eq(jobCompletions.jobId, id)).get();
    const completion = completed ? {
      ...completed,
      usage: tx.select().from(jobMaterialUsage).where(eq(jobMaterialUsage.jobId, id)).orderBy(asc(jobMaterialUsage.movementId)).all()
        .map(({ movementId, details }) => ({ movementId, ...details })),
      labor: tx.select().from(jobLabor).where(eq(jobLabor.jobId, id)).orderBy(asc(jobLabor.serviceId)).all()
        .map(({ serviceId, details }) => ({ serviceId, ...details })),
    } : null;
    const reversal = tx.select({ reversedAt: jobReversals.reversedAt, reason: jobReversals.reason }).from(jobReversals)
      .where(eq(jobReversals.jobId, id)).get() ?? null;
    return {
      ...jobSummary(row), revision: row.revision, createdAt: row.createdAt, startedAt: row.startedAt,
      cancelledAt: row.cancelledAt, cancellationReason: row.cancellationReason, shortages: row.shortages,
      estimated: estimatedCosts(snapshot),
      services: snapshot.lines.map(({ service, coverage, windows, labor, plan }) => ({
        id: service.id, name: service.name, coverage, windows, hourlyCentavos: labor?.hourlyCentavos ?? null,
        estimatedMinutes: service.laborMinutes,
        supplies: plan.supplies.map(({ name, quantityBase, stockUnit }) => ({ name, quantityBase, stockUnit })),
      })),
      reservations, completion, reversal,
    };
  });
}

export function convertQuotation(db: Db, quotationId: number) {
  return db.transaction((tx) => {
    const existing = findJobForQuotation(tx, quotationId);
    if (existing) return { ...existing, replayed: true };
    const quote = tx.select().from(quotations).where(eq(quotations.id, quotationId)).get();
    if (!quote) throw new JobError(404, 'The quotation was not found.');
    if (quote.status !== 'approved') throw new JobError(409, 'Record customer approval on the quotation first.');
    const version = getQuotationVersion(tx, quotationId, quote.latestVersion);
    if (version.decision?.outcome !== 'approved') throw new JobError(409, 'The quotation version has no customer approval.');
    const now = Date.now();
    const vehicle = version.snapshot.vehicle;
    const id = tx.insert(jobOrders).values({
      quotationId, quotationVersion: version.version, quotationNumber: version.number,
      customerName: version.snapshot.customer.name,
      vehicleLabel: vehicle ? [vehicle.label, vehicle.plate].filter(Boolean).join(' · ') : '',
      salesCentavos: version.sellingCentavos, createdAt: now, createdOn: businessDate.format(now), updatedAt: now, shortages: [],
    }).returning({ id: jobOrders.id }).get().id;
    const shortages = reserveJobStock(tx, { id, revision: 1, quotationVersion: version.version }, version.snapshot, now);
    tx.update(jobOrders).set({ shortages }).where(eq(jobOrders.id, id)).run();
    return { id, replayed: false };
  }, { behavior: 'immediate' });
}

export function checkJobRevision(job: Job, revision: number) {
  if (job.revision !== revision) throw new JobError(409, 'This job changed in another session. Reopen it and try again.');
}

export function assertOpenJob(job: Job) {
  if (job.status !== 'scheduled' && job.status !== 'inProgress') throw new JobError(409, 'This job order is closed.');
}

export function getJobStock(db: Db, id: number) {
  return db.transaction((tx) => {
    assertOpenJob(readJob(tx, id));
    return jobStockOptions(getCalculatorStock(tx, id));
  });
}

type JobChange = { revision: number } & (
  { action: 'start' | 'replan' } | { action: 'schedule'; scheduledOn: string | null } | { action: 'cancel'; reason: string }
);

export function changeJob(db: Db, id: number, command: JobChange) {
  db.transaction((tx) => {
    const job = readJob(tx, id);
    checkJobRevision(job, command.revision);
    assertOpenJob(job);
    const now = Date.now();
    const changes: Partial<typeof jobOrders.$inferInsert> = { updatedAt: now, revision: job.revision + 1 };
    switch (command.action) {
      case 'start':
        if (job.status !== 'scheduled') throw new JobError(409, 'This installation has already started.');
        changes.status = 'inProgress';
        changes.startedAt = now;
        break;
      case 'schedule':
        changes.scheduledOn = command.scheduledOn;
        break;
      case 'replan':
        closeJobReservations(tx, id, 'replanned', now);
        changes.shortages = reserveJobStock(tx, { ...job, revision: job.revision + 1 }, jobSnapshot(tx, job), now);
        break;
      case 'cancel':
        closeJobReservations(tx, id, 'cancelled', now);
        changes.status = 'cancelled';
        changes.cancelledAt = now;
        changes.cancellationReason = command.reason;
    }
    tx.update(jobOrders).set(changes).where(eq(jobOrders.id, id)).run();
    if (command.action === 'schedule' || command.action === 'replan') {
      appendAudit(tx, { actor: 'owner', entity: 'job', entityId: id, action: command.action === 'schedule' ? 'scheduled' : 'replanned' });
    }
  }, { behavior: 'immediate' });
}
