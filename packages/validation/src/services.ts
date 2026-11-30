import { z } from 'zod';
import { materialLimits, pricingMethods, serviceCoverage, windowPositions } from '@tint/shared-types';
import type {
  LaborRate, PricingDefaults, PricingMethod, PricingRule, ServiceCoverage, ServiceInput, ServicePackage,
  ServicePreviewInput, ServiceSummary, WindowPosition,
} from '@tint/shared-types';
import { catalogIdSchema } from './materials.js';

const money = z.number().int().min(0).max(materialLimits.purchaseCostCentavos);
const percentage = z.number().int().min(0).max(10000);
const name = z.string().trim().min(1, 'Enter a name.').max(120);
const coverage = z.enum(Object.keys(serviceCoverage) as ServiceCoverage[]);

export const pricingRuleSchema = z.strictObject({
  method: z.enum(Object.keys(pricingMethods) as PricingMethod[]),
  value: money,
}).superRefine((rule, ctx) => {
  if (rule.method === 'margin' && rule.value >= 10000) {
    ctx.addIssue({ code: 'custom', path: ['value'], message: 'Target margin must be below 100%.' });
  }
  if (rule.method === 'markup' && rule.value > 100000) {
    ctx.addIssue({ code: 'custom', path: ['value'], message: 'Markup must be 1,000% or less.' });
  }
}) satisfies z.ZodType<PricingRule>;

export const serviceDiscountSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('percent'), value: percentage }),
  z.strictObject({ type: z.literal('fixed'), value: money }),
]);

export const pricingDefaultsSchema = z.strictObject({
  rule: pricingRuleSchema,
  minimumProfitCentavos: money,
  maxDiscountBasisPoints: percentage,
  roundingCentavos: money.min(1),
}) satisfies z.ZodType<PricingDefaults>;

export const laborRateInputSchema = z.strictObject({ name, hourlyCentavos: money });
export const laborRateSchema = laborRateInputSchema.extend({ id: catalogIdSchema }) satisfies z.ZodType<LaborRate>;

export const serviceInputSchema = z.strictObject({
  name,
  description: z.string().trim().max(1000),
  coverage,
  positions: z.array(z.enum(Object.keys(windowPositions) as WindowPosition[])).max(Object.keys(windowPositions).length),
  includeOptional: z.boolean(),
  filmId: catalogIdSchema.nullable(),
  wasteBasisPoints: percentage,
  allowRotation: z.boolean(),
  consumables: z.array(z.strictObject({
    materialId: catalogIdSchema,
    quantityBase: z.number().int().min(1).max(materialLimits.quantityBase),
  })).max(30),
  laborRateId: catalogIdSchema.nullable(),
  laborMinutes: z.number().int().min(0).max(6000),
  equipmentCentavos: money,
  additionalCentavos: money,
  overhead: z.discriminatedUnion('type', [
    z.strictObject({ type: z.literal('fixed'), value: money }),
    z.strictObject({ type: z.literal('percent'), value: percentage }),
  ]),
  rule: pricingRuleSchema.nullable(),
  vehicleRates: z.array(z.strictObject({ vehicleId: catalogIdSchema, rule: pricingRuleSchema })).max(30),
}).superRefine((input, ctx) => {
  if ((input.coverage === 'positions') !== (input.positions.length > 0)) {
    ctx.addIssue({ code: 'custom', path: ['positions'], message: 'Select window positions for specified coverage only.' });
  }
  if (input.coverage === 'none' && input.filmId !== null) {
    ctx.addIssue({ code: 'custom', path: ['filmId'], message: 'Choose window coverage to assign film.' });
  }
  if (input.laborMinutes > 0 && input.laborRateId === null) {
    ctx.addIssue({ code: 'custom', path: ['laborRateId'], message: 'Choose a labor rate for the entered minutes.' });
  }
  for (const [path, ids] of [
    ['positions', input.positions],
    ['consumables', input.consumables.map(({ materialId }) => materialId)],
    ['vehicleRates', input.vehicleRates.map(({ vehicleId }) => vehicleId)],
  ] as const) {
    if (new Set<number | string>(ids).size !== ids.length) {
      ctx.addIssue({ code: 'custom', path: [path], message: 'Select each item once.' });
    }
  }
}) satisfies z.ZodType<ServiceInput>;

export const serviceUpdateSchema = serviceInputSchema.safeExtend({ revision: catalogIdSchema });
export const servicePackageSchema = serviceInputSchema.safeExtend({
  id: catalogIdSchema, revision: catalogIdSchema,
}) satisfies z.ZodType<ServicePackage>;
export const serviceSummarySchema = z.strictObject({
  id: catalogIdSchema, name, description: z.string(), coverage, laborMinutes: z.number().int().min(0), rule: pricingRuleSchema.nullable(),
}) satisfies z.ZodType<ServiceSummary>;

export const servicePreviewSchema = z.strictObject({
  draft: serviceInputSchema,
  vehicleId: catalogIdSchema.nullable(),
  discount: serviceDiscountSchema,
}) satisfies z.ZodType<ServicePreviewInput>;
