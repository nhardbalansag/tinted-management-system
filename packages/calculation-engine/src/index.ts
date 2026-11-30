/**
 * Rounds an exact fractional centavo half away from zero. Use bigint for
 * intermediate arithmetic and convert to a safe number at the storage boundary.
 */
export function roundCentavos(numerator: bigint, denominator: bigint): number {
  if (denominator <= 0n) {
    throw new RangeError('The denominator must be positive');
  }

  const absolute = numerator < 0n ? -numerator : numerator;
  const rounded = (2n * absolute + denominator) / (2n * denominator);
  const amount = Number(numerator < 0n ? -rounded : rounded);
  if (!Number.isSafeInteger(amount)) {
    throw new RangeError('The centavo amount exceeds the safe integer range');
  }
  return amount;
}
