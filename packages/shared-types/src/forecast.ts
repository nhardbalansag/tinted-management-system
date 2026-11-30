export const forecastLimits = {
  amountCentavos: 9_000_000_000,
  firstMonthVehicles: 10_000,
  minimumGrowthBasisPoints: -10_000,
  maximumGrowthBasisPoints: 2_500,
} as const;

export interface ForecastInput {
  fixedExpensesCentavos: number;
  sellingPriceCentavos: number;
  variableCostCentavos: number;
  targetProfitCentavos: number;
  vehicles: number;
  growthBasisPoints: number;
}

export interface ForecastTotals {
  vehicles: number;
  revenueCentavos: number;
  variableCostsCentavos: number;
  fixedExpensesCentavos: number;
  operatingProfitCentavos: number;
}

export interface FinancialForecast {
  contributionCentavos: number;
  breakEvenVehicles: number | null;
  targetVehicles: number | null;
  months: (ForecastTotals & { month: number })[];
  annual: ForecastTotals;
}
