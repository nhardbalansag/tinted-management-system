import type { StockUnitCode } from './materials.js';
import type { VehicleBody, WindowPosition } from './vehicles.js';
import type { SupplyUsage } from './calculator.js';

export const pricingMethods = {
  markup: 'Percentage markup',
  margin: 'Target profit margin',
  fixedProfit: 'Fixed profit',
  manual: 'Manual selling price',
} as const;

export const serviceCoverage = {
  all: 'All selected windows',
  positions: 'Specified window positions',
  none: 'Labor and supplies only',
} as const;

export const pricingWarnings = {
  belowCost: 'The selling price is below cost.',
  belowMinimum: 'Profit is below the configured minimum.',
  discountLimit: 'The discount exceeds the configured limit.',
} as const;

export type PricingMethod = keyof typeof pricingMethods;
export type ServiceCoverage = keyof typeof serviceCoverage;
export type PricingWarning = keyof typeof pricingWarnings;

export interface PricingRule {
  method: PricingMethod;
  value: number;
}

export interface PricingDefaults {
  rule: PricingRule;
  minimumProfitCentavos: number;
  maxDiscountBasisPoints: number;
  roundingCentavos: number;
}

export interface ServiceDiscount {
  type: 'percent' | 'fixed';
  value: number;
}

export interface LaborRateInput {
  name: string;
  hourlyCentavos: number;
}

export interface LaborRate extends LaborRateInput {
  id: number;
}

export interface ServiceInput {
  name: string;
  description: string;
  coverage: ServiceCoverage;
  positions: WindowPosition[];
  includeOptional: boolean;
  filmId: number | null;
  wasteBasisPoints: number;
  allowRotation: boolean;
  consumables: SupplyUsage[];
  laborRateId: number | null;
  laborMinutes: number;
  equipmentCentavos: number;
  additionalCentavos: number;
  overhead: { type: 'fixed' | 'percent'; value: number };
  rule: PricingRule | null;
  vehicleRates: { vehicleId: number; rule: PricingRule }[];
}

export interface ServiceSummary {
  id: number;
  name: string;
  description: string;
  coverage: ServiceCoverage;
  laborMinutes: number;
  rule: PricingRule | null;
}

export interface ServicePackage extends ServiceInput {
  id: number;
  revision: number;
}

export interface ServiceOptions {
  films: { id: number; code: string; name: string }[];
  supplies: { id: number; code: string; name: string; stockUnit: StockUnitCode }[];
  laborRates: LaborRate[];
  vehicles: {
    id: number; makeName: string; modelName: string; name: string; yearFrom: number; yearTo: number; body: VehicleBody;
  }[];
}

export interface ServicePreviewInput {
  draft: ServiceInput;
  vehicleId: number | null;
  discount: ServiceDiscount;
}

export interface ServiceCosts {
  filmCentavos: number;
  supplyCentavos: number;
  laborCentavos: number;
  equipmentCentavos: number;
  additionalCentavos: number;
  overheadCentavos: number;
  totalCentavos: number;
}

export interface ServicePrice {
  rule: PricingRule;
  listCentavos: number;
  discountCentavos: number;
  sellingCentavos: number;
  profitCentavos: number;
  markupBasisPoints: number | null;
  marginBasisPoints: number | null;
  warnings: PricingWarning[];
}

export interface ServicePreview {
  cost: ServiceCosts;
  price: ServicePrice;
  ruleSource: 'default' | 'package' | 'vehicle';
  windowPieces: number;
  glassAreaMm2: number;
  stockMaterialCentavos: number | null;
  shortages: string[];
}
