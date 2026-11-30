import type { CashTotals } from './finance.js';
import type { StockUnitCode } from './materials.js';

export const reportPeriods = ['day', 'week', 'month', 'year'] as const;
export type ReportPeriod = typeof reportPeriods[number];

export interface ReportRange {
  from: string;
  to: string;
  period: ReportPeriod;
}

export interface OperatingResult {
  salesCentavos: number;
  materialCentavos: number;
  laborCentavos: number;
  grossCentavos: number;
  expensesCentavos: number;
  lossesCentavos: number;
  netCentavos: number;
}

export interface SalesPeriod {
  date: string;
  completed: number;
  reversed: number;
  salesCentavos: number;
  directCostCentavos: number;
}

export interface ProfitabilityRow {
  key: string;
  label: string;
  salesCentavos: number;
  costCentavos: number;
  profitCentavos: number;
}

export interface InventoryReportRow {
  id: number;
  label: string;
  unit: StockUnitCode;
  quantityBase: number;
  remnantCount: number;
  valueCentavos: number;
  purchasedCentavos: number;
  usedCentavos: number;
  damagedCentavos: number;
  wasteCentavos: number;
}

export interface ExpenseReportRow {
  id: number;
  label: string;
  paidCentavos: number;
  reversedCentavos: number;
  netCentavos: number;
}

export interface ReceivableRow {
  jobId: number;
  number: string;
  customer: string;
  completedOn: string;
  salesCentavos: number;
  paidCentavos: number;
  dueCentavos: number;
}

export interface QuotationConversion {
  issued: number;
  approved: number;
  declined: number;
  pending: number;
  approvalBasisPoints: number | null;
}

export interface FinancialReport {
  range: ReportRange;
  operating: OperatingResult;
  sales: SalesPeriod[];
  cash: CashTotals;
  profitability: {
    services: ProfitabilityRow[];
    vehicleBodies: ProfitabilityRow[];
    vehicleModels: ProfitabilityRow[];
    films: ProfitabilityRow[];
  };
  inventory: InventoryReportRow[];
  expenses: ExpenseReportRow[];
  receivables: ReceivableRow[];
  quotations: QuotationConversion;
}
