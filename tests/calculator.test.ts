import { describe, expect, it } from 'vitest';
import { calculateActualUsage, calculateFilmPlan } from '@tint/calculation-engine';
import type { CalculatorStock, EstimateWindow } from '@tint/shared-types';

function stock(): CalculatorStock {
  return {
    films: [
      { id: 1, name: 'Ceramic', code: 'FILM-A', widthMm: 1500, lengthMm: 30000, costCentavos: 900000 },
      { id: 2, name: 'Carbon', code: 'FILM-B', widthMm: 1500, lengthMm: 30000, costCentavos: 600000 },
    ],
    rolls: [{ id: 10, materialId: 1, receivedOn: '2026-11-30', widthMm: 1500, availableBase: 572, originalBase: 1000, originalCostCentavos: 3000 }],
    remnants: [],
    supplies: [{ id: 3, name: 'Solution', code: 'SUP-1', stockUnit: 'ml', quantityBase: 1000, costCentavos: 10000 }],
    supplyLots: [
      { id: 2, materialId: 3, receivedOn: '2026-11-29', availableBase: 500, originalBase: 500, originalCostCentavos: 4000 },
      { id: 3, materialId: 3, receivedOn: '2026-11-28', availableBase: 100, originalBase: 500, originalCostCentavos: 3000 },
    ],
  };
}

const window: EstimateWindow = {
  name: 'Front side glass', filmId: 1, widthMm: 700, heightMm: 500, quantity: 2, allowanceMm: 10, allowRotation: false,
};
const policy = { mode: 'custom' as const, supplies: [], wasteBasisPoints: 1000, minOffcutEdgeMm: 50, useRemnants: true };

describe('film and consumable calculation', () => {
  it('packs padded pieces side by side and costs the draw and waste down to the centavo', () => {
    const result = calculateFilmPlan({ ...policy, windows: [window] }, stock());
    expect(result).toMatchObject({
      glassAreaMm2: 700000, cutAreaMm2: 748800, areaWithWasteMm2: 823680, catalogCostCentavos: 16474, stockCostCentavos: 1716,
    });
    const film = result.films[0]!;
    expect(film.unplaced).toEqual([]);
    expect(film.plans[0]).toMatchObject({
      id: 10, layoutLengthMm: 520, drawLengthMm: 572, bufferLengthMm: 52, areaDrawnMm2: 858000,
      pieces: [{ acrossMm: 0, alongMm: 0, widthMm: 720, lengthMm: 520 }, { acrossMm: 720, alongMm: 0, widthMm: 720, lengthMm: 520 }],
      offcuts: [{ acrossMm: 1440, alongMm: 0, widthMm: 60, lengthMm: 520 }],
    });
    const largerThreshold = calculateFilmPlan({ ...policy, minOffcutEdgeMm: 61, windows: [window] }, stock());
    expect(largerThreshold.films[0]?.plans[0]?.offcuts).toEqual([]);
  });

  it('respects direction, stock-specific width and available length with buffer', () => {
    const input = stock();
    input.rolls = [{ ...input.rolls[0]!, widthMm: 1520, availableBase: 1600, originalBase: 2000 }];
    const wide = { ...window, widthMm: 1550, heightMm: 500, quantity: 1, allowanceMm: 0 };
    const locked = calculateFilmPlan({ ...policy, wasteBasisPoints: 0, windows: [wide] }, input);
    expect(locked.stockCostCentavos).toBeNull();
    expect(locked.films[0]?.unplaced).toHaveLength(1);
    const rotated = { ...wide, allowRotation: true };
    const placed = calculateFilmPlan({ ...policy, wasteBasisPoints: 0, windows: [rotated] }, input);
    expect(placed.films[0]?.plans[0]?.pieces[0]).toMatchObject({ rotated: true, widthMm: 500, lengthMm: 1550 });
    const short = calculateFilmPlan({ ...policy, windows: [rotated] }, input);
    expect(short.films[0]?.unplaced).toHaveLength(1);
  });

  it('uses compatible remnants first, separates films, and charges whole remnants', () => {
    const input = stock();
    input.rolls.push({ ...input.rolls[0]!, id: 20, materialId: 2, availableBase: 600 });
    input.remnants = [
      { id: 1, materialId: 2, widthMm: 400, lengthMm: 500, costCentavos: 40 },
      { id: 2, materialId: 1, widthMm: 400, lengthMm: 500, costCentavos: 51 },
    ];
    const small = { ...window, widthMm: 350, heightMm: 300, allowanceMm: 0, quantity: 1 };
    const result = calculateFilmPlan({ ...policy, windows: [small, { ...small, filmId: 2 }] }, input);
    expect(result.stockCostCentavos).toBe(91);
    expect(result.films.map(({ plans }) => [plans[0]?.type, plans[0]?.id])).toEqual([['remnant', 2], ['remnant', 1]]);
    const rollsOnly = calculateFilmPlan({ ...policy, useRemnants: false, windows: [small] }, input);
    expect(rollsOnly.films[0]?.plans[0]).toMatchObject({ type: 'roll', id: 10 });
  });

  it('caps usage at free stock and rounds from the physical lot balance', () => {
    const input = stock();
    input.rolls = [{ ...input.rolls[0]!, availableBase: 2, physicalBase: 3, originalBase: 3, originalCostCentavos: 1 }];
    const piece = { ...window, widthMm: 1, heightMm: 1, quantity: 1, allowanceMm: 0 };
    const estimate = calculateFilmPlan({ ...policy, windows: [piece], wasteBasisPoints: 0 }, input);
    expect(estimate.stockCostCentavos).toBe(0);
    const actual = calculateActualUsage({ mode: 'actual', film: [{ id: 10, type: 'roll', lengthMm: 1 }], supplies: [] }, input);
    expect(actual.stockCostCentavos).toBe(0);
    expect(() => calculateActualUsage({ mode: 'actual', film: [{ id: 10, type: 'roll', lengthMm: 3 }], supplies: [] }, input))
      .toThrow(/does not have enough length/);
  });

  it('prices actual draw from lot balances and consumes supply estimates in receipt order', () => {
    const input = stock();
    const result = calculateActualUsage({
      mode: 'actual', film: [{ type: 'roll', id: 10, lengthMm: 200 }], supplies: [{ materialId: 3, quantityBase: 225 }],
    }, input);
    expect(result).toMatchObject({ areaDrawnMm2: 300000, stockCostCentavos: 2200, film: [{ costCentavos: 600 }] });
    expect(result.supplies[0]).toMatchObject({
      availableBase: 600, catalogCostCentavos: 2250, stockCostCentavos: 1600,
      lots: [{ id: 3, quantityBase: 100, costCentavos: 600 }, { id: 2, quantityBase: 125, costCentavos: 1000 }],
    });
    const shortage = calculateActualUsage({ mode: 'actual', film: [], supplies: [{ materialId: 3, quantityBase: 601 }] }, input);
    expect(shortage.stockCostCentavos).toBeNull();
    expect(() => calculateActualUsage({ mode: 'actual', film: [{ type: 'roll', id: 10, lengthMm: 573 }], supplies: [] }, input))
      .toThrow(/does not have enough length/);
  });
});
