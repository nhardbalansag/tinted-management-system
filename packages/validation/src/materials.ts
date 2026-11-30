import { z } from 'zod';
import { filmTypes, materialLimits, purchaseUnitsFor, units } from '@tint/shared-types';
import type {
  CatalogOptions, CatalogPage, FilmType, Material, MaterialInput, Supplier, UnitCode,
} from '@tint/shared-types';

export const catalogIdSchema = z.number().int().positive();
const catalogName = z.string().trim().min(1, 'Enter a name.').max(120);
const materialKind = z.enum(['film', 'supply', 'equipment']);
const quantity = z.number().int().max(materialLimits.quantityBase);

export const catalogQuerySchema = z.object({
  q: z.string().trim().max(100).default(''),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const materialQuerySchema = catalogQuerySchema.extend({ kind: materialKind.optional() });

export const categoryInputSchema = z.strictObject({ name: catalogName });
export const categorySchema = categoryInputSchema.extend({ id: catalogIdSchema });
export const supplierInputSchema = z.strictObject({
  name: catalogName,
  contactName: z.string().trim().max(120),
  email: z.string().trim().toLowerCase().pipe(z.union([z.literal(''), z.email().max(254)])),
  phone: z.string().trim().max(50),
  notes: z.string().trim().max(800),
});
export const supplierSchema = supplierInputSchema.extend({ id: catalogIdSchema }) satisfies z.ZodType<Supplier>;

export const materialInputSchema = z.strictObject({
  code: z.string().trim().toUpperCase()
    .regex(/^[A-Z0-9][A-Z0-9._-]{0,39}$/, 'Use 1–40 letters, numbers, periods, hyphens or underscores.'),
  name: catalogName,
  kind: materialKind,
  categoryId: catalogIdSchema,
  supplierId: catalogIdSchema.nullable(),
  brand: z.string().trim().max(120),
  stockUnit: z.enum(['mm', 'ml', 'piece']),
  purchaseUnit: z.enum(Object.keys(units) as UnitCode[]),
  purchaseQuantityBase: quantity.min(1, 'Enter a positive purchase quantity.'),
  purchaseCostCentavos: z.number().int().min(0).max(materialLimits.purchaseCostCentavos),
  lowStockThresholdBase: quantity.min(0).nullable(),
  filmType: z.enum(Object.keys(filmTypes) as FilmType[]).nullable(),
  rollWidthMm: z.number().int().min(1).max(materialLimits.rollWidthMm).nullable(),
  vltBasisPoints: z.number().int().min(0).max(10_000).nullable(),
  warrantyMonths: z.number().int().min(0).max(materialLimits.warrantyMonths).nullable(),
}).superRefine((material, ctx) => {
  const issue = (key: keyof MaterialInput, message: string) => {
    ctx.addIssue({ code: 'custom', path: [key], message });
  };

  if (!purchaseUnitsFor(material.kind, material.stockUnit).includes(material.purchaseUnit)) {
    issue('purchaseUnit', 'Choose a purchase unit that matches the material and stock unit.');
  }

  if (material.kind === 'film') {
    if (material.stockUnit !== 'mm') issue('stockUnit', 'Tint film stock uses length.');
    if (!material.filmType) issue('filmType', 'Choose a film type.');
    if (material.rollWidthMm === null) issue('rollWidthMm', 'Enter the roll width.');
    if (material.vltBasisPoints === null) issue('vltBasisPoints', 'Enter the visible light transmission.');
    if (material.purchaseQuantityBase > materialLimits.rollLengthMm) {
      issue('purchaseQuantityBase', 'Roll length must be 1,000 meters or less.');
    }
  } else if ([material.filmType, material.rollWidthMm, material.vltBasisPoints, material.warrantyMonths]
    .some((value) => value !== null)) {
    issue('kind', 'Only film records can have film specifications.');
  }

  if (material.kind === 'equipment' && material.stockUnit !== 'piece') {
    issue('stockUnit', 'Reusable equipment is counted in pieces.');
  }
}) satisfies z.ZodType<MaterialInput>;

export const materialSchema = materialInputSchema.safeExtend({
  id: catalogIdSchema,
  categoryName: catalogName,
  supplierName: catalogName.nullable(),
  costing: z.object({
    unitCostCentavos: z.number().int().min(0),
    areaMm2: z.number().int().positive().nullable(),
    costPerSquareMeterCentavos: z.number().int().min(0).nullable(),
  }),
}) satisfies z.ZodType<Material>;

export const catalogOptionsSchema = z.object({
  categories: z.array(categorySchema),
  suppliers: z.array(supplierSchema.pick({ id: true, name: true })),
}) satisfies z.ZodType<CatalogOptions>;

export function catalogPageSchema<T>(item: z.ZodType<T>): z.ZodType<CatalogPage<T>> {
  return z.object({
    items: z.array(item),
    total: z.number().int().min(0),
    page: z.number().int().positive(),
    pageSize: z.number().int().positive(),
  });
}
