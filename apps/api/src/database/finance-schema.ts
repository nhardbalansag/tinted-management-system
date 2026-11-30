import { sql } from 'drizzle-orm';
import { check, index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { PaymentKind, PaymentMethod } from '@tint/shared-types';
import { purchases } from './inventory-schema.js';
import { jobOrders } from './jobs-schema.js';

export const payments = sqliteTable('payments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  jobId: integer('job_id').notNull().references(() => jobOrders.id),
  kind: text('kind').notNull().$type<PaymentKind>(),
  amountCentavos: integer('amount_centavos').notNull(),
  occurredOn: text('occurred_on').notNull(),
  method: text('method').notNull().$type<PaymentMethod>(),
  reference: text('reference').notNull(),
  note: text('note').notNull(),
  postedAt: integer('posted_at').notNull(),
}, (row) => [
  index('payment_job_idx').on(row.jobId, row.occurredOn, row.id),
  index('payment_date_idx').on(row.occurredOn),
  check('payment_amount_check', sql`typeof(${row.amountCentavos}) = 'integer' AND ${row.amountCentavos} BETWEEN 1 AND 9000000000`),
  check('payment_kind_check', sql`${row.kind} IN ('deposit', 'payment')`),
  check('payment_method_check', sql`${row.method} IN ('cash', 'bank', 'eWallet', 'card', 'other')`),
  check('payment_date_check', sql`date(${row.occurredOn}, '+0 days') IS NOT NULL AND date(${row.occurredOn}, '+0 days') = ${row.occurredOn}`),
]);

export const paymentRefunds = sqliteTable('payment_refunds', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  paymentId: integer('payment_id').notNull().references(() => payments.id),
  amountCentavos: integer('amount_centavos').notNull(),
  occurredOn: text('occurred_on').notNull(),
  method: text('method').notNull().$type<PaymentMethod>(),
  reference: text('reference').notNull(),
  reason: text('reason').notNull(),
  postedAt: integer('posted_at').notNull(),
}, (row) => [
  index('payment_refund_payment_idx').on(row.paymentId),
  index('payment_refund_date_idx').on(row.occurredOn),
  check('payment_refund_amount_check', sql`typeof(${row.amountCentavos}) = 'integer' AND ${row.amountCentavos} BETWEEN 1 AND 9000000000`),
  check('payment_refund_method_check', sql`${row.method} IN ('cash', 'bank', 'eWallet', 'card', 'other')`),
  check('payment_refund_date_check', sql`date(${row.occurredOn}, '+0 days') IS NOT NULL AND date(${row.occurredOn}, '+0 days') = ${row.occurredOn}`),
  check('payment_refund_reason_check', sql`length(trim(${row.reason})) BETWEEN 1 AND 500`),
]);

export const supplierPayments = sqliteTable('supplier_payments', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  purchaseId: integer('purchase_id').notNull().references(() => purchases.id),
  amountCentavos: integer('amount_centavos').notNull(),
  occurredOn: text('occurred_on').notNull(),
  method: text('method').notNull().$type<PaymentMethod>(),
  reference: text('reference').notNull(),
  note: text('note').notNull(),
  postedAt: integer('posted_at').notNull(),
}, (row) => [
  index('supplier_payment_purchase_idx').on(row.purchaseId),
  index('supplier_payment_date_idx').on(row.occurredOn),
  check('supplier_payment_amount_check', sql`typeof(${row.amountCentavos}) = 'integer' AND ${row.amountCentavos} BETWEEN 1 AND 9000000000`),
  check('supplier_payment_method_check', sql`${row.method} IN ('cash', 'bank', 'eWallet', 'card', 'other')`),
  check('supplier_payment_date_check', sql`date(${row.occurredOn}, '+0 days') IS NOT NULL AND date(${row.occurredOn}, '+0 days') = ${row.occurredOn}`),
]);

export const supplierRefunds = sqliteTable('supplier_refunds', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  paymentId: integer('payment_id').notNull().references(() => supplierPayments.id),
  amountCentavos: integer('amount_centavos').notNull(),
  occurredOn: text('occurred_on').notNull(),
  method: text('method').notNull().$type<PaymentMethod>(),
  reference: text('reference').notNull(),
  reason: text('reason').notNull(),
  postedAt: integer('posted_at').notNull(),
}, (row) => [
  index('supplier_refund_payment_idx').on(row.paymentId),
  index('supplier_refund_date_idx').on(row.occurredOn),
  check('supplier_refund_amount_check', sql`typeof(${row.amountCentavos}) = 'integer' AND ${row.amountCentavos} BETWEEN 1 AND 9000000000`),
  check('supplier_refund_method_check', sql`${row.method} IN ('cash', 'bank', 'eWallet', 'card', 'other')`),
  check('supplier_refund_date_check', sql`date(${row.occurredOn}, '+0 days') IS NOT NULL AND date(${row.occurredOn}, '+0 days') = ${row.occurredOn}`),
  check('supplier_refund_reason_check', sql`length(trim(${row.reason})) BETWEEN 1 AND 500`),
]);

export const expenseCategories = sqliteTable('expense_categories', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
}, (row) => [
  uniqueIndex('expense_category_name_idx').on(sql`lower(${row.name})`),
  check('expense_category_name_check', sql`length(trim(${row.name})) BETWEEN 1 AND 80`),
]);

export const expenses = sqliteTable('expenses', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  categoryId: integer('category_id').notNull().references(() => expenseCategories.id),
  categoryName: text('category_name').notNull(),
  description: text('description').notNull(),
  payee: text('payee').notNull(),
  amountCentavos: integer('amount_centavos').notNull(),
  occurredOn: text('occurred_on').notNull(),
  method: text('method').notNull().$type<PaymentMethod>(),
  reference: text('reference').notNull(),
  note: text('note').notNull(),
  postedAt: integer('posted_at').notNull(),
}, (row) => [
  index('expense_category_idx').on(row.categoryId, row.occurredOn),
  index('expense_date_idx').on(row.occurredOn),
  check('expense_amount_check', sql`typeof(${row.amountCentavos}) = 'integer' AND ${row.amountCentavos} BETWEEN 1 AND 9000000000`),
  check('expense_method_check', sql`${row.method} IN ('cash', 'bank', 'eWallet', 'card', 'other')`),
  check('expense_date_check', sql`date(${row.occurredOn}, '+0 days') IS NOT NULL AND date(${row.occurredOn}, '+0 days') = ${row.occurredOn}`),
  check('expense_description_check', sql`length(trim(${row.description})) BETWEEN 1 AND 160`),
]);

export const expenseReversals = sqliteTable('expense_reversals', {
  expenseId: integer('expense_id').primaryKey().references(() => expenses.id),
  occurredOn: text('occurred_on').notNull(),
  reason: text('reason').notNull(),
  postedAt: integer('posted_at').notNull(),
}, (row) => [
  index('expense_reversal_date_idx').on(row.occurredOn),
  check('expense_reversal_date_check', sql`date(${row.occurredOn}, '+0 days') IS NOT NULL AND date(${row.occurredOn}, '+0 days') = ${row.occurredOn}`),
  check('expense_reversal_reason_check', sql`length(trim(${row.reason})) BETWEEN 1 AND 500`),
]);
