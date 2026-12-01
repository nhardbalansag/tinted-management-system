import type { CutPlan, CutPlanPattern, CutPlanSheet, PlannedCalculation, QuotationSnapshot } from '@tint/shared-types';
import { cutPlanSchema } from '@tint/validation';

export interface CutPlanJob {
  id: number;
  revision: number;
  quotationVersion: number;
}

export function buildCutPlan(job: CutPlanJob, snapshot: QuotationSnapshot, calculations: PlannedCalculation[], createdAt: number): CutPlan | null {
  const patterns: CutPlanPattern[] = [];
  const sheets: CutPlanSheet[] = [];
  const usedLengths = new Map<number, number>();
  const placed = new Map<number, number>();

  for (const [index, { service, windows }] of snapshot.lines.entries()) {
    const linePatterns = windows.map((window, offset): CutPlanPattern => ({
      id: patterns.length + offset + 1,
      name: window.name, serviceId: service.id, serviceName: service.name,
      windowId: window.windowId ?? null, position: window.position ?? null, filmId: window.filmId,
      glassWidthMm: window.widthMm, glassHeightMm: window.heightMm, allowanceMm: window.allowanceMm,
      quantity: window.quantity, allowRotation: window.allowRotation,
    }));
    patterns.push(...linePatterns);

    for (const film of calculations[index]!.films) {
      for (const section of film.plans) {
        const offset = section.type === 'roll' ? (usedLengths.get(section.id) ?? 0) : 0;
        const placements = section.pieces.map(({ sourceIndex, acrossMm, alongMm, widthMm, lengthMm, rotated }) => {
          const pattern = sourceIndex === undefined ? undefined : linePatterns[sourceIndex];
          if (!pattern) throw new Error('A packed piece has no source window.');
          placed.set(pattern.id, (placed.get(pattern.id) ?? 0) + 1);
          return { patternId: pattern.id, acrossMm, alongMm, widthMm, lengthMm, rotation: rotated ? 90 as const : 0 as const };
        });
        sheets.push({
          id: sheets.length + 1, filmId: film.id,
          source: { kind: section.type, id: section.id, offsetAlongMm: offset },
          widthMm: section.stockWidthMm, lengthMm: section.drawLengthMm,
          layoutLengthMm: section.layoutLengthMm, bufferLengthMm: section.bufferLengthMm, placements,
        });
        if (section.type === 'roll') usedLengths.set(section.id, offset + section.drawLengthMm);
      }
    }
  }
  if (!patterns.length) return null;

  const filmIds = new Set(patterns.map(({ filmId }) => filmId));
  const films = new Map(snapshot.lines.flatMap(({ materials }) =>
    materials.filter(({ id }) => filmIds.has(id)).map(({ id, code, name }) => [id, { id, code, name }])));
  const unplaced = patterns.flatMap(({ id, quantity }) => {
    const missing = quantity - (placed.get(id) ?? 0);
    return missing ? [{ patternId: id, quantity: missing }] : [];
  });
  return cutPlanSchema.parse({
    kind: 'tint-cut-plan', schemaVersion: 1, units: 'mm', geometry: 'rectangular-blank',
    axes: { origin: 'top-left', x: 'across-film', y: 'along-feed' },
    jobId: job.id, planRevision: job.revision, quotationVersion: job.quotationVersion, createdAt,
    template: snapshot.templateId === null ? null : { id: snapshot.templateId, revision: snapshot.templateRevision ?? null },
    films: [...films.values()], patterns, sheets, unplaced,
  });
}
