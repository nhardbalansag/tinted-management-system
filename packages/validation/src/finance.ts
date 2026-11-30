import { z } from 'zod';
import { jobStatuses, materialLimits, paymentKinds, paymentMethods, reportPeriods } from '@tint/shared-types';
import type {
  Expense, ExpenseCategory, ExpenseInput, ExpenseReversalInput, JobAccountSummary, JobStatus,
  PaymentInput, PaymentKind, PaymentMethod, PaymentRefundInput, SupplierPaymentInput,
} from '@tint/shared-types';
import { catalogIdSchema, catalogQuerySchema } from './materials.js';

const businessDate = z.iso.date('Enter a valid date.');
const integerCentavos = z.number().int();
const amount = integerCentavos.min(1, 'Enter an amount greater than zero.').max(materialLimits.purchaseCostCentavos);
const reason = z.string().trim().min(1, 'Enter a reason for the record.').max(500);
const requestId = z.uuid();
const method = z.enum(Object.keys(paymentMethods) as PaymentMethod[]);
const kind = z.enum(Object.keys(paymentKinds) as PaymentKind[]);

const cashInput = z.strictObject({
  requestId, amountCentavos: amount, occurredOn: businessDate, method,
  reference: z.string().trim().max(120),
});

export const paymentInputSchema = cashInput.extend({ kind, note: z.string().trim().max(500) }) satisfies z.ZodType<PaymentInput>;
export const supplierPaymentInputSchema = paymentInputSchema.omit({ kind: true }) satisfies z.ZodType<SupplierPaymentInput>;
export const refundInputSchema = cashInput.extend({ reason }) satisfies z.ZodType<PaymentRefundInput>;
export const expenseInputSchema = cashInput.extend({
  categoryId: catalogIdSchema,
  description: z.string().trim().min(1, 'Enter a description.').max(160),
  payee: z.string().trim().max(120),
  note: z.string().trim().max(500),
}) satisfies z.ZodType<ExpenseInput>;
export const expenseReversalInputSchema = z.strictObject({
  requestId, occurredOn: businessDate, reason,
}) satisfies z.ZodType<ExpenseReversalInput>;
export const expenseCategoryInputSchema = z.strictObject({
  name: z.string().trim().min(1, 'Enter a category name.').max(80),
});
export const expenseCategorySchema = expenseCategoryInputSchema.extend({ id: catalogIdSchema }) satisfies z.ZodType<ExpenseCategory>;

export const accountQuerySchema = catalogQuerySchema.extend({ filter: z.enum(['all', 'due', 'refundDue']).default('all') });
export const expenseQuerySchema = catalogQuerySchema.extend({
  categoryId: z.string().regex(/^\d+$/).transform(Number).pipe(catalogIdSchema).optional(),
});
export const cashQuerySchema = catalogQuerySchema.extend({
  from: businessDate.optional(), to: businessDate.optional(),
}).refine(({ from, to }) => !from || !to || from <= to, 'The start date must be on or before the end date.');

export const reportQuerySchema = z.strictObject({
  from: businessDate.optional(), to: businessDate.optional(), period: z.enum(reportPeriods).default('day'),
}).refine(({ from, to }) => !from || !to || from <= to, 'The start date must be on or before the end date.');

export const jobAccountSummarySchema = z.object({
  id: catalogIdSchema,
  number: z.string(),
  quotationNumber: z.string(),
  customerName: z.string(),
  vehicleLabel: z.string(),
  status: z.enum(Object.keys(jobStatuses) as JobStatus[]),
  salesCentavos: integerCentavos.nonnegative(),
  receivedCentavos: integerCentavos.nonnegative(),
  refundedCentavos: integerCentavos.nonnegative(),
  netReceivedCentavos: integerCentavos.nonnegative(),
  dueCentavos: integerCentavos.nonnegative(),
  refundDueCentavos: integerCentavos.nonnegative(),
}) satisfies z.ZodType<JobAccountSummary>;

export const expenseSchema = expenseInputSchema.omit({ requestId: true }).extend({
  id: catalogIdSchema,
  categoryName: z.string(),
  postedAt: catalogIdSchema,
  reversal: expenseReversalInputSchema.omit({ requestId: true }).extend({ postedAt: catalogIdSchema }).nullable(),
}) satisfies z.ZodType<Expense>;
