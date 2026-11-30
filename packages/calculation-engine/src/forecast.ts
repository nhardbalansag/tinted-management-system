import type { FinancialForecast, ForecastInput, ForecastTotals } from '@tint/shared-types';
import { roundCentavos } from './money.js';

const monthsPerYear = 12;
const basisPoints = 10_000n;

function minimumVolume(requiredCentavos: number, contributionCentavos: number) {
  if (requiredCentavos === 0) return 0;
  if (contributionCentavos <= 0) return null;
  const required = BigInt(requiredCentavos);
  const contribution = BigInt(contributionCentavos);
  return Number((required + contribution - 1n) / contribution);
}

export function calculateForecast(input: ForecastInput): FinancialForecast {
  const { fixedExpensesCentavos, sellingPriceCentavos, variableCostCentavos, targetProfitCentavos, growthBasisPoints } = input;
  const growthFactor = basisPoints + BigInt(growthBasisPoints);
  const initialVolume = BigInt(input.vehicles);
  const contributionCentavos = sellingPriceCentavos - variableCostCentavos;
  const months = Array.from({ length: monthsPerYear }, (_, index) => {
    const elapsed = BigInt(index);
    // Compound from the starting volume so rounding one month cannot change the next.
    const vehicles = roundCentavos(initialVolume * growthFactor ** elapsed, basisPoints ** elapsed);
    return {
      month: index + 1, vehicles, fixedExpensesCentavos,
      revenueCentavos: vehicles * sellingPriceCentavos,
      variableCostsCentavos: vehicles * variableCostCentavos,
      operatingProfitCentavos: vehicles * contributionCentavos - fixedExpensesCentavos,
    };
  });
  const annual = months.reduce<ForecastTotals>((total, month) => ({
    vehicles: total.vehicles + month.vehicles,
    revenueCentavos: total.revenueCentavos + month.revenueCentavos,
    variableCostsCentavos: total.variableCostsCentavos + month.variableCostsCentavos,
    fixedExpensesCentavos: total.fixedExpensesCentavos + month.fixedExpensesCentavos,
    operatingProfitCentavos: total.operatingProfitCentavos + month.operatingProfitCentavos,
  }), { vehicles: 0, revenueCentavos: 0, variableCostsCentavos: 0, fixedExpensesCentavos: 0, operatingProfitCentavos: 0 });

  return {
    contributionCentavos,
    breakEvenVehicles: minimumVolume(fixedExpensesCentavos, contributionCentavos),
    targetVehicles: minimumVolume(fixedExpensesCentavos + targetProfitCentavos, contributionCentavos),
    months,
    annual,
  };
}
