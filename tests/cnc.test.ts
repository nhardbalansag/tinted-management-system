import { describe, expect, it } from 'vitest';
import type { CutPlan, VehiclePatternFile } from '@tint/shared-types';
import { cutPlanExportSchema, cutPlanSchema, vehiclePatternFileSchema } from '@tint/validation';

const plan: CutPlan = {
  kind: 'tint-cut-plan', schemaVersion: 1, units: 'mm', geometry: 'rectangular-blank',
  axes: { origin: 'top-left', x: 'across-film', y: 'along-feed' },
  jobId: 1, planRevision: 2, quotationVersion: 1, createdAt: 1796025600000, template: { id: 10, revision: 1 },
  films: [{ id: 4, code: 'SYNTH', name: 'Synthetic film' }],
  patterns: [{
    id: 1, name: 'Synthetic pane', serviceId: 7, serviceName: 'Synthetic tint install', windowId: 11, position: 'frontSide',
    filmId: 4, glassWidthMm: 1200, glassHeightMm: 400, allowanceMm: 10, quantity: 2, allowRotation: true,
  }],
  sheets: [{
    id: 1, source: { id: 8, kind: 'roll', offsetAlongMm: 0 }, filmId: 4, widthMm: 900, lengthMm: 1300, layoutLengthMm: 1220,
    bufferLengthMm: 80, placements: [
      { patternId: 1, acrossMm: 0, alongMm: 0, widthMm: 420, lengthMm: 1220, rotation: 90 },
      { patternId: 1, acrossMm: 420, alongMm: 0, widthMm: 420, lengthMm: 1220, rotation: 90 },
    ],
  }],
  unplaced: [],
};

function withChanges(change: (copy: CutPlan) => void) {
  const copy = structuredClone(plan);
  change(copy);
  return copy;
}

describe('AutoTint offline file contract', () => {
  it('reads complete millimetre geometry, including touching rectangles and allowed 90-degree rotation', () => {
    expect(cutPlanExportSchema.parse(JSON.parse(JSON.stringify(plan)))).toEqual(plan);
    for (const bad of [
      { ...plan, units: 'cm' }, { ...plan, schemaVersion: 2 }, { ...plan, extra: 'unexpected' },
      { ...plan, axes: { ...plan.axes, x: 'along-feed' } },
    ]) expect(cutPlanExportSchema.safeParse(bad).success).toBe(false);
  });

  it('rejects overlaps, alignment in the buffer, mismatched film and dimensions, and forbidden rotation', () => {
    const invalid = [
      withChanges((copy) => { copy.sheets[0]!.placements[1]!.acrossMm = 419; }),
      withChanges((copy) => { copy.sheets[0]!.placements[1]!.acrossMm = 481; }),
      withChanges((copy) => { copy.sheets[0]!.placements[0]!.alongMm = 1; }),
      withChanges((copy) => { copy.sheets[0]!.placements[0]!.widthMm = 421; }),
      withChanges((copy) => { copy.sheets[0]!.placements[0]!.patternId = 2; }),
      withChanges((copy) => { copy.patterns[0]!.filmId = 5; }),
      withChanges((copy) => { copy.patterns[0]!.allowRotation = false; }),
      withChanges((copy) => { copy.patterns[0]!.quantity = 1; }),
      withChanges((copy) => { copy.sheets[0]!.source.offsetAlongMm = 1; }),
      withChanges((copy) => { copy.sheets[0]!.bufferLengthMm = 81; }),
    ];
    for (const file of invalid) expect(cutPlanExportSchema.safeParse(file).success, JSON.stringify(file)).toBe(false);
  });

  it('accepts accounted shortages for review and requires all pieces for export', () => {
    const partial = withChanges((copy) => {
      copy.sheets[0]!.placements.pop();
      copy.unplaced.push({ patternId: 1, quantity: 1 });
    });
    expect(cutPlanSchema.safeParse(partial).success).toBe(true);
    expect(cutPlanExportSchema.safeParse(partial).success).toBe(false);
    partial.unplaced[0]!.quantity = 2;
    expect(cutPlanSchema.safeParse(partial).success).toBe(false);
  });

  it('validates vehicle pattern metadata without assuming rotation from measured dimensions', () => {
    const vehicle: VehiclePatternFile = {
      kind: 'tint-vehicle-pattern', schemaVersion: 1, units: 'mm', geometry: 'rectangular-blank', rotationPolicy: 'service-defined',
      template: { id: 10, revision: 1, make: 'Synthetic make', model: 'Synthetic model', name: '', generation: '',
        body: 'sedan', yearFrom: 2024, yearTo: 2025 },
      windows: [{ id: 11, name: 'Synthetic pane', position: 'frontSide', glassWidthMm: 1200, glassHeightMm: 400, allowanceMm: 10,
        quantity: 2, optional: false, recommendedFilmId: null, vltBasisPoints: null }],
    };
    expect(vehiclePatternFileSchema.parse(vehicle)).toEqual(vehicle);
    expect(vehiclePatternFileSchema.safeParse({ ...vehicle, windows: [...vehicle.windows, ...vehicle.windows] }).success).toBe(false);
    expect(vehiclePatternFileSchema.safeParse({ ...vehicle, template: { ...vehicle.template, yearFrom: 2026 } }).success).toBe(false);
  });
});
