import type { StockUnitCode } from './materials.js';
import type { WindowPosition } from './vehicles.js';

export const calculatorLimits = { rows: 30, pieces: 500, wasteBasisPoints: 10_000, offcutEdgeMm: 10_000 } as const;

export interface EstimateWindow {
  name: string;
  widthMm: number;
  heightMm: number;
  quantity: number;
  allowanceMm: number;
  filmId: number;
  allowRotation: boolean;
  windowId?: number;
  position?: WindowPosition;
}

export interface SupplyUsage {
  materialId: number;
  quantityBase: number;
}

interface EstimatePolicy {
  wasteBasisPoints: number;
  minOffcutEdgeMm: number;
  useRemnants: boolean;
  supplies: SupplyUsage[];
}

export interface TemplateEstimateInput extends EstimatePolicy {
  mode: 'template';
  templateId: number;
  windows: { windowId: number; filmId: number; allowRotation: boolean }[];
}

export interface CustomEstimateInput extends EstimatePolicy {
  mode: 'custom';
  windows: EstimateWindow[];
}

export type FilmUsage = { type: 'roll'; id: number; lengthMm: number } | { type: 'remnant'; id: number };

export interface ActualEstimateInput {
  mode: 'actual';
  film: FilmUsage[];
  supplies: SupplyUsage[];
}

export type CalculatorInput = TemplateEstimateInput | CustomEstimateInput | ActualEstimateInput;

interface CalculatorMaterial {
  id: number;
  code: string;
  name: string;
}

export interface EstimateFilm extends CalculatorMaterial {
  widthMm: number;
  lengthMm: number;
  costCentavos: number;
}

export interface EstimateSupply extends CalculatorMaterial {
  stockUnit: StockUnitCode;
  quantityBase: number;
  costCentavos: number;
}

export interface EstimateLot {
  id: number;
  materialId: number;
  receivedOn: string;
  availableBase: number;
  physicalBase?: number;
  originalBase: number;
  originalCostCentavos: number;
}

export interface EstimateRoll extends EstimateLot {
  widthMm: number;
}

export interface EstimateRemnant {
  id: number;
  materialId: number;
  widthMm: number;
  lengthMm: number;
  costCentavos: number;
}

export interface CalculatorStock {
  films: EstimateFilm[];
  supplies: EstimateSupply[];
  rolls: EstimateRoll[];
  remnants: EstimateRemnant[];
  supplyLots: EstimateLot[];
}

export type CalculatorOptions = Omit<CalculatorStock, 'supplyLots'>;

export interface CutRectangle {
  acrossMm: number;
  alongMm: number;
  widthMm: number;
  lengthMm: number;
}

export interface CutPiece extends CutRectangle {
  name: string;
  sourceIndex?: number;
  rotated: boolean;
}

export interface FilmStockPlan {
  type: FilmUsage['type'];
  id: number;
  stockWidthMm: number;
  stockLengthMm: number;
  layoutLengthMm: number;
  drawLengthMm: number;
  bufferLengthMm: number;
  areaDrawnMm2: number;
  costCentavos: number;
  pieces: CutPiece[];
  offcuts: CutRectangle[];
}

export interface FilmEstimate {
  id: number;
  name: string;
  pieceCount: number;
  glassAreaMm2: number;
  cutAreaMm2: number;
  areaWithWasteMm2: number;
  catalogCostCentavos: number;
  plans: FilmStockPlan[];
  unplaced: { name: string; widthMm: number; lengthMm: number }[];
}

export interface SupplyEstimate extends SupplyUsage {
  name: string;
  stockUnit: StockUnitCode;
  availableBase: number;
  catalogCostCentavos: number;
  stockCostCentavos: number | null;
  lots: { id: number; quantityBase: number; costCentavos: number }[];
}

export interface ActualFilmLine {
  type: FilmUsage['type'];
  id: number;
  name: string;
  widthMm: number;
  lengthMm: number;
  costCentavos: number;
}

export interface PlannedCalculation {
  mode: 'template' | 'custom';
  films: FilmEstimate[];
  supplies: SupplyEstimate[];
  glassAreaMm2: number;
  cutAreaMm2: number;
  areaWithWasteMm2: number;
  catalogCostCentavos: number;
  stockCostCentavos: number | null;
}

export interface ActualCalculation {
  mode: 'actual';
  film: ActualFilmLine[];
  supplies: SupplyEstimate[];
  areaDrawnMm2: number;
  stockCostCentavos: number | null;
}

export type CalculatorResult = PlannedCalculation | ActualCalculation;
