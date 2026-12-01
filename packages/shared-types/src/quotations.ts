import type { EstimateWindow, PlannedCalculation } from './calculator.js';
import type { StockUnitCode } from './materials.js';
import type { VehicleBody } from './vehicles.js';
import type { LaborRate, PricingDefaults, ServiceDiscount, ServicePackage, ServicePreview } from './services.js';

export const quotationStatuses = {
  draft: 'Draft',
  issued: 'Issued',
  approved: 'Approved',
  declined: 'Declined',
} as const;

export type QuotationStatus = keyof typeof quotationStatuses;
export type QuotationDecisionKind = 'approved' | 'declined';
export const quotationLimits = { lines: 12, terms: 2500, warranty: 1500, shopContact: 300 } as const;

export interface QuotationLineInput {
  packageId: number;
  discount: ServiceDiscount;
}

export interface QuotationInput {
  customerId: number;
  customerVehicleId: number | null;
  templateId: number | null;
  shopName: string;
  shopContact: string;
  validUntil: string | null;
  terms: string;
  warranty: string;
  lines: QuotationLineInput[];
}

export interface QuotationMaterialSnapshot {
  id: number;
  code: string;
  name: string;
  supplier: string | null;
  purchaseCostCentavos: number;
  purchaseQuantityBase: number;
  stockUnit: StockUnitCode;
  rollWidthMm: number | null;
}

export interface QuotationLineEstimate {
  service: ServicePackage;
  discount: ServiceDiscount;
  coverage: string;
  estimate: ServicePreview;
  labor: LaborRate | null;
  windows: EstimateWindow[];
  plan: PlannedCalculation;
  materials: QuotationMaterialSnapshot[];
}

export interface QuotationTotals {
  listCentavos: number;
  discountCentavos: number;
  sellingCentavos: number;
  costCentavos: number;
  profitCentavos: number;
  markupBasisPoints: number | null;
  marginBasisPoints: number | null;
  stockMaterialCentavos: number | null;
}

export interface QuotationSnapshot {
  schemaVersion: 1;
  customer: { id: number; name: string };
  customerVehicleId: number | null;
  vehicle: { label: string; plate: string | null } | null;
  templateId: number | null;
  vehicleBody?: VehicleBody | null;
  templateRevision?: number | null;
  offer: Omit<QuotationInput, 'lines' | 'customerId' | 'customerVehicleId' | 'templateId'>;
  pricingDefaults: PricingDefaults;
  lines: QuotationLineEstimate[];
  totals: QuotationTotals;
}

export interface QuotationEstimate {
  snapshot: QuotationSnapshot;
  token: string;
}

export interface QuotationDecision {
  outcome: QuotationDecisionKind;
  recordedAt: number;
  reference: string;
}

export interface QuotationVersionSummary {
  version: number;
  issuedAt: number;
  issuedOn: string;
  sellingCentavos: number;
  validUntil: string;
  decision: QuotationDecision | null;
}

export interface QuotationVersion extends QuotationVersionSummary {
  number: string;
  snapshot: QuotationSnapshot;
}

export interface QuotationSummary {
  id: number;
  number: string | null;
  customerName: string;
  status: QuotationStatus;
  latestVersion: number;
  updatedAt: number;
  sellingCentavos: number | null;
}

export interface QuotationDetail extends Omit<QuotationSummary, 'sellingCentavos'> {
  revision: number;
  draft: QuotationInput;
  versions: QuotationVersionSummary[];
}
