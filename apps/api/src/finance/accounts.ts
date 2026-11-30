import { and, count, desc, eq, gt, sql } from 'drizzle-orm';
import type { JobAccount, JobAccountSummary, JobPaymentBalance, JobStatus, PaymentInput, PaymentRefundInput } from '@tint/shared-types';
import type { accountQuerySchema } from '@tint/validation';
import type { z } from 'zod';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { paymentRefunds, payments } from '../database/finance-schema.js';
import { jobCompletions, jobOrders } from '../database/jobs-schema.js';
import { recordOperation } from '../database/operations.js';
import { jobNumber, jobNumberExpression } from '../jobs/service.js';
import { businessDate, checkCashDate, FinanceError } from './records.js';

type Db = DatabaseConnection['db'];
type Query = z.infer<typeof accountQuerySchema>;
const isClosed = (status: JobStatus) => status === 'cancelled' || status === 'reversed';

function balance(salesCentavos: number, status: JobStatus, receivedCentavos: number, refundedCentavos: number): JobPaymentBalance {
  const netReceivedCentavos = receivedCentavos - refundedCentavos;
  const closed = isClosed(status);
  return {
    salesCentavos, receivedCentavos, refundedCentavos, netReceivedCentavos,
    dueCentavos: closed ? 0 : salesCentavos - netReceivedCentavos,
    refundDueCentavos: closed ? netReceivedCentavos : 0,
  };
}

function readJob(db: Db, id: number) {
  const row = db.select({
    id: jobOrders.id, createdOn: jobOrders.createdOn, quotationNumber: jobOrders.quotationNumber, customerName: jobOrders.customerName,
    vehicleLabel: jobOrders.vehicleLabel, status: jobOrders.status, salesCentavos: jobOrders.salesCentavos,
  }).from(jobOrders).where(eq(jobOrders.id, id)).get();
  if (!row) throw new FinanceError(404, 'The job order was not found.');
  return row;
}

function paymentSum(db: Db, jobId: number) {
  return db.select({ amount: sql<number>`coalesce(sum(${payments.amountCentavos}), 0)` })
    .from(payments).where(eq(payments.jobId, jobId)).get()?.amount ?? 0;
}

function refundSum(db: Db, paymentId: number) {
  return db.select({ amount: sql<number>`coalesce(sum(${paymentRefunds.amountCentavos}), 0)` })
    .from(paymentRefunds).where(eq(paymentRefunds.paymentId, paymentId)).get()?.amount ?? 0;
}

function refundSumForJob(db: Db, jobId: number) {
  return db.select({ amount: sql<number>`coalesce(sum(${paymentRefunds.amountCentavos}), 0)` })
    .from(paymentRefunds).innerJoin(payments, eq(payments.id, paymentRefunds.paymentId))
    .where(eq(payments.jobId, jobId)).get()?.amount ?? 0;
}

export function listJobAccounts(db: Db, query: Query) {
  return db.transaction((tx) => {
    const receipts = tx.select({
      jobId: payments.jobId, amount: sql<number>`sum(${payments.amountCentavos})`.as('received_centavos'),
    }).from(payments).groupBy(payments.jobId).as('received_totals');
    const refunds = tx.select({
      jobId: payments.jobId, amount: sql<number>`sum(${paymentRefunds.amountCentavos})`.as('refunded_centavos'),
    }).from(paymentRefunds).innerJoin(payments, eq(payments.id, paymentRefunds.paymentId))
      .groupBy(payments.jobId).as('refund_totals');
    const received = sql<number>`coalesce(${receipts.amount}, 0)`;
    const refunded = sql<number>`coalesce(${refunds.amount}, 0)`;
    const net = sql<number>`(${received} - ${refunded})`;
    const closed = sql`${jobOrders.status} in ('cancelled', 'reversed')`;
    const where = and(
      search(query.q, jobNumberExpression, jobOrders.quotationNumber, jobOrders.customerName, jobOrders.vehicleLabel),
      query.filter === 'due' ? sql`not (${closed}) and ${jobOrders.salesCentavos} > ${net}` : undefined,
      query.filter === 'refundDue' ? and(closed, gt(net, 0)) : undefined,
    );
    const rows = tx.select({
      id: jobOrders.id, createdOn: jobOrders.createdOn, quotationNumber: jobOrders.quotationNumber, customerName: jobOrders.customerName,
      vehicleLabel: jobOrders.vehicleLabel, status: jobOrders.status, salesCentavos: jobOrders.salesCentavos, received, refunded,
    }).from(jobOrders).leftJoin(receipts, eq(receipts.jobId, jobOrders.id)).leftJoin(refunds, eq(refunds.jobId, jobOrders.id))
      .where(where).orderBy(desc(jobOrders.id)).limit(query.pageSize).offset(offset(query)).all();
    const total = tx.select({ total: count() }).from(jobOrders).leftJoin(receipts, eq(receipts.jobId, jobOrders.id))
      .leftJoin(refunds, eq(refunds.jobId, jobOrders.id)).where(where).get()?.total ?? 0;
    const items: JobAccountSummary[] = rows.map(({ received, refunded, createdOn, salesCentavos, ...job }) => ({
      ...job, number: jobNumber({ id: job.id, createdOn }), ...balance(salesCentavos, job.status, received, refunded),
    }));
    return { items, total, page: query.page, pageSize: query.pageSize };
  });
}

export function getJobAccount(db: Db, id: number): JobAccount {
  return db.transaction((tx) => {
    const job = readJob(tx, id);
    const receipts = tx.select({
      id: payments.id, kind: payments.kind, amountCentavos: payments.amountCentavos, occurredOn: payments.occurredOn,
      method: payments.method, reference: payments.reference, note: payments.note, postedAt: payments.postedAt,
    }).from(payments).where(eq(payments.jobId, id))
      .orderBy(desc(payments.occurredOn), desc(payments.id)).all();
    const rows = tx.select({
      paymentId: paymentRefunds.paymentId, id: paymentRefunds.id, amountCentavos: paymentRefunds.amountCentavos,
      occurredOn: paymentRefunds.occurredOn, method: paymentRefunds.method, reference: paymentRefunds.reference,
      reason: paymentRefunds.reason, postedAt: paymentRefunds.postedAt,
    }).from(paymentRefunds).innerJoin(payments, eq(payments.id, paymentRefunds.paymentId)).where(eq(payments.jobId, id))
      .orderBy(desc(paymentRefunds.occurredOn), desc(paymentRefunds.id)).all();
    const refunds = new Map<number, Omit<typeof rows[number], 'paymentId'>[]>();
    for (const { paymentId, ...row } of rows) {
      const entries = refunds.get(paymentId);
      if (entries) entries.push(row);
      else refunds.set(paymentId, [row]);
    }
    const { createdOn, ...summary } = job;
    return {
      ...summary, number: jobNumber({ id, createdOn }),
      ...balance(job.salesCentavos, job.status, receipts.reduce((sum, row) => sum + row.amountCentavos, 0),
        rows.reduce((sum, row) => sum + row.amountCentavos, 0)),
      payments: receipts.map((row) => {
        const related = refunds.get(row.id) ?? [];
        return {
          ...row, refunds: related, refundableCentavos: row.amountCentavos - related.reduce((sum, item) => sum + item.amountCentavos, 0),
        };
      }),
    };
  });
}

export function recordPayment(db: Db, jobId: number, input: PaymentInput) {
  const { requestId, ...entry } = input;
  return recordOperation(db, 'finance-payment', { requestId, ...entry, jobId }, (tx) => {
    const job = readJob(tx, jobId);
    if (isClosed(job.status)) throw new FinanceError(409, 'This job is closed. Existing payments can still be refunded.');
    checkCashDate(input.occurredOn);
    if (input.kind === 'deposit' && job.status === 'completed') {
      const completion = tx.select({ completedAt: jobCompletions.completedAt }).from(jobCompletions)
        .where(eq(jobCompletions.jobId, jobId)).get();
      if (!completion || input.occurredOn > businessDate.format(completion.completedAt)) {
        throw new FinanceError(400, 'Choose Payment for money received after completion.');
      }
    }
    const summary = balance(job.salesCentavos, job.status, paymentSum(tx, jobId), refundSumForJob(tx, jobId));
    if (input.amountCentavos > summary.dueCentavos) throw new FinanceError(409, 'This amount exceeds the job balance.');
    return tx.insert(payments).values({ ...entry, jobId, postedAt: Date.now() }).returning({ id: payments.id }).get().id;
  });
}

export function recordRefund(db: Db, jobId: number, paymentId: number, input: PaymentRefundInput) {
  const { requestId, ...entry } = input;
  return recordOperation(db, 'finance-refund', { requestId, ...entry, jobId, paymentId }, (tx) => {
    const original = tx.select().from(payments).where(and(eq(payments.id, paymentId), eq(payments.jobId, jobId))).get();
    if (!original) throw new FinanceError(404, 'The payment was not found for this job.');
    checkCashDate(input.occurredOn, original.occurredOn);
    if (input.amountCentavos > original.amountCentavos - refundSum(tx, paymentId)) {
      throw new FinanceError(409, 'This amount exceeds what remains refundable on the payment.');
    }
    return tx.insert(paymentRefunds).values({ ...entry, paymentId, postedAt: Date.now() })
      .returning({ id: paymentRefunds.id }).get().id;
  });
}
