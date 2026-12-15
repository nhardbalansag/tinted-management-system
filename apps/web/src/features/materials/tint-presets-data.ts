import type { FilmType } from '@tint/shared-types';
import { andaTintPresets } from './anda-tint-presets.js';

export const tintApplications = {
  vehicle: 'Vehicles and electric carts',
  building: 'Homes and buildings',
  marine: 'Yachts and boats',
} as const;

export interface TintPreset {
  code: string;
  name: string;
  application: keyof typeof tintApplications;
  kind: 'film' | 'supply';
  filmType?: FilmType;
  vlt?: number;
  roll?: { widthMm: number; lengthMm: number };
  source?: { name: string; url: string };
  note?: string;
}

// Generic starting points. Confirm the exact product's VLT before saving a material.
const ranges: readonly [
  application: TintPreset['application'], code: string, name: string, type: FilmType, shades: readonly number[],
][] = [
  ['vehicle', 'AUTO-DYED', 'Automotive dyed', 'dyed', [5, 20, 35, 50]],
  ['vehicle', 'AUTO-CARBON', 'Automotive carbon', 'carbon', [5, 15, 35, 50]],
  ['vehicle', 'AUTO-CERAMIC', 'Automotive ceramic', 'ceramic', [5, 15, 20, 35, 50, 70]],
  ['vehicle', 'AUTO-NANO', 'Automotive nano ceramic', 'nanoCeramic', [35, 70]],
  ['vehicle', 'AUTO-CLEAR', 'Automotive clear heat rejection', 'clearHeatRejection', [80, 90]],
  ['building', 'BLDG-SOLAR', 'Architectural neutral solar control', 'ceramic', [35, 50, 70]],
  ['building', 'BLDG-REFLECT', 'Architectural reflective solar control', 'metallic', [15, 25, 35]],
  ['building', 'BLDG-DUAL', 'Architectural dual-reflective solar control', 'metallic', [15, 25]],
  ['building', 'BLDG-CLEAR', 'Architectural clear heat rejection', 'clearHeatRejection', [70, 80]],
  ['building', 'BLDG-SECURITY', 'Architectural clear security', 'security', [85]],
  ['marine', 'MAR-SOLAR', 'Marine neutral solar control', 'ceramic', [35, 50, 70]],
  ['marine', 'MAR-CLEAR', 'Marine clear heat rejection', 'clearHeatRejection', [80]],
];

export const tintPresets: TintPreset[] = [
  ...andaTintPresets,
  ...ranges.flatMap(([application, prefix, label, filmType, shades]) =>
    shades.map((vlt) => ({ code: prefix + '-' + vlt, name: label + ' ' + vlt + '%', application, kind: 'film' as const, filmType, vlt })),
  ),
];
