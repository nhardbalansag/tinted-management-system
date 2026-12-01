import { z } from 'zod';
import {
  calculatorLimits, materialLimits, quotationLimits, vehicleBodies, vehicleLimits, windowPositions,
} from '@tint/shared-types';
import type { CutPlan, CutPlanPlacement, VehicleBody, VehiclePatternFile, WindowPosition } from '@tint/shared-types';
import { catalogIdSchema } from './materials.js';

const id = catalogIdSchema;
const name = z.string().min(1).max(120);
const range = (max: number) => z.number().int().min(1).max(max);
const nonnegativeLength = z.number().int().min(0).max(materialLimits.rollLengthMm);
const position = z.enum(Object.keys(windowPositions) as WindowPosition[]);
const dimensions = {
  glassWidthMm: range(vehicleLimits.dimensionMm),
  glassHeightMm: range(vehicleLimits.dimensionMm),
  allowanceMm: z.number().int().min(0).max(500),
  quantity: range(50),
};
const header = {
  schemaVersion: z.literal(1), units: z.literal('mm'), geometry: z.literal('rectangular-blank'),
};
const patternLimit = vehicleLimits.windows * quotationLimits.lines;
const sheetLimit = calculatorLimits.pieces * quotationLimits.lines;

const placement = z.strictObject({
  patternId: id, acrossMm: nonnegativeLength, alongMm: nonnegativeLength,
  widthMm: range(materialLimits.rollWidthMm), lengthMm: range(materialLimits.rollLengthMm),
  rotation: z.union([z.literal(0), z.literal(90)]),
});

function overlaps(a: CutPlanPlacement, b: CutPlanPlacement) {
  return a.acrossMm < b.acrossMm + b.widthMm && b.acrossMm < a.acrossMm + a.widthMm
    && a.alongMm < b.alongMm + b.lengthMm && b.alongMm < a.alongMm + a.lengthMm;
}

function uniqueIds(rows: { id: number }[]) {
  return new Set(rows.map(({ id }) => id)).size === rows.length;
}

export const cutPlanSchema = z.strictObject({
  ...header,
  kind: z.literal('tint-cut-plan'),
  axes: z.strictObject({ origin: z.literal('top-left'), x: z.literal('across-film'), y: z.literal('along-feed') }),
  jobId: id, planRevision: id, quotationVersion: id, createdAt: id,
  template: z.strictObject({ id, revision: id.nullable() }).nullable(),
  films: z.array(z.strictObject({ id, code: name, name })).min(1).max(patternLimit),
  patterns: z.array(z.strictObject({
    ...dimensions,
    id, name, serviceId: id, serviceName: name, windowId: id.nullable(), position: position.nullable(),
    filmId: id, allowRotation: z.boolean(),
  })).min(1).max(patternLimit),
  sheets: z.array(z.strictObject({
    id, filmId: id,
    source: z.strictObject({ kind: z.enum(['roll', 'remnant']), id, offsetAlongMm: nonnegativeLength }),
    widthMm: range(materialLimits.rollWidthMm), lengthMm: range(materialLimits.rollLengthMm),
    layoutLengthMm: range(materialLimits.rollLengthMm), bufferLengthMm: nonnegativeLength,
    placements: z.array(placement).min(1).max(calculatorLimits.pieces),
  })).max(sheetLimit),
  unplaced: z.array(z.strictObject({ patternId: id, quantity: range(50) })).max(patternLimit),
}).superRefine((plan, ctx) => {
  const issue = (message: string, path: (number | string)[] = []) => ctx.addIssue({ code: 'custom', message, path });
  if (!uniqueIds(plan.films) || !uniqueIds(plan.patterns) || !uniqueIds(plan.sheets)) issue('Film, pattern and sheet identifiers must be unique.');
  const films = new Set(plan.films.map(({ id }) => id));
  const patterns = new Map(plan.patterns.map((pattern) => [pattern.id, pattern]));
  const missing = new Map(plan.unplaced.map(({ patternId, quantity }) => [patternId, quantity]));
  if (missing.size !== plan.unplaced.length || [...missing.keys()].some((id) => !patterns.has(id))) {
    issue('Unplaced quantities must refer to unique known patterns.', ['unplaced']);
  }

  const counts = new Map<number, number>();
  const stock = new Map<string, { nextOffset: number; widthMm: number; filmId: number }>();
  for (const [index, sheet] of plan.sheets.entries()) {
    const path = ['sheets', index];
    const { source, layoutLengthMm, widthMm, lengthMm, filmId, bufferLengthMm, placements } = sheet;
    const key = source.kind + ':' + source.id;
    const prior = stock.get(key);
    if (!films.has(filmId) || source.offsetAlongMm !== (prior?.nextOffset ?? 0) ||
      (prior && (source.kind === 'remnant' || prior.filmId !== filmId || prior.widthMm !== widthMm)) ||
      source.offsetAlongMm + lengthMm > materialLimits.rollLengthMm) {
      issue('Sheet stock sections must be consecutive, compatible and within the supported length.', path);
    }
    stock.set(key, { nextOffset: source.offsetAlongMm + lengthMm, widthMm, filmId });
    if (layoutLengthMm > lengthMm || bufferLengthMm !== (source.kind === 'roll' ? lengthMm - layoutLengthMm : 0)) {
      issue('Sheet layout length or waste buffer is invalid.', path);
    }

    let laidOutLength = 0;
    const earlier: CutPlanPlacement[] = [];
    for (const [pieceIndex, piece] of placements.entries()) {
      const pattern = patterns.get(piece.patternId);
      const piecePath = [...path, 'placements', pieceIndex];
      const bottom = piece.alongMm + piece.lengthMm;
      laidOutLength = Math.max(laidOutLength, bottom);
      if (piece.acrossMm + piece.widthMm > widthMm || bottom > layoutLengthMm) {
        issue('The piece extends outside the sheet layout.', piecePath);
      }
      if (earlier.some((other) => overlaps(piece, other))) issue('The pieces overlap.', piecePath);
      earlier.push(piece);
      if (!pattern || pattern.filmId !== filmId) {
        issue('The piece has an unknown or incompatible film pattern.', piecePath);
        continue;
      }
      counts.set(pattern.id, (counts.get(pattern.id) ?? 0) + 1);
      const width = pattern.glassWidthMm + 2 * pattern.allowanceMm;
      const height = pattern.glassHeightMm + 2 * pattern.allowanceMm;
      const rotated = piece.rotation === 90;
      if ((rotated && !pattern.allowRotation) || piece.widthMm !== (rotated ? height : width) ||
        piece.lengthMm !== (rotated ? width : height)) {
        issue('The piece dimensions or rotation do not match the approved window and allowance.', piecePath);
      }
    }
    if (laidOutLength !== layoutLengthMm) issue('The layout length must match the end of the last piece.', path);
  }

  for (const [index, pattern] of plan.patterns.entries()) {
    if (!films.has(pattern.filmId) || (counts.get(pattern.id) ?? 0) + (missing.get(pattern.id) ?? 0) !== pattern.quantity) {
      issue('Placed and unplaced piece counts must match each approved film pattern.', ['patterns', index]);
    }
  }
}) satisfies z.ZodType<CutPlan>;

export const cutPlanExportSchema = cutPlanSchema.refine((plan) => !plan.unplaced.length, {
  message: 'Every required piece must fit before export.', path: ['unplaced'],
});

export const vehiclePatternFileSchema = z.strictObject({
  ...header,
  kind: z.literal('tint-vehicle-pattern'),
  rotationPolicy: z.literal('service-defined'),
  template: z.strictObject({
    id, revision: id, make: name, model: name, name: z.string().max(120), generation: z.string().max(120),
    body: z.enum(Object.keys(vehicleBodies) as VehicleBody[]),
    yearFrom: z.number().int().min(vehicleLimits.firstYear).max(vehicleLimits.lastYear),
    yearTo: z.number().int().min(vehicleLimits.firstYear).max(vehicleLimits.lastYear),
  }).refine(({ yearFrom, yearTo }) => yearFrom <= yearTo, 'The model year range is invalid.'),
  windows: z.array(z.strictObject({
    ...dimensions,
    id, name, position, optional: z.boolean(), recommendedFilmId: id.nullable(),
    vltBasisPoints: z.number().int().min(0).max(10_000).nullable(),
  })).min(1).max(vehicleLimits.windows).refine(uniqueIds, 'Window identifiers must be unique.'),
}) satisfies z.ZodType<VehiclePatternFile>;
