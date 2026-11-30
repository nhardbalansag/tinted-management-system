import { roundCentavos } from './money.js';

export type DecimalPlaces = 0 | 1 | 2 | 3;

/** Convert decimal text into integer base units without binary floating-point rounding. */
export function parseDecimalUnits(text: string, decimalPlaces: DecimalPlaces): number | null {
  const parts = /^(\d*)(?:\.(\d*))?$/.exec(text.trim());
  if (!parts) return null;
  const [, whole = '', fraction = ''] = parts;
  if (!whole && !fraction) return null;
  if (fraction.length > decimalPlaces || whole.length > 16) return null;
  const scaled = Number(whole + fraction.padEnd(decimalPlaces, '0'));
  return Number.isSafeInteger(scaled) ? scaled : null;
}

export function decimalUnitInput(value: number | null, places: DecimalPlaces): string {
  if (value === null) return '';
  return (value / 10 ** places).toFixed(places).replace(/(\.\d*?)0+$|\.0+$/, '$1').replace(/\.$/, '');
}

interface MaterialCostInputs {
  purchaseCostCentavos: number;
  purchaseQuantityBase: number;
  stockUnit: 'mm' | 'ml' | 'piece';
  rollWidthMm: number | null;
}

/** Per meter, liter or piece, plus a square-meter rate for rectangular film rolls. */
export function calculateMaterialCosting(input: MaterialCostInputs) {
  const cost = BigInt(input.purchaseCostCentavos);
  const quantity = BigInt(input.purchaseQuantityBase);
  const displayScale = input.stockUnit === 'piece' ? 1n : 1000n;
  const areaMm2 = input.rollWidthMm === null ? null : input.rollWidthMm * input.purchaseQuantityBase;
  return {
    unitCostCentavos: roundCentavos(cost * displayScale, quantity),
    areaMm2,
    costPerSquareMeterCentavos: areaMm2 === null
      ? null
      : roundCentavos(cost * 1_000_000n, BigInt(areaMm2)),
  };
}
