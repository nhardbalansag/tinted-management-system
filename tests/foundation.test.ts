import { isAbsolute } from 'node:path';
import { describe, expect, it } from 'vitest';
import { roundCentavos } from '@tint/calculation-engine';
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
