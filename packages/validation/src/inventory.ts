import { z } from 'zod';
import { materialLimits, outgoingReasons, receiptSources } from '@tint/shared-types';
import type { InventoryReverseInput, OutgoingReason, ReceiptInput, ReceiptSource, StockMovementInput } from '@tint/shared-types';
import { catalogIdSchema, catalogQuerySchema } from './materials.js';

const quantity = z.number().int().min(1).max(materialLimits.quantityBase);
const width = z.number().int().min(1).max(materialLimits.rollWidthMm);
const filmLength = z.number().int().min(1).max(materialLimits.rollLengthMm);
const requiredNote = z.string().trim().min(1, 'Enter a note for the stock history.').max(500);

const receiptLine = z.strictObject({
  materialId: catalogIdSchema,
  quantityBase: quantity,
  rollCount: z.number().int().min(1).max(100),
  widthMm: width.nullable(),
  costCentavos: z.number().int().min(0).max(materialLimits.purchaseCostCentavos),
});

export const receiptInputSchema = z.strictObject({
  requestId: z.uuid(),
  source: z.enum(Object.keys(receiptSources) as ReceiptSource[]),
  supplierId: catalogIdSchema.nullable(),
  receivedOn: z.iso.date(),
  reference: z.string().trim().max(120),
  note: z.string().trim().max(500),
  lines: z.array(receiptLine).min(1).max(25),
}).superRefine((input, ctx) => {
  if (input.source !== 'purchase' && (!input.note || input.supplierId !== null)) {
    ctx.addIssue({ code: 'custom', message: 'Opening stock and count increases need a note and no supplier.' });
  }
}) satisfies z.ZodType<ReceiptInput>;

export const stockMovementSchema = z.strictObject({
  requestId: z.uuid(),
  lotId: catalogIdSchema.nullable(),
  remnantId: catalogIdSchema.nullable(),
  reason: z.enum(Object.keys(outgoingReasons) as OutgoingReason[]),
  quantityBase: quantity.nullable(),
  remnant: z.strictObject({ widthMm: width, lengthMm: filmLength }).nullable(),
  note: requiredNote,
}).superRefine((input, ctx) => {
  if (input.lotId !== null && input.remnantId === null && input.quantityBase !== null) {
    if (!input.remnant || input.reason === 'used') return;
  } else if (input.remnantId !== null && input.lotId === null && input.quantityBase === null
    && !input.remnant && input.reason !== 'returned') {
    return;
  }
  ctx.addIssue({ code: 'custom', message: 'Check the stock item, quantity and movement reason.' });
}) satisfies z.ZodType<StockMovementInput>;

export const inventoryReverseSchema = z.strictObject({
  requestId: z.uuid(),
  movementId: catalogIdSchema,
  note: requiredNote,
}) satisfies z.ZodType<InventoryReverseInput>;

export const inventoryQuerySchema = catalogQuerySchema.extend({
  filter: z.enum(['all', 'low', 'active', 'finished']).default('all'),
});
