import { z } from 'zod';
import { quotationLimits, quotationStatuses } from '@tint/shared-types';
import type { QuotationInput, QuotationStatus, QuotationSummary } from '@tint/shared-types';
import { catalogIdSchema, catalogQuerySchema } from './materials.js';
import { serviceDiscountSchema } from './services.js';

const status = z.enum(Object.keys(quotationStatuses) as QuotationStatus[]);

export const quotationInputSchema = z.strictObject({
  customerId: catalogIdSchema,
  customerVehicleId: catalogIdSchema.nullable(),
  templateId: catalogIdSchema.nullable(),
  shopName: z.string().trim().max(120),
  shopContact: z.string().trim().max(quotationLimits.shopContact),
  validUntil: z.iso.date('Enter a valid expiry date.').nullable(),
  terms: z.string().trim().max(quotationLimits.terms),
  warranty: z.string().trim().max(quotationLimits.warranty),
  lines: z.array(z.strictObject({ packageId: catalogIdSchema, discount: serviceDiscountSchema }))
    .min(1, 'Add at least one service.').max(quotationLimits.lines)
    .refine((lines) => new Set(lines.map(({ packageId }) => packageId)).size === lines.length,
      'Add each service package only once.'),
}) satisfies z.ZodType<QuotationInput>;

export const quotationRevisionSchema = z.strictObject({ revision: catalogIdSchema });
export const quotationUpdateSchema = quotationInputSchema.extend(quotationRevisionSchema.shape);
export const quotationIssueSchema = quotationRevisionSchema.extend({
  token: z.string().regex(/^[a-f\d]{64}$/i, 'Refresh the pricing preview before issuing.'),
});
export const quotationDecisionSchema = quotationRevisionSchema.extend({
  version: catalogIdSchema,
  reference: z.string().trim().max(200),
});

export const quotationQuerySchema = catalogQuerySchema.extend({ status: status.optional() });
export const quotationSummarySchema = z.object({
  id: catalogIdSchema,
  number: z.string().nullable(),
  customerName: z.string(),
  status,
  latestVersion: z.number().int().nonnegative(),
  updatedAt: z.number().int().positive(),
  sellingCentavos: z.number().int().nonnegative().nullable(),
}) satisfies z.ZodType<QuotationSummary>;
