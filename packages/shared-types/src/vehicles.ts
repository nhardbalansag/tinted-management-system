export const vehicleBodies = {
  hatchback: 'Hatchback',
  sedan: 'Sedan',
  suv: 'SUV',
  mpv: 'MPV',
  pickup: 'Pickup',
  van: 'Van',
  truck: 'Truck',
  custom: 'Custom vehicle',
} as const;

export const windowPositions = {
  windshield: 'Windshield',
  frontSide: 'Front side',
  rearSide: 'Rear side',
  rearWindshield: 'Rear windshield',
  quarter: 'Quarter window',
  sunroof: 'Sunroof',
  custom: 'Custom window',
} as const;

export const vehicleLimits = { firstYear: 1886, lastYear: 2199, windows: 30, dimensionMm: 10000 } as const;

export type VehicleBody = keyof typeof vehicleBodies;
export type WindowPosition = keyof typeof windowPositions;

export interface VehicleMake {
  id: number;
  name: string;
}

export interface VehicleModel {
  id: number;
  name: string;
  makeId: number;
  makeName: string;
}

export interface VehicleWindowInput {
  id: number | null;
  name: string;
  position: WindowPosition;
  widthMm: number;
  heightMm: number;
  quantity: number;
  allowanceMm: number;
  optional: boolean;
  filmId: number | null;
  vltBasisPoints: number | null;
}

export interface VehicleWindow extends Omit<VehicleWindowInput, 'id'> {
  id: number;
  filmName: string | null;
}

export interface VehicleVariantInput {
  modelId: number;
  name: string;
  generation: string;
  yearFrom: number;
  yearTo: number;
  body: VehicleBody;
  imageUrl: string;
  notes: string;
  windows: VehicleWindowInput[];
}

export interface VehicleVariantSummary extends Omit<VehicleVariantInput, 'windows' | 'imageUrl' | 'notes'> {
  id: number;
  makeName: string;
  modelName: string;
  windowCount: number;
  optionalCount: number;
}

export interface VehicleVariant extends VehicleVariantSummary {
  revision: number;
  imageUrl: string;
  notes: string;
  windows: VehicleWindow[];
}

export interface VehicleOptions {
  makes: VehicleMake[];
  models: VehicleModel[];
  films: { id: number; code: string; name: string; vltBasisPoints: number | null }[];
}
