import type { FilmType } from '@tint/shared-types';
import type { TintPreset } from './tint-presets-data.js';

export const andaMotors = 'Anda Motors';

// The listing supplies model codes and roll sizes. It does not specify VLT.
const tintRolls: readonly [
  code: string, name: string, productId: number, categoryId: number, filmType?: FilmType, note?: string,
][] = [
  ['KY-12BK35', 'Professional Nano Ceramic + Metal · Light Black', 105735, 607, 'nanoCeramic'],
  ['KY-12BK20', 'Professional Nano Ceramic + Metal · Medium Black', 105734, 607, 'nanoCeramic'],
  ['KY-12BK05', 'Professional Nano Ceramic + Metal · Super Black', 105733, 607, 'nanoCeramic'],
  ['KY-11BK35', 'Premium Nano Ceramic · Light Black', 105732, 607, 'nanoCeramic'],
  ['KY-11BK20', 'Premium Nano Ceramic · Medium Black', 105731, 607, 'nanoCeramic'],
  ['KY-11BK05', 'Premium Nano Ceramic · Super Black', 105730, 607, 'nanoCeramic'],
  ['KY-08BK35', 'Regular Nano Ceramic · Light Black', 105359, 610, 'nanoCeramic'],
  ['KY-08BK20', 'Regular Nano Ceramic', 105358, 610, 'nanoCeramic', 'The listing gives both Light Black and Medium Black. Confirm the shade on the roll.'],
  ['KY-08BK05', 'Regular Nano Ceramic · Super Black', 105357, 610, 'nanoCeramic'],
  ['KY-01BK75', 'Tint · Neutral Light Black', 104757, 610],
  ['KY-01BK50', 'Tint · Neutral Black', 104748, 610],
  ['KY-09BK20', 'Magic Tint · Neutral Black', 104182, 527],
  ['KY-09BK10', 'Magic Tint · Medium Black', 104181, 527],
  ['KY-09BK05', 'Magic Tint · Dark Black', 104180, 527],
  ['KY-01BK20', 'Tint · Medium Black', 102984, 610],
];

function listing(productId: number, categoryId: number) {
  return {
    name: andaMotors,
    url: 'https://www.andamotors.ph/index.php?g=portal&m=product&a=index&id=' + productId + '&cid=' + categoryId,
  };
}

export const andaTintPresets: TintPreset[] = [
  ...tintRolls.map(([code, name, productId, categoryId, filmType, note]): TintPreset => ({
    code, name, filmType, note, kind: 'film', application: 'vehicle',
    roll: { widthMm: 1520, lengthMm: 30000 },
    source: listing(productId, categoryId),
  })),
  {
    code: 'KY-TM01',
    name: 'Clear Paint Protection Film · 7.5 mil · 1.52 m wide',
    kind: 'supply',
    application: 'vehicle',
    roll: { widthMm: 1520, lengthMm: 15000 },
    source: listing(108154, 435),
  },
];
