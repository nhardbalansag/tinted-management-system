import { isAbsolute } from 'node:path';
import { describe, expect, it } from 'vitest';
import { calculateMaterialCosting, decimalUnitInput, parseDecimalUnits, roundCentavos } from '@tint/calculation-engine';
import { createOwnerSchema, signInSchema } from '@tint/validation';
import { loadConfig } from '../apps/api/src/config.js';

describe('foundation primitives', () => {
  it('rounds exact fractions half away from zero and rejects unsafe cents', () => {
    expect(roundCentavos(45n, 10n)).toBe(5);
    expect(roundCentavos(-45n, 10n)).toBe(-5);
    expect(roundCentavos(449n, 100n)).toBe(4);
    expect(roundCentavos(0n, 1n)).toBe(0);
    expect(() => roundCentavos(400n, 0n)).toThrow(RangeError);
    expect(() => roundCentavos(BigInt(Number.MAX_SAFE_INTEGER) + 1n, 1n)).toThrow(RangeError);
  });

  it('normalizes owner email and enforces credential boundaries', () => {
    expect(createOwnerSchema.parse({
      email: '  OWNER@example.test ', password: 'practice phrase for tests',
    }).email).toBe('owner@example.test');
    expect(createOwnerSchema.safeParse({ email: 'owner@example.test', password: 'short' }).success).toBe(false);
    expect(signInSchema.safeParse({ email: 'invalid', password: 'a'.repeat(129) }).success).toBe(false);
    expect(signInSchema.safeParse({ email: 'owner@example.test', password: '123456789012', admin: true }).success)
      .toBe(false);
  });

  it('validates runtime settings and derives the built-app origin from the port', () => {
    const defaults = loadConfig({});
    expect(defaults).toMatchObject({
      host: '127.0.0.1', port: 3001, devWebOrigin: 'http://127.0.0.1:5173',
      publicOrigin: 'http://127.0.0.1:3001',
    });
    expect(isAbsolute(defaults.databasePath)).toBe(true);
    expect(loadConfig({ PORT: '3144' }).publicOrigin).toBe('http://127.0.0.1:3144');
    expect(() => loadConfig({ PORT: '99999' })).toThrow();
    expect(() => loadConfig({ PUBLIC_ORIGIN: 'https://tint.example/path' })).toThrow();
  });
});

describe('material quantities and costing', () => {
  it('converts displayed decimal measurements and rejects invalid precision', () => {
    expect(parseDecimalUnits('1.52', 3)).toBe(1520);
    expect(parseDecimalUnits('.005', 3)).toBe(5);
    expect(parseDecimalUnits('9000.05', 2)).toBe(900005);
    expect(parseDecimalUnits('0.005', 2)).toBeNull();
    expect(parseDecimalUnits('2.1', 0)).toBeNull();
    expect(parseDecimalUnits('1e3', 3)).toBeNull();
    expect(parseDecimalUnits('-5', 3)).toBeNull();
    expect(decimalUnitInput(1520, 3)).toBe('1.52');
    expect(decimalUnitInput(900005, 2)).toBe('9000.05');
  });

  it('uses unrounded roll area for film and normalizes supply costs per liter or piece', () => {
    expect(calculateMaterialCosting({
      purchaseCostCentavos: 900000, purchaseQuantityBase: 30000, stockUnit: 'mm', rollWidthMm: 1520,
    })).toEqual({ unitCostCentavos: 30000, areaMm2: 45600000, costPerSquareMeterCentavos: 19737 });
    expect(calculateMaterialCosting({
      purchaseCostCentavos: 40000, purchaseQuantityBase: 5000, stockUnit: 'ml', rollWidthMm: null,
    })).toEqual({ unitCostCentavos: 8000, areaMm2: null, costPerSquareMeterCentavos: null });
    expect(calculateMaterialCosting({
      purchaseCostCentavos: 999, purchaseQuantityBase: 2, stockUnit: 'piece', rollWidthMm: null,
    }).unitCostCentavos).toBe(500);
  });
});
