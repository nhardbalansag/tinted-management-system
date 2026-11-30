import type { JobStatus } from './jobs.js';

export const paymentMethods = {
  cash: 'Cash', bank: 'Bank transfer', eWallet: 'E-wallet', card: 'Card', other: 'Other',
} as const;
export const paymentKinds = { deposit: 'Deposit', payment: 'Payment' } as const;
export const cashEntryKinds = {
  payment: 'Customer receipt', refund: 'Customer refund', expense: 'Operating expense', expenseReversal: 'Expense reversal',
  purchasePayment: 'Supplier payment', purchaseRefund: 'Supplier refund',
} as const;

export type PaymentMethod = keyof typeof paymentMethods;
export type PaymentKind = keyof typeof paymentKinds;
export type CashEntryKind = keyof typeof cashEntryKinds;

export interface CashRecordInput {
  requestId: string;
  amountCentavos: number;
  occurredOn: string;
  method: PaymentMethod;
  reference: string;
}

export interface SupplierPaymentInput extends CashRecordInput {
  note: string;
}

export interface PurchaseAccount {
  id: number;
  supplier: string | null;
  reference: string;
  receivedOn: string;
  totalCentavos: number;
  netPaidCentavos: number;
  dueCentavos: number;
  payments: (Omit<JobPayment, 'kind'>)[];
}

export interface PaymentInput extends CashRecordInput {
  kind: PaymentKind;
  note: string;
}

export interface PaymentRefundInput extends CashRecordInput {
  reason: string;
}

export interface ExpenseInput extends CashRecordInput {
  categoryId: number;
  description: string;
  payee: string;
  note: string;
}

export interface ExpenseReversalInput {
  requestId: string;
  occurredOn: string;
  reason: string;
}

export interface JobPaymentBalance {
  salesCentavos: number;
  receivedCentavos: number;
  refundedCentavos: number;
  netReceivedCentavos: number;
  dueCentavos: number;
  refundDueCentavos: number;
}

export interface JobAccountSummary extends JobPaymentBalance {
  id: number;
  number: string;
  quotationNumber: string;
  customerName: string;
  vehicleLabel: string;
  status: JobStatus;
}

export interface PaymentRefund extends Omit<PaymentRefundInput, 'requestId'> {
  id: number;
  postedAt: number;
}

export interface JobPayment extends Omit<PaymentInput, 'requestId'> {
  id: number;
  postedAt: number;
  refundableCentavos: number;
  refunds: PaymentRefund[];
}

export interface JobAccount extends JobAccountSummary {
  payments: JobPayment[];
}

export interface ExpenseCategory {
  id: number;
  name: string;
}

export interface Expense extends Omit<ExpenseInput, 'requestId'> {
  id: number;
  categoryName: string;
  postedAt: number;
  reversal: (Omit<ExpenseReversalInput, 'requestId'> & { postedAt: number }) | null;
}

export interface CashEntry {
  id: number;
  kind: CashEntryKind;
  title: string;
  account: string;
  jobId: number | null;
  purchaseId: number | null;
  amountCentavos: number;
  occurredOn: string;
  method: PaymentMethod;
  reference: string;
}

export interface CashTotals {
  receivedCentavos: number;
  refundedCentavos: number;
  expenseCentavos: number;
  reversedExpenseCentavos: number;
  supplierPaidCentavos: number;
  supplierRefundedCentavos: number;
  netCentavos: number;
}
