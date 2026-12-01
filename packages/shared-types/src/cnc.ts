import type { VehicleBody, WindowPosition } from './vehicles.js';

export interface PatternDimensions {
  glassWidthMm: number;
  glassHeightMm: number;
  allowanceMm: number;
  quantity: number;
}

export interface CutPlanPattern extends PatternDimensions {
  id: number;
  name: string;
  serviceId: number;
  serviceName: string;
  windowId: number | null;
  position: WindowPosition | null;
  filmId: number;
  allowRotation: boolean;
}

export interface CutPlanPlacement {
  patternId: number;
  acrossMm: number;
  alongMm: number;
  widthMm: number;
  lengthMm: number;
  rotation: 0 | 90;
}

export interface CutPlanSheet {
  id: number;
  filmId: number;
  source: { kind: 'roll' | 'remnant'; id: number; offsetAlongMm: number };
  widthMm: number;
  lengthMm: number;
  layoutLengthMm: number;
  bufferLengthMm: number;
  placements: CutPlanPlacement[];
}

export interface CutPlan {
  kind: 'tint-cut-plan';
  schemaVersion: 1;
  units: 'mm';
  geometry: 'rectangular-blank';
  axes: { origin: 'top-left'; x: 'across-film'; y: 'along-feed' };
  jobId: number;
  planRevision: number;
  quotationVersion: number;
  createdAt: number;
  template: { id: number; revision: number | null } | null;
  films: { id: number; code: string; name: string }[];
  patterns: CutPlanPattern[];
  sheets: CutPlanSheet[];
  unplaced: { patternId: number; quantity: number }[];
}

export interface VehiclePatternWindow extends PatternDimensions {
  id: number;
  name: string;
  position: WindowPosition;
  optional: boolean;
  recommendedFilmId: number | null;
  vltBasisPoints: number | null;
}

export interface VehiclePatternFile {
  kind: 'tint-vehicle-pattern';
  schemaVersion: 1;
  units: 'mm';
  geometry: 'rectangular-blank';
  rotationPolicy: 'service-defined';
  template: {
    id: number;
    revision: number;
    make: string;
    model: string;
    name: string;
    generation: string;
    body: VehicleBody;
    yearFrom: number;
    yearTo: number;
  };
  windows: VehiclePatternWindow[];
}
