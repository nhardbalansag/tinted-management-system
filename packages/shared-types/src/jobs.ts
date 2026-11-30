import type { StockUnitCode } from './materials.js';
import type { EstimateWindow } from './calculator.js';

export const jobStatuses = {
  scheduled: 'Scheduled', inProgress: 'In progress', completed: 'Completed', cancelled: 'Cancelled', reversed: 'Reversed',
} as const;

export type JobStatus = keyof typeof jobStatuses;
export const reservationReleaseLabels = { replanned: 'Replanned', cancelled: 'Job cancelled', completed: 'Job completed' } as const;
export type ReservationRelease = keyof typeof reservationReleaseLabels;
export type JobStockKind = 'roll' | 'supply' | 'remnant';

export function jobStockName(kind: JobStockKind, id: number) {
  return (kind === 'roll' ? 'Roll #' : kind === 'remnant' ? 'Remnant #' : 'Lot #') + id;
}

export type JobUsageInput =
  | { kind: 'roll'; id: number; quantityBase: number; offcut: { widthMm: number; lengthMm: number } | null }
  | { kind: 'supply'; id: number; quantityBase: number }
  | { kind: 'remnant'; id: number };

export interface JobCompletionInput {
  requestId: string;
  revision: number;
  usage: JobUsageInput[];
  labor: { serviceId: number; minutes: number }[];
  note: string;
}

export interface JobCosts {
  materialCentavos: number;
  laborCentavos: number;
  equipmentCentavos: number;
  overheadCentavos: number;
  additionalCentavos: number;
  totalCentavos: number;
}

export interface JobStockOption {
  kind: JobStockKind;
  id: number;
  materialName: string;
  materialCode: string;
  stockUnit: StockUnitCode;
  availableBase: number;
  widthMm: number | null;
  lengthMm: number | null;
}

export interface JobReservation {
  id: number;
  kind: JobStockKind;
  stockId: number;
  materialName: string;
  stockUnit: StockUnitCode;
  quantityBase: number;
  reservedAt: number;
  releasedAt: number | null;
  releaseReason: ReservationRelease | null;
  usedBase: number | null;
}

export interface InventoryReservation extends JobReservation {
  jobId: number;
  jobNumber: string;
}

export interface JobUsageRecord {
  kind: JobStockKind;
  stockId: number;
  materialName: string;
  stockUnit: StockUnitCode;
  quantityBase: number;
  movementId: number;
  costCentavos: number;
  offcut: { widthMm: number; lengthMm: number; costCentavos: number } | null;
}

export interface JobLaborRecord {
  serviceId: number;
  name: string;
  minutes: number;
  hourlyCentavos: number;
  costCentavos: number;
}

export interface JobCompletion {
  completedAt: number;
  salesCentavos: number;
  costs: JobCosts;
  usage: JobUsageRecord[];
  labor: JobLaborRecord[];
  note: string;
}

export interface JobSummary {
  id: number;
  number: string;
  quotationId: number;
  quotationNumber: string;
  quotationVersion: number;
  customerName: string;
  vehicleLabel: string;
  salesCentavos: number;
  status: JobStatus;
  scheduledOn: string | null;
  updatedAt: number;
}

export interface JobDetail extends JobSummary {
  revision: number;
  createdAt: number;
  startedAt: number | null;
  cancelledAt: number | null;
  cancellationReason: string | null;
  shortages: string[];
  estimated: JobCosts;
  services: {
    id: number;
    name: string;
    coverage: string;
    estimatedMinutes: number;
    hourlyCentavos: number | null;
    windows: EstimateWindow[];
    supplies: { name: string; quantityBase: number; stockUnit: StockUnitCode }[];
  }[];
  reservations: JobReservation[];
  completion: JobCompletion | null;
  reversal: { reversedAt: number; reason: string } | null;
}
