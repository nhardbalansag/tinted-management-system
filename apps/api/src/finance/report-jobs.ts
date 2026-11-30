import { and, asc, eq, gte, lt, lte, or, sql } from 'drizzle-orm';
import { allocateStockCost } from '@tint/calculation-engine';
import { vehicleBodies } from '@tint/shared-types';
import type { FinancialReport, ProfitabilityRow, ReceivableRow, ReportPeriod, SalesPeriod } from '@tint/shared-types';
import type { DatabaseTransaction } from '../database/operations.js';
import { payments, paymentRefunds } from '../database/finance-schema.js';
import { inventoryLots, purchaseItems, stockMovements } from '../database/inventory-schema.js';
import { jobCompletions, jobLabor, jobMaterialUsage, jobOrders, jobReversals } from '../database/jobs-schema.js';
import { quotationVersions } from '../database/quotations-schema.js';
import { jobNumber } from '../jobs/service.js';
import { businessDate } from './records.js';

function periodStart(date: string, period: ReportPeriod) {
  if (period === 'year') return date.slice(0, 4) + '-01-01';
  if (period === 'month') return date.slice(0, 7) + '-01';
  if (period === 'week') {
    const monday = new Date(date + 'T00:00:00Z');
    monday.setUTCDate(monday.getUTCDate() - (monday.getUTCDay() + 6) % 7);
    return monday.toISOString().slice(0, 10);
  }
  return date;
}

function split(total: number, weights: number[]) {
  const sum = weights.reduce((value, weight) => value + weight, 0);
  let part = 0;
  let allocated = 0;
  return weights.map((weight) => {
    part += sum ? weight : 1;
    const next = allocateStockCost(total, part, sum || weights.length);
    const value = next - allocated;
    allocated = next;
    return value;
  });
}

function gain(group: Map<string, ProfitabilityRow>, key: string, label: string, sold: number, cost: number, sign: number) {
  const row = group.get(key) ?? { key, label, salesCentavos: 0, costCentavos: 0, profitCentavos: 0 };
  row.salesCentavos += sold * sign;
  row.costCentavos += cost * sign;
  row.profitCentavos = row.salesCentavos - row.costCentavos;
  group.set(key, row);
}

export function reportJobs(tx: DatabaseTransaction, from: number, end: number, period: ReportPeriod) {
  const inRange = or(and(gte(jobCompletions.completedAt, from), lt(jobCompletions.completedAt, end)),
    and(gte(jobReversals.reversedAt, from), lt(jobReversals.reversedAt, end)));
  const rows = tx.select({ completion: jobCompletions, reversedAt: jobReversals.reversedAt, snapshot: quotationVersions.snapshot })
    .from(jobCompletions).innerJoin(jobOrders, eq(jobOrders.id, jobCompletions.jobId))
    .innerJoin(quotationVersions, and(eq(quotationVersions.quotationId, jobOrders.quotationId),
      eq(quotationVersions.version, jobOrders.quotationVersion)))
    .leftJoin(jobReversals, eq(jobReversals.jobId, jobCompletions.jobId))
    .where(inRange)
    .orderBy(asc(jobCompletions.completedAt), asc(jobCompletions.jobId)).all();
  const labor = tx.select({ jobId: jobLabor.jobId, serviceId: jobLabor.serviceId, details: jobLabor.details })
    .from(jobLabor).innerJoin(jobCompletions, eq(jobCompletions.jobId, jobLabor.jobId))
    .leftJoin(jobReversals, eq(jobReversals.jobId, jobLabor.jobId))
    .where(inRange).all();
  const usage = tx.select({
    jobId: jobMaterialUsage.jobId, materialId: purchaseItems.materialId, details: jobMaterialUsage.details,
  }).from(jobMaterialUsage).innerJoin(stockMovements, eq(stockMovements.id, jobMaterialUsage.movementId))
    .innerJoin(inventoryLots, eq(inventoryLots.id, stockMovements.lotId))
    .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .innerJoin(jobCompletions, eq(jobCompletions.jobId, jobMaterialUsage.jobId))
    .leftJoin(jobReversals, eq(jobReversals.jobId, jobMaterialUsage.jobId))
    .where(inRange)
    .orderBy(asc(jobMaterialUsage.movementId)).all();

  const actualLabor = new Map(labor.map((row) => [row.jobId + ':' + row.serviceId, row.details.costCentavos]));
  const filmCosts = new Map<number, Map<string, { key: string; label: string; cost: number }>>();
  for (const { jobId, materialId, details } of usage) {
    if (details.kind === 'supply') continue;
    const films = filmCosts.get(jobId) ?? new Map();
    const key = String(materialId);
    const row = films.get(key) ?? { key, label: details.materialName, cost: 0 };
    row.cost += details.costCentavos;
    films.set(key, row);
    filmCosts.set(jobId, films);
  }

  const buckets = new Map<string, SalesPeriod>();
  const services = new Map<string, ProfitabilityRow>();
  const vehicleBodiesTotals = new Map<string, ProfitabilityRow>();
  const models = new Map<string, ProfitabilityRow>();
  const films = new Map<string, ProfitabilityRow>();
  let salesCentavos = 0;
  let materialCentavos = 0;
  let laborCentavos = 0;
  for (const { completion, reversedAt, snapshot } of rows) {
    const lines = snapshot.lines;
    const weights = lines.map(({ estimate }) => estimate.cost.filmCentavos + estimate.cost.supplyCentavos);
    const lineMaterial = split(completion.materialCentavos, weights.some(Boolean)
      ? weights : lines.map(({ estimate }) => estimate.price.sellingCentavos));
    const jobFilms = [...(filmCosts.get(completion.jobId)?.values() ?? [])];
    if (!jobFilms.length) jobFilms.push({ key: 'none', label: 'No film recorded', cost: 0 });
    const filmWeights = jobFilms.map(({ cost }) => cost);
    const filmSales = split(completion.salesCentavos, filmWeights);
    const otherCosts = split(completion.totalCentavos - filmWeights.reduce((sum, cost) => sum + cost, 0), filmWeights);

    for (const { at, sign } of [{ at: completion.completedAt, sign: 1 }, { at: reversedAt, sign: -1 }]) {
      if (at === null || at < from || at >= end) continue;
      const date = periodStart(businessDate.format(at), period);
      const row = buckets.get(date) ?? { date, completed: 0, reversed: 0, salesCentavos: 0, directCostCentavos: 0 };
      row.completed += Number(sign === 1);
      row.reversed += Number(sign === -1);
      row.salesCentavos += completion.salesCentavos * sign;
      row.directCostCentavos += (completion.materialCentavos + completion.laborCentavos) * sign;
      buckets.set(date, row);
      salesCentavos += completion.salesCentavos * sign;
      materialCentavos += completion.materialCentavos * sign;
      laborCentavos += completion.laborCentavos * sign;
      lines.forEach(({ service, estimate }, index) => {
        const laborCost = actualLabor.get(completion.jobId + ':' + service.id) ?? 0;
        const { equipmentCentavos, overheadCentavos, additionalCentavos } = estimate.cost;
        gain(services, String(service.id), service.name, estimate.price.sellingCentavos,
          lineMaterial[index]! + laborCost + equipmentCentavos + overheadCentavos + additionalCentavos, sign);
      });
      const body = snapshot.vehicleBody;
      const model = snapshot.vehicle?.label ?? 'No vehicle recorded';
      gain(vehicleBodiesTotals, body ?? 'unknown', body ? vehicleBodies[body] : 'Unclassified',
        completion.salesCentavos, completion.totalCentavos, sign);
      gain(models, model, model, completion.salesCentavos, completion.totalCentavos, sign);
      jobFilms.forEach(({ key, label, cost }, index) => {
        gain(films, key, label, filmSales[index]!, cost + otherCosts[index]!, sign);
      });
    }
  }
  const sorted = (map: Map<string, ProfitabilityRow>) =>
    [...map.values()].sort((a, b) => b.salesCentavos - a.salesCentavos || a.label.localeCompare(b.label));
  const profitability: FinancialReport['profitability'] = {
    services: sorted(services), vehicleBodies: sorted(vehicleBodiesTotals), vehicleModels: sorted(models), films: sorted(films),
  };
  return {
    salesCentavos, materialCentavos, laborCentavos, profitability,
    sales: [...buckets.values()].sort((a, b) => a.date.localeCompare(b.date)),
  };
}

export function reportReceivables(tx: DatabaseTransaction, to: string, end: number): ReceivableRow[] {
  const receipts = tx.select({ job: payments.jobId, total: sql<number>`sum(${payments.amountCentavos})`.as('received') })
    .from(payments).where(lte(payments.occurredOn, to)).groupBy(payments.jobId).as('customer_receipts');
  const refunds = tx.select({ job: payments.jobId, total: sql<number>`sum(${paymentRefunds.amountCentavos})`.as('refunded') })
    .from(paymentRefunds).innerJoin(payments, eq(payments.id, paymentRefunds.paymentId))
    .where(lte(paymentRefunds.occurredOn, to)).groupBy(payments.jobId).as('customer_refunds');
  const paid = sql<number>`coalesce(${receipts.total}, 0) - coalesce(${refunds.total}, 0)`;
  return tx.select({
    id: jobOrders.id, createdOn: jobOrders.createdOn, customer: jobOrders.customerName,
    completedAt: jobCompletions.completedAt, salesCentavos: jobCompletions.salesCentavos, paidCentavos: paid,
  }).from(jobCompletions).innerJoin(jobOrders, eq(jobOrders.id, jobCompletions.jobId))
    .leftJoin(jobReversals, and(eq(jobReversals.jobId, jobCompletions.jobId), lt(jobReversals.reversedAt, end)))
    .leftJoin(receipts, eq(receipts.job, jobOrders.id)).leftJoin(refunds, eq(refunds.job, jobOrders.id))
    .where(and(lt(jobCompletions.completedAt, end), sql`${jobReversals.jobId} is null`, sql`${jobCompletions.salesCentavos} > ${paid}`))
    .orderBy(asc(jobCompletions.completedAt), asc(jobOrders.id)).all()
    .map(({ id, createdOn, completedAt, customer, salesCentavos, paidCentavos }) => ({
      jobId: id, number: jobNumber({ id, createdOn }), completedOn: businessDate.format(completedAt), customer,
      salesCentavos, paidCentavos, dueCentavos: salesCentavos - paidCentavos,
    }));
}
