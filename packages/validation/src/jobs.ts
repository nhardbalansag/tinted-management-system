import { z } from 'zod';
import { jobStatuses, materialLimits } from '@tint/shared-types';
import type { JobCompletionInput, JobStatus, JobSummary } from '@tint/shared-types';
import { catalogIdSchema, catalogQuerySchema } from './materials.js';

const status = z.enum(Object.keys(jobStatuses) as JobStatus[]);
const revision = catalogIdSchema;
const reason = z.string().trim().min(1, 'Enter a reason.').max(500);
const length = z.number().int().min(1).max(materialLimits.rollLengthMm);

export const jobQuerySchema = catalogQuerySchema.extend({ status: status.optional() });
export const jobConvertSchema = z.strictObject({ quotationId: catalogIdSchema });
export const jobRevisionSchema = z.strictObject({ revision });
export const jobScheduleSchema = jobRevisionSchema.extend({ scheduledOn: z.iso.date('Enter a valid installation date.').nullable() });
export const jobCancelSchema = jobRevisionSchema.extend({ reason });
export const jobReverseSchema = jobCancelSchema.extend({ requestId: z.uuid() });

const jobUsageSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.literal('roll'), id: catalogIdSchema, quantityBase: length,
    offcut: z.strictObject({ widthMm: z.number().int().min(1).max(materialLimits.rollWidthMm), lengthMm: length }).nullable(),
  }),
  z.strictObject({
    kind: z.literal('supply'), id: catalogIdSchema,
    quantityBase: z.number().int().min(1).max(materialLimits.quantityBase),
  }),
  z.strictObject({ kind: z.literal('remnant'), id: catalogIdSchema }),
]);

export const jobCompletionSchema = z.strictObject({
  requestId: z.uuid(),
  revision,
  usage: z.array(jobUsageSchema).max(600).refine((items) =>
    new Set(items.map(({ kind, id }) => (kind === 'remnant' ? 'remnant:' : 'lot:') + id)).size === items.length,
  'Record each roll, remnant or supply lot once.'),
  labor: z.array(z.strictObject({ serviceId: catalogIdSchema, minutes: z.number().int().min(0).max(6000) })).max(12)
    .refine((items) => new Set(items.map(({ serviceId }) => serviceId)).size === items.length, 'Record each service’s labor once.'),
  note: z.string().trim().max(500),
}) satisfies z.ZodType<JobCompletionInput>;

export const jobSummarySchema = z.object({
  id: catalogIdSchema, number: z.string(), quotationId: catalogIdSchema, quotationNumber: z.string(),
  quotationVersion: catalogIdSchema, customerName: z.string(), vehicleLabel: z.string(),
  salesCentavos: z.number().int().nonnegative(), status, scheduledOn: z.iso.date().nullable(), updatedAt: catalogIdSchema,
}) satisfies z.ZodType<JobSummary>;
