import type { MaterialKind, StockUnitCode } from './materials.js';

export const receiptSources = {
  purchase: 'Supplier purchase',
  opening: 'Opening stock',
  countIncrease: 'Count increase',
} as const;

export const outgoingReasons = {
  used: 'Material used',
  damaged: 'Damage',
  waste: 'Wastage',
  returned: 'Supplier return',
  countDecrease: 'Count decrease',
} as const;

export const movementLabels = {
  ...outgoingReasons,
  received: 'Purchase received',
  opening: 'Opening stock',
  countIncrease: 'Count increase',
  remnantAdded: 'Remnant saved',
  reversal: 'Reversal',
} as const;

export type ReceiptSource = keyof typeof receiptSources;
export type OutgoingReason = keyof typeof outgoingReasons;
export type MovementKind = keyof typeof movementLabels;

export interface ReceiptLineInput {
  materialId: number;
  quantityBase: number;
  rollCount: number;
  widthMm: number | null;
  costCentavos: number;
}

export interface ReceiptInput {
  requestId: string;
  source: ReceiptSource;
  supplierId: number | null;
  receivedOn: string;
  reference: string;
  note: string;
  lines: ReceiptLineInput[];
}

export interface StockMovementInput {
  requestId: string;
  lotId: number | null;
  remnantId: number | null;
  reason: OutgoingReason;
  quantityBase: number | null;
  remnant: { widthMm: number; lengthMm: number } | null;
  note: string;
}

export interface InventoryReverseInput {
  requestId: string;
  movementId: number;
  note: string;
}

export interface StockBalance {
  id: number;
  code: string;
  name: string;
  kind: MaterialKind;
  stockUnit: StockUnitCode;
  threshold: number | null;
  quantityBase: number;
  reservedBase: number;
  reservedRemnants: number;
  activeRolls: number;
  activeRemnants: number;
  remnantAreaMm2: number;
  valueCentavos: number;
  low: boolean;
}

export interface InventorySummary {
  valueCentavos: number;
  activeRolls: number;
  activeRemnants: number;
  lowCount: number;
  alerts: StockBalance[];
}

export interface InventoryOptions {
  materials: {
    id: number;
    name: string;
    code: string;
    kind: MaterialKind;
    stockUnit: StockUnitCode;
    purchaseQuantityBase: number;
    purchaseCostCentavos: number;
    rollWidthMm: number | null;
    supplierId: number | null;
  }[];
  suppliers: { id: number; name: string }[];
}

export interface InventoryLot {
  id: number;
  receiptId: number;
  source: ReceiptSource;
  receivedOn: string;
  materialName: string;
  materialCode: string;
  kind: MaterialKind;
  stockUnit: StockUnitCode;
  widthMm: number | null;
  originalQuantityBase: number;
  quantityBase: number;
  reservedBase: number;
  originalCostCentavos: number;
  valueCentavos: number;
}

export interface InventoryRemnant {
  id: number;
  lotId: number;
  materialName: string;
  materialCode: string;
  widthMm: number;
  lengthMm: number;
  costCentavos: number;
  available: boolean;
  reserved: boolean;
}

export interface InventoryReceipt {
  id: number;
  source: ReceiptSource;
  supplierName: string | null;
  receivedOn: string;
  reference: string;
  note: string;
  lineCount: number;
  totalCentavos: number;
}

export interface InventoryReceiptDetail extends InventoryReceipt {
  lines: (Omit<ReceiptLineInput, 'materialId'> & {
    id: number;
    materialName: string;
    materialCode: string;
    stockUnit: StockUnitCode;
  })[];
}

export interface InventoryMovement {
  id: number;
  kind: MovementKind;
  materialName: string;
  materialCode: string;
  stockUnit: StockUnitCode;
  lotId: number;
  remnantId: number | null;
  quantityDelta: number;
  valueDeltaCentavos: number;
  reversalOfId: number | null;
  reversed: boolean;
  jobId: number | null;
  createdAt: number;
  note: string;
}
