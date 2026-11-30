import type {
  PricingDefaults, PricingRule, PricingWarning, ServiceCosts, ServiceDiscount, ServicePrice,
} from '@tint/shared-types';
import { roundCentavos } from './money.js';

const wholePercent = 10_000n;

export class PricingError extends Error {}

export function calculateServiceCosts(input: {
  filmCentavos: number;
  supplyCentavos: number;
  hourlyCentavos: number;
  laborMinutes: number;
  equipmentCentavos: number;
  additionalCentavos: number;
  overhead: { type: 'fixed' | 'percent'; value: number };
}): ServiceCosts {
  const { filmCentavos, supplyCentavos, equipmentCentavos, additionalCentavos } = input;
  const laborCentavos = roundCentavos(BigInt(input.hourlyCentavos) * BigInt(input.laborMinutes), 60n);
  const direct = [filmCentavos, supplyCentavos, equipmentCentavos, additionalCentavos, laborCentavos]
    .reduce((total, cents) => total + BigInt(cents), 0n);
  const overheadCentavos = input.overhead.type === 'fixed'
    ? input.overhead.value
    : roundCentavos(direct * BigInt(input.overhead.value), wholePercent);
  const totalCentavos = roundCentavos(direct + BigInt(overheadCentavos), 1n);
  return { filmCentavos, supplyCentavos, laborCentavos, equipmentCentavos, additionalCentavos, overheadCentavos, totalCentavos };
}

function targetPrice(cost: bigint, rule: PricingRule) {
  const value = BigInt(rule.value);
  switch (rule.method) {
    case 'markup': return roundCentavos(cost * (wholePercent + value), wholePercent);
    case 'margin': return roundCentavos(cost * wholePercent, wholePercent - value);
    case 'fixedProfit': return roundCentavos(cost + value, 1n);
    case 'manual': return rule.value;
  }
}

export function calculateServicePrice(costCentavos: number, rule: PricingRule, defaults: PricingDefaults, discount: ServiceDiscount): ServicePrice {
  const cost = BigInt(costCentavos);
  const increment = BigInt(defaults.roundingCentavos);
  const list = BigInt(roundCentavos(BigInt(targetPrice(cost, rule)), increment)) * increment;
  const listCentavos = roundCentavos(list, 1n);
  const discountCentavos = discount.type === 'fixed' ? discount.value : roundCentavos(list * BigInt(discount.value), wholePercent);
  if (discountCentavos > listCentavos) throw new PricingError('The discount exceeds the rounded list price.');

  const sellingCentavos = listCentavos - discountCentavos;
  const profitCentavos = sellingCentavos - costCentavos;
  const profit = BigInt(profitCentavos);
  const warnings: PricingWarning[] = [];
  if (profitCentavos < 0) warnings.push('belowCost');
  if (defaults.minimumProfitCentavos > 0 && profitCentavos < defaults.minimumProfitCentavos) warnings.push('belowMinimum');

  const overLimit = discount.type === 'percent'
    ? discount.value > defaults.maxDiscountBasisPoints
    : BigInt(discountCentavos) * wholePercent > list * BigInt(defaults.maxDiscountBasisPoints);
  if (overLimit) warnings.push('discountLimit');

  return {
    rule, listCentavos, discountCentavos, sellingCentavos, profitCentavos, warnings,
    markupBasisPoints: costCentavos ? roundCentavos(profit * wholePercent, cost) : null,
    marginBasisPoints: sellingCentavos ? roundCentavos(profit * wholePercent, BigInt(sellingCentavos)) : null,
  };
}
