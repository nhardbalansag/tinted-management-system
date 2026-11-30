import { z } from 'zod';
import { vehicleBodies, vehicleLimits, windowPositions } from '@tint/shared-types';
import type {
  VehicleBody, VehicleMake, VehicleModel, VehicleOptions, VehicleVariant, VehicleVariantInput, VehicleVariantSummary,
  VehicleWindow, VehicleWindowInput, WindowPosition,
} from '@tint/shared-types';
import { catalogIdSchema, catalogQuerySchema } from './materials.js';

const name = z.string().trim().min(1, 'Enter a name.').max(100);
const body = z.enum(Object.keys(vehicleBodies) as VehicleBody[]);
const position = z.enum(Object.keys(windowPositions) as WindowPosition[]);
const year = z.number().int().min(vehicleLimits.firstYear).max(vehicleLimits.lastYear);
const dimension = z.number().int().min(1).max(vehicleLimits.dimensionMm);
const vlt = z.number().int().min(0).max(10_000).nullable();

export const vehicleQuerySchema = catalogQuerySchema.extend({ body: body.optional(), year: z.coerce.number().pipe(year).optional() });

export const makeInputSchema = z.strictObject({ name });
export const makeSchema = makeInputSchema.extend({ id: catalogIdSchema }) satisfies z.ZodType<VehicleMake>;
export const modelInputSchema = z.strictObject({ name, makeId: catalogIdSchema });
export const modelSchema = modelInputSchema.extend({
  id: catalogIdSchema, makeName: name,
}) satisfies z.ZodType<VehicleModel>;

export const windowInputSchema = z.strictObject({
  id: catalogIdSchema.nullable(),
  name,
  position,
  widthMm: dimension,
  heightMm: dimension,
  quantity: z.number().int().min(1).max(50),
  allowanceMm: z.number().int().min(0).max(500),
  optional: z.boolean(),
  filmId: catalogIdSchema.nullable(),
  vltBasisPoints: vlt,
}) satisfies z.ZodType<VehicleWindowInput>;

const windowSchema = windowInputSchema.extend({
  id: catalogIdSchema, filmName: z.string().min(1).max(120).nullable(),
}) satisfies z.ZodType<VehicleWindow>;

const imageUrl = z.string().trim().max(1024).refine((value) => {
  if (!value) return true;
  const url = URL.parse(value);
  return /^https:\/\//i.test(value) && url?.protocol === 'https:' && !url.username && !url.password;
}, 'Enter an HTTPS image URL.');

const variantFields = z.strictObject({
  modelId: catalogIdSchema,
  name: z.string().trim().max(100),
  generation: z.string().trim().max(100),
  yearFrom: year,
  yearTo: year,
  body,
});

export const variantInputSchema = variantFields.extend({
  imageUrl,
  notes: z.string().trim().max(1500),
  windows: z.array(windowInputSchema).max(vehicleLimits.windows),
}).superRefine((input, context) => {
  if (input.yearTo < input.yearFrom) {
    context.addIssue({ code: 'custom', path: ['yearTo'], message: 'The last year must be on or after the first year.' });
  }
  const ids = input.windows.flatMap((item) => item.id === null ? [] : [item.id]);
  if (new Set(ids).size !== ids.length) {
    context.addIssue({ code: 'custom', path: ['windows'], message: 'Each saved window can appear once per template.' });
  }
}) satisfies z.ZodType<VehicleVariantInput>;

export const variantUpdateSchema = variantInputSchema.safeExtend({ revision: catalogIdSchema });

export const variantSummarySchema = variantFields.extend({
  id: catalogIdSchema,
  makeName: name,
  modelName: name,
  windowCount: z.number().int().min(0),
  optionalCount: z.number().int().min(0),
}) satisfies z.ZodType<VehicleVariantSummary>;

export const variantSchema = variantSummarySchema.extend({
  revision: catalogIdSchema,
  imageUrl,
  notes: z.string().max(1500),
  windows: z.array(windowSchema),
}) satisfies z.ZodType<VehicleVariant>;

export const vehicleOptionsSchema = z.object({
  makes: z.array(makeSchema),
  models: z.array(modelSchema),
  films: z.array(z.object({ id: catalogIdSchema, code: z.string(), name: z.string(), vltBasisPoints: vlt })),
}) satisfies z.ZodType<VehicleOptions>;
