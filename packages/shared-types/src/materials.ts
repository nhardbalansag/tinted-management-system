export const materialKinds = {
  film: 'Tint film',
  supply: 'Consumable supply',
  equipment: 'Reusable equipment',
} as const;

export const filmTypes = {
  dyed: 'Dyed',
  carbon: 'Carbon',
  metallic: 'Metallic',
  ceramic: 'Ceramic',
  nanoCeramic: 'Nano ceramic',
  security: 'Security',
  clearHeatRejection: 'Clear heat rejection',
} as const;

export const units = {
  mm: { label: 'Millimeter', symbol: 'mm', baseUnit: 'mm', decimalPlaces: 0 },
  m: { label: 'Meter', symbol: 'm', baseUnit: 'mm', decimalPlaces: 3 },
  ml: { label: 'Milliliter', symbol: 'mL', baseUnit: 'ml', decimalPlaces: 0 },
  l: { label: 'Liter', symbol: 'L', baseUnit: 'ml', decimalPlaces: 3 },
  piece: { label: 'Piece', symbol: 'pc', baseUnit: 'piece', decimalPlaces: 0 },
  roll: { label: 'Roll', symbol: 'roll', baseUnit: null, decimalPlaces: 0 },
  pack: { label: 'Pack', symbol: 'pack', baseUnit: null, decimalPlaces: 0 },
} as const;

export const stockDisplayUnits = { mm: 'm', ml: 'l', piece: 'piece' } as const;
export type MaterialKind = keyof typeof materialKinds;
export type FilmType = keyof typeof filmTypes;
export type UnitCode = keyof typeof units;
export type StockUnitCode = keyof typeof stockDisplayUnits;

export function purchaseUnitsFor(kind: MaterialKind, base: StockUnitCode): readonly UnitCode[] {
  if (kind === 'film') return ['roll'];
  if (kind === 'equipment') return ['piece', 'pack'];
  if (base === 'mm') return ['m', 'mm', 'roll', 'pack'];
  if (base === 'ml') return ['l', 'ml', 'pack'];
  return ['piece', 'pack', 'roll'];
}

export function purchaseQuantityUnit(stock: StockUnitCode, purchase: UnitCode) {
  return units[units[purchase].baseUnit ? purchase : stockDisplayUnits[stock]];
}

export const materialLimits = {
  purchaseCostCentavos: 9_000_000_000,
  quantityBase: 1_000_000_000,
  rollWidthMm: 10_000,
  rollLengthMm: 1_000_000,
  warrantyMonths: 600,
} as const;

export interface MaterialCategoryInput {
  name: string;
}

export interface MaterialCategory extends MaterialCategoryInput {
  id: number;
}

export interface SupplierInput {
  name: string;
  contactName: string;
  email: string;
  phone: string;
  notes: string;
}

export interface Supplier extends SupplierInput {
  id: number;
}

export interface MaterialInput {
  code: string;
  name: string;
  kind: MaterialKind;
  brand: string;
  categoryId: number;
  supplierId: number | null;
  stockUnit: StockUnitCode;
  purchaseUnit: UnitCode;
  purchaseQuantityBase: number;
  purchaseCostCentavos: number;
  lowStockThresholdBase: number | null;
  filmType: FilmType | null;
  rollWidthMm: number | null;
  vltBasisPoints: number | null;
  warrantyMonths: number | null;
}

export interface MaterialCosting {
  unitCostCentavos: number;
  areaMm2: number | null;
  costPerSquareMeterCentavos: number | null;
}

export interface Material extends MaterialInput {
  id: number;
  categoryName: string;
  supplierName: string | null;
  costing: MaterialCosting;
}

export interface CatalogOptions {
  categories: MaterialCategory[];
  suppliers: Pick<Supplier, 'id' | 'name'>[];
}

export interface CatalogPage<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}
