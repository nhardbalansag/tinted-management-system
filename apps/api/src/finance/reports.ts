import { and, asc, eq, lt, lte, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/sqlite-core';
import { roundCentavos } from '@tint/calculation-engine';
import { businessDefaults } from '@tint/shared-types';
import type { ExpenseReportRow, FinancialReport, InventoryReportRow, QuotationConversion, ReportRange } from '@tint/shared-types';
import type { reportQuerySchema } from '@tint/validation';
import type { z } from 'zod';
import type { DatabaseConnection } from '../database/connection.js';
import { expenseReversals, expenses } from '../database/finance-schema.js';
import { inventoryLots, purchaseItems, stockMovements } from '../database/inventory-schema.js';
import { materials } from '../database/materials-schema.js';
import type { DatabaseTransaction } from '../database/operations.js';
import { quotationDecisions, quotationVersions } from '../database/quotations-schema.js';
import { cashActivity } from './cash.js';
import { businessDate, FinanceError } from './records.js';
import { reportJobs, reportReceivables } from './report-jobs.js';

const stockDay = new Intl.DateTimeFormat('en', { timeZone: businessDefaults.timezone, timeZoneName: 'longOffset' });
const dayMs = 86_400_000;

function localMidnight(utcMidnight: number) {
  const zone = stockDay.formatToParts(utcMidnight).find((part) => part.type === 'timeZoneName')?.value;
  if (zone === 'GMT') return utcMidnight;
  const offset = /^GMT([+-])(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(zone ?? '');
  if (!offset) throw new Error('Business time zone offset is unavailable.');
  const seconds = Number(offset[2]) * 3600 + Number(offset[3]) * 60 + Number(offset[4] ?? 0);
  return utcMidnight - (offset[1] === '+' ? seconds : -seconds) * 1000;
}

function inventoryReport(tx: DatabaseTransaction, from: number, end: number): InventoryReportRow[] {
  const original = alias(stockMovements, 'original_movement');
  const kind = sql`coalesce(${original.kind}, ${stockMovements.kind})`;
  const value = stockMovements.valueDeltaCentavos;
  const during = sql`${stockMovements.createdAt} >= ${from}`;
  const activityCost = (matchingKind: string) =>
    sql<number>`sum(case when ${during} and ${kind} = ${matchingKind} then -${value} else 0 end)`;
  return tx.select({
    id: materials.id, label: materials.name, unit: materials.stockUnit,
    quantityBase: sql<number>`sum(${stockMovements.quantityDelta})`,
    remnantCount: sql<number>`sum(case when ${stockMovements.remnantId} is null then 0
      when ${original.kind} = 'remnantAdded' then -1
      when ${stockMovements.kind} = 'reversal' then 1
      when ${stockMovements.kind} = 'remnantAdded' then 1 else -1 end)`,
    valueCentavos: sql<number>`sum(${value})`,
    purchasedCentavos: sql<number>`sum(case when ${during} and ${kind} = 'received' then ${value} else 0 end)`,
    usedCentavos: sql<number>`sum(case when ${during} and ${kind} in ('used', 'remnantAdded') then -${value} else 0 end)`,
    damagedCentavos: activityCost('damaged'),
    wasteCentavos: activityCost('waste'),
  }).from(stockMovements).leftJoin(original, eq(original.id, stockMovements.reversalOfId))
    .innerJoin(inventoryLots, eq(inventoryLots.id, stockMovements.lotId))
    .innerJoin(purchaseItems, eq(purchaseItems.id, inventoryLots.purchaseItemId))
    .innerJoin(materials, eq(materials.id, purchaseItems.materialId))
    .where(lt(stockMovements.createdAt, end)).groupBy(materials.id).orderBy(asc(materials.name), asc(materials.id)).all();
}

function expenseReport(tx: DatabaseTransaction, { from, to }: ReportRange): ExpenseReportRow[] {
  const inRange = (column: typeof expenses.occurredOn | typeof expenseReversals.occurredOn) =>
    sql`${column} between ${from} and ${to}`;
  const paid = inRange(expenses.occurredOn);
  const reversed = inRange(expenseReversals.occurredOn);
  const entries = tx.select({
    id: expenses.categoryId, label: expenses.categoryName,
    paidCentavos: sql<number>`case when ${paid} then ${expenses.amountCentavos} else 0 end`,
    reversedCentavos: sql<number>`case when ${reversed} then ${expenses.amountCentavos} else 0 end`,
  }).from(expenses).leftJoin(expenseReversals, eq(expenseReversals.expenseId, expenses.id))
    .where(sql`${paid} or ${reversed}`).orderBy(asc(expenses.occurredOn), asc(expenses.id)).all();
  const categories = new Map<number, ExpenseReportRow>();
  for (const entry of entries) {
    const row = categories.get(entry.id) ?? { ...entry, paidCentavos: 0, reversedCentavos: 0, netCentavos: 0 };
    row.label = entry.label;
    row.paidCentavos += entry.paidCentavos;
    row.reversedCentavos += entry.reversedCentavos;
    row.netCentavos = row.paidCentavos - row.reversedCentavos;
    categories.set(row.id, row);
  }
  return [...categories.values()].sort((a, b) => b.netCentavos - a.netCentavos || a.label.localeCompare(b.label));
}

function conversion(tx: DatabaseTransaction, { from, to }: ReportRange, end: number): QuotationConversion {
  const cohort = tx.select({
    id: quotationVersions.quotationId, version: sql<number>`max(${quotationVersions.version})`.as('latest_version'),
  }).from(quotationVersions).where(lte(quotationVersions.issuedOn, to)).groupBy(quotationVersions.quotationId)
    .having(sql`min(${quotationVersions.issuedOn}) >= ${from}`).as('issued_cohort');
  const { issued, approved, declined } = tx.select({
    issued: sql<number>`count(*)`,
    approved: sql<number>`count(case when ${quotationDecisions.outcome} = 'approved' then 1 end)`,
    declined: sql<number>`count(case when ${quotationDecisions.outcome} = 'declined' then 1 end)`,
  }).from(cohort).leftJoin(quotationDecisions, and(eq(quotationDecisions.quotationId, cohort.id),
    eq(quotationDecisions.version, cohort.version), lt(quotationDecisions.recordedAt, end))).get()!;
  return {
    issued, approved, declined, pending: issued - approved - declined,
    approvalBasisPoints: issued ? roundCentavos(BigInt(approved) * 10_000n, BigInt(issued)) : null,
  };
}

export function financialReport(db: DatabaseConnection['db'], query: z.infer<typeof reportQuerySchema>): FinancialReport {
  const to = query.to ?? businessDate.format();
  const from = query.from ?? to.slice(0, 7) + '-01';
  const range = { from, to, period: query.period };
  if (from > to) throw new FinanceError(400, 'The start date must be on or before the end date.');
  const start = localMidnight(Date.parse(from + 'T00:00:00Z'));
  const end = localMidnight(Date.parse(to + 'T00:00:00Z') + dayMs);

  return db.transaction((tx) => {
    const { salesCentavos, materialCentavos, laborCentavos, profitability, sales } = reportJobs(tx, start, end, range.period);
    const inventory = inventoryReport(tx, start, end);
    const expenseRows = expenseReport(tx, range);
    const expensesCentavos = expenseRows.reduce((sum, row) => sum + row.netCentavos, 0);
    const lossesCentavos = inventory.reduce((sum, row) => sum + row.damagedCentavos + row.wasteCentavos, 0);
    const grossCentavos = salesCentavos - materialCentavos - laborCentavos;
    return {
      range, sales, profitability, inventory, expenses: expenseRows,
      receivables: reportReceivables(tx, to, end), quotations: conversion(tx, range, end),
      cash: cashActivity(tx, { page: 1, pageSize: 1, q: '', from, to }).summary,
      operating: {
        salesCentavos, materialCentavos, laborCentavos, grossCentavos, expensesCentavos, lossesCentavos,
        netCentavos: grossCentavos - expensesCentavos - lossesCentavos,
      },
    };
  });
}
