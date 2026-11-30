import { and, desc, eq, sql } from 'drizzle-orm';
import type { PaymentRefundInput, PurchaseAccount, SupplierPaymentInput } from '@tint/shared-types';
import type { DatabaseConnection } from '../database/connection.js';
import { supplierPayments, supplierRefunds } from '../database/finance-schema.js';
import { purchaseItems, purchases } from '../database/inventory-schema.js';
import { suppliers } from '../database/materials-schema.js';
import { recordOperation } from '../database/operations.js';
import { checkCashDate, FinanceError } from './records.js';

type Db = DatabaseConnection['db'];

function readPurchase(db: Db, id: number): PurchaseAccount {
  const purchase = db.select({
    id: purchases.id, supplier: suppliers.name, reference: purchases.reference, receivedOn: purchases.receivedOn,
  }).from(purchases).leftJoin(suppliers, eq(purchases.supplierId, suppliers.id))
    .where(and(eq(purchases.id, id), eq(purchases.source, 'purchase'))).get();
  if (!purchase) throw new FinanceError(404, 'The supplier purchase was not found.');

  const totalCentavos = db.select({ total: sql<number>`coalesce(sum(${purchaseItems.costCentavos}), 0)` })
    .from(purchaseItems).where(eq(purchaseItems.receiptId, id)).get()!.total;
  const payments = db.select({
    id: supplierPayments.id, amountCentavos: supplierPayments.amountCentavos, occurredOn: supplierPayments.occurredOn,
    method: supplierPayments.method, reference: supplierPayments.reference, note: supplierPayments.note, postedAt: supplierPayments.postedAt,
  }).from(supplierPayments).where(eq(supplierPayments.purchaseId, id))
    .orderBy(desc(supplierPayments.occurredOn), desc(supplierPayments.id)).all();
  const refunds = db.select({ refund: supplierRefunds }).from(supplierRefunds)
    .innerJoin(supplierPayments, eq(supplierRefunds.paymentId, supplierPayments.id))
    .where(eq(supplierPayments.purchaseId, id)).orderBy(desc(supplierRefunds.occurredOn), desc(supplierRefunds.id)).all();
  const byPayment = new Map<number, PurchaseAccount['payments'][number]['refunds']>();
  for (const { refund: { paymentId, ...refund } } of refunds) {
    const related = byPayment.get(paymentId) ?? [];
    related.push(refund);
    byPayment.set(paymentId, related);
  }
  const entries = payments.map((payment) => {
    const related = byPayment.get(payment.id) ?? [];
    return {
      ...payment, refunds: related,
      refundableCentavos: payment.amountCentavos - related.reduce((sum, refund) => sum + refund.amountCentavos, 0),
    };
  });
  const netPaidCentavos = entries.reduce((sum, payment) => sum + payment.refundableCentavos, 0);
  return { ...purchase, totalCentavos, netPaidCentavos, dueCentavos: totalCentavos - netPaidCentavos, payments: entries };
}

export function getPurchaseAccount(db: Db, id: number) {
  return db.transaction((tx) => readPurchase(tx, id));
}

export function recordSupplierPayment(db: Db, purchaseId: number, { requestId, ...entry }: SupplierPaymentInput) {
  return recordOperation(db, 'supplier-payment', { requestId, ...entry, purchaseId }, (tx) => {
    const purchase = readPurchase(tx, purchaseId);
    checkCashDate(entry.occurredOn);
    if (entry.amountCentavos > purchase.dueCentavos) throw new FinanceError(409, 'This amount exceeds the purchase balance.');
    return tx.insert(supplierPayments).values({ ...entry, purchaseId, postedAt: Date.now() })
      .returning({ id: supplierPayments.id }).get().id;
  });
}

export function recordSupplierRefund(db: Db, purchaseId: number, paymentId: number, { requestId, ...entry }: PaymentRefundInput) {
  return recordOperation(db, 'supplier-refund', { requestId, ...entry, purchaseId, paymentId }, (tx) => {
    const payment = readPurchase(tx, purchaseId).payments.find(({ id }) => id === paymentId);
    if (!payment) throw new FinanceError(404, 'The supplier payment was not found for this purchase.');
    checkCashDate(entry.occurredOn, payment.occurredOn);
    if (entry.amountCentavos > payment.refundableCentavos) {
      throw new FinanceError(409, 'This amount exceeds what remains refundable on the supplier payment.');
    }
    return tx.insert(supplierRefunds).values({ ...entry, paymentId, postedAt: Date.now() })
      .returning({ id: supplierRefunds.id }).get().id;
  });
}
