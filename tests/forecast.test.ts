import { describe, expect, it } from 'vitest';
import { calculateForecast } from '@tint/calculation-engine';
import { forecastLimits } from '@tint/shared-types';
import type { ForecastInput } from '@tint/shared-types';
import { forecastInputSchema } from '@tint/validation';

const assumptions: ForecastInput = {
  fixedExpensesCentavos: 1_500_000,
  sellingPriceCentavos: 350_000,
  variableCostCentavos: 200_000,
  targetProfitCentavos: 5_000_000,
  vehicles: 30,
  growthBasisPoints: 0,
};

describe('financial forecasting', () => {
  it('matches the documented break-even, monthly target and annual projection', () => {
    const forecast = calculateForecast(assumptions);
    expect(forecast).toMatchObject({ contributionCentavos: 150_000, breakEvenVehicles: 10, targetVehicles: 44 });
    expect(forecast.months).toHaveLength(12);
    expect(forecast.months[0]).toEqual({
      month: 1, vehicles: 30, revenueCentavos: 10_500_000, variableCostsCentavos: 6_000_000,
      fixedExpensesCentavos: 1_500_000, operatingProfitCentavos: 3_000_000,
    });
    expect(forecast.annual).toEqual({
      vehicles: 360, revenueCentavos: 126_000_000, variableCostsCentavos: 72_000_000,
      fixedExpensesCentavos: 18_000_000, operatingProfitCentavos: 36_000_000,
    });
    expect(calculateForecast({ ...assumptions, vehicles: 43 }).months[0]?.operatingProfitCentavos).toBe(4_950_000);
    expect(calculateForecast({ ...assumptions, vehicles: 44 }).months[0]?.operatingProfitCentavos).toBe(5_100_000);
  });

  it('compounds from first-month volume before rounding vehicles and reconciles the annual total', () => {
    const rising = calculateForecast({ ...assumptions, vehicles: 5, growthBasisPoints: 1000 });
    expect(rising.months.map(({ vehicles }) => vehicles)).toEqual([5, 6, 6, 7, 7, 8, 9, 10, 11, 12, 13, 14]);
    expect(rising.annual).toMatchObject({ vehicles: 108, operatingProfitCentavos: -1_800_000 });

    const falling = calculateForecast({ ...assumptions, vehicles: 30, growthBasisPoints: -1000 });
    expect(falling.months.map(({ vehicles }) => vehicles)).toEqual([30, 27, 24, 22, 20, 18, 16, 14, 13, 12, 10, 9]);
    expect(falling.annual).toMatchObject({ vehicles: 215, operatingProfitCentavos: 14_250_000 });

    const stopped = calculateForecast({ ...assumptions, growthBasisPoints: -10000 });
    expect(stopped.months.slice(1).every((month) => month.vehicles === 0 && month.operatingProfitCentavos === -1_500_000)).toBe(true);
    expect(stopped.annual).toMatchObject({ vehicles: 30, operatingProfitCentavos: -13_500_000 });
  });

  it('represents impossible targets and recognizes zero vehicles when zero profit already suffices', () => {
    const zeroContribution = calculateForecast({ ...assumptions, variableCostCentavos: assumptions.sellingPriceCentavos });
    expect(zeroContribution).toMatchObject({ contributionCentavos: 0, breakEvenVehicles: null, targetVehicles: null });
    expect(zeroContribution.annual.operatingProfitCentavos).toBe(-18_000_000);

    const negative = calculateForecast({ ...assumptions, sellingPriceCentavos: 100_000 });
    expect(negative).toMatchObject({ contributionCentavos: -100_000, breakEvenVehicles: null, targetVehicles: null });
    expect(negative.months[0]?.operatingProfitCentavos).toBe(-4_500_000);

    const noFixedCosts = calculateForecast({ ...assumptions, fixedExpensesCentavos: 0, variableCostCentavos: 600_000 });
    expect(noFixedCosts).toMatchObject({ breakEvenVehicles: 0, targetVehicles: null });
    const empty = calculateForecast({ ...assumptions, fixedExpensesCentavos: 0, targetProfitCentavos: 0, vehicles: 0, growthBasisPoints: 2000 });
    expect(empty).toMatchObject({ breakEvenVehicles: 0, targetVehicles: 0, annual: { vehicles: 0, operatingProfitCentavos: 0 } });
  });

  it('validates bounded whole centavos, whole vehicles and basis points and preserves exact maximum totals', () => {
    const { firstMonthVehicles: vehicles, amountCentavos, maximumGrowthBasisPoints: growthBasisPoints } = forecastLimits;
    for (const invalid of [
      { fixedExpensesCentavos: -1 }, { targetProfitCentavos: 1.5 }, { sellingPriceCentavos: '3500' },
      { variableCostCentavos: amountCentavos + 1 }, { vehicles: 1.5 }, { vehicles: vehicles + 1 },
      { growthBasisPoints: growthBasisPoints + 1 }, { growthBasisPoints: -10001 }, { growthBasisPoints: 10.5 },
      { year: 2026 },
    ]) {
      expect(forecastInputSchema.safeParse({ ...assumptions, ...invalid }).success).toBe(false);
    }

    const boundary = forecastInputSchema.parse({
      ...assumptions, sellingPriceCentavos: amountCentavos, variableCostCentavos: 0, vehicles, growthBasisPoints,
    });
    const { annual } = calculateForecast(boundary);
    expect(Number.isSafeInteger(annual.revenueCentavos)).toBe(true);
    expect(BigInt(annual.revenueCentavos)).toBe(BigInt(annual.vehicles) * BigInt(amountCentavos));
    expect(annual.operatingProfitCentavos).toBe(annual.revenueCentavos - annual.fixedExpensesCentavos);
    expect(calculateForecast({ ...assumptions, sellingPriceCentavos: 2, variableCostCentavos: 1, fixedExpensesCentavos: 1,
      targetProfitCentavos: 1, vehicles: 3 }).months[0]?.operatingProfitCentavos).toBe(2);
  });
});
