import { describe, expect, it } from 'vitest';
import { calculateServiceCosts, calculateServicePrice } from '@tint/calculation-engine';
import type { PricingDefaults } from '@tint/shared-types';

const defaults: PricingDefaults = {
  rule: { method: 'markup', value: 5000 }, minimumProfitCentavos: 0, maxDiscountBasisPoints: 10000, roundingCentavos: 1,
};
const noDiscount = { type: 'percent' as const, value: 0 };

describe('service costing and pricing', () => {
  it('matches the documented ₱2,400 full tint costing and the 50% markup example', () => {
    const cost = calculateServiceCosts({
      filmCentavos: 150000, supplyCentavos: 15000, hourlyCentavos: 30000, laborMinutes: 120,
      equipmentCentavos: 0, additionalCentavos: 0, overhead: { type: 'fixed', value: 15000 },
    });
    expect(cost).toMatchObject({ laborCentavos: 60000, overheadCentavos: 15000, totalCentavos: 240000 });
    expect(calculateServicePrice(cost.totalCentavos, defaults.rule, defaults, noDiscount)).toMatchObject({
      sellingCentavos: 360000, profitCentavos: 120000, markupBasisPoints: 5000, marginBasisPoints: 3333, warnings: [],
    });
  });

  it('calculates target margin, fixed profit and manual pricing independently', () => {
    const cases = [
      [{ method: 'margin', value: 2500 }, 320000, 80000, 2500],
      [{ method: 'fixedProfit', value: 50000 }, 290000, 50000, 1724],
      [{ method: 'manual', value: 300000 }, 300000, 60000, 2000],
    ] as const;
    for (const [rule, sellingCentavos, profitCentavos, marginBasisPoints] of cases) {
      expect(calculateServicePrice(240000, rule, defaults, noDiscount)).toMatchObject({
        sellingCentavos, profitCentavos, marginBasisPoints,
      });
    }
  });

  it('rounds the list price before a percentage or fixed discount and warns from the discounted result', () => {
    const policy = { ...defaults, roundingCentavos: 5000, minimumProfitCentavos: 35000, maxDiscountBasisPoints: 1500 };
    const rule = { method: 'manual' as const, value: 319000 };
    expect(calculateServicePrice(250000, rule, policy, { type: 'percent', value: 2000 })).toMatchObject({
      listCentavos: 320000, discountCentavos: 64000, sellingCentavos: 256000, profitCentavos: 6000,
      warnings: ['belowMinimum', 'discountLimit'],
    });
    expect(calculateServicePrice(250000, rule, policy, { type: 'fixed', value: 80000 })).toMatchObject({
      sellingCentavos: 240000, profitCentavos: -10000, warnings: ['belowCost', 'belowMinimum', 'discountLimit'],
    });
    expect(() => calculateServicePrice(250000, rule, policy, { type: 'fixed', value: 320001 }))
      .toThrow(/discount exceeds the rounded list price/);
  });

  it('rounds labor and percentage overhead using integer centavos and represents undefined rates', () => {
    const costs = calculateServiceCosts({
      filmCentavos: 100, supplyCentavos: 100, hourlyCentavos: 100, laborMinutes: 1,
      equipmentCentavos: 10, additionalCentavos: 10, overhead: { type: 'percent', value: 500 },
    });
    expect(costs).toMatchObject({ laborCentavos: 2, overheadCentavos: 11, totalCentavos: 233 });
    expect(calculateServicePrice(0, defaults.rule, defaults, noDiscount)).toMatchObject({
      sellingCentavos: 0, markupBasisPoints: null, marginBasisPoints: null,
    });
  });
});
