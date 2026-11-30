import { z } from 'zod';
import { calculatorLimits, materialLimits, vehicleLimits } from '@tint/shared-types';
import type { CalculatorInput } from '@tint/shared-types';
import { catalogIdSchema } from './materials.js';

const supply = z.strictObject({
  materialId: catalogIdSchema,
  quantityBase: z.number().int().min(1).max(materialLimits.quantityBase),
});

const supplies = z.array(supply).max(calculatorLimits.rows).refine(
  (rows) => new Set(rows.map(({ materialId }) => materialId)).size === rows.length,
  'Enter one quantity per consumable.',
);

const estimatePolicy = {
  supplies,
  wasteBasisPoints: z.number().int().min(0).max(calculatorLimits.wasteBasisPoints),
  minOffcutEdgeMm: z.number().int().min(1).max(calculatorLimits.offcutEdgeMm),
  useRemnants: z.boolean(),
};

const dimension = z.number().int().min(1).max(vehicleLimits.dimensionMm);

const window = z.strictObject({
  name: z.string().trim().min(1).max(100),
  widthMm: dimension,
  heightMm: dimension,
  quantity: z.number().int().min(1).max(50),
  allowanceMm: z.number().int().min(0).max(500),
  filmId: catalogIdSchema,
  allowRotation: z.boolean(),
});

const actualFilm = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('roll'), id: catalogIdSchema, lengthMm: z.number().int().min(1).max(materialLimits.rollLengthMm) }),
  z.strictObject({ type: z.literal('remnant'), id: catalogIdSchema }),
]);

export const calculatorInputSchema = z.discriminatedUnion('mode', [
  z.strictObject({
    mode: z.literal('template'),
    templateId: catalogIdSchema,
    windows: z.array(z.strictObject({ windowId: catalogIdSchema, filmId: catalogIdSchema, allowRotation: z.boolean() }))
      .min(1).max(calculatorLimits.rows).refine(
        (rows) => new Set(rows.map(({ windowId }) => windowId)).size === rows.length, 'Select each template window once.',
      ),
    ...estimatePolicy,
  }),
  z.strictObject({ mode: z.literal('custom'), windows: z.array(window).min(1).max(calculatorLimits.rows), ...estimatePolicy }),
  z.strictObject({ mode: z.literal('actual'), film: z.array(actualFilm).max(calculatorLimits.rows), supplies }),
]).superRefine((input, ctx) => {
  if (input.mode === 'actual') {
    if (!input.film.length && !input.supplies.length) {
      ctx.addIssue({ code: 'custom', message: 'Enter at least one film or consumable usage line.' });
    }
    if (new Set(input.film.map(({ type, id }) => type + ':' + id)).size < input.film.length) {
      ctx.addIssue({ code: 'custom', message: 'Enter one usage line per roll or remnant.' });
    }
  } else if (input.mode === 'custom' && input.windows.reduce((total, row) => total + row.quantity, 0) > calculatorLimits.pieces) {
    ctx.addIssue({ code: 'custom', message: 'An estimate can contain up to 500 pieces.' });
  }
}) satisfies z.ZodType<CalculatorInput>;
