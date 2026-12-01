import type { CutPiece, CutRectangle, EstimateRemnant, EstimateRoll, FilmStockPlan } from '@tint/shared-types';
import { allocateStockCost } from './inventory.js';

export interface Piece {
  name: string;
  sourceIndex?: number;
  widthMm: number;
  lengthMm: number;
  allowRotation: boolean;
}

interface Shelf {
  alongMm: number;
  lengthMm: number;
  usedWidthMm: number;
  pieces: CutPiece[];
}

interface Sheet {
  type: 'roll' | 'remnant';
  id: number;
  widthMm: number;
  lengthMm: number;
  costCentavos: number;
  originalLengthMm: number;
  costBasisLengthMm: number;
  layoutLengthMm: number;
  shelves: Shelf[];
}

interface Placement {
  sheet: Sheet;
  shelf: Shelf | undefined;
  widthMm: number;
  lengthMm: number;
  rotated: boolean;
  score: number[];
}

export function withWaste(quantity: number, basisPoints: number) {
  return quantity + Math.ceil(quantity * basisPoints / 10_000);
}

function choosePlacement(sheets: Sheet[], piece: Piece, waste: number): Placement | undefined {
  let best: Placement | undefined;
  const orientations = [{ widthMm: piece.widthMm, lengthMm: piece.lengthMm, rotated: false }];
  if (piece.allowRotation && piece.widthMm !== piece.lengthMm) {
    orientations.push({ widthMm: piece.lengthMm, lengthMm: piece.widthMm, rotated: true });
  }

  for (const sheet of sheets) {
    for (const orientation of orientations) {
      for (const shelf of [...sheet.shelves, undefined]) {
        const gap = sheet.widthMm - (shelf?.usedWidthMm ?? 0) - orientation.widthMm;
        if (gap < 0 || (shelf && orientation.lengthMm > shelf.lengthMm)) continue;
        const added = shelf ? 0 : orientation.lengthMm;
        const nextLength = sheet.layoutLengthMm + added;
        if (withWaste(nextLength, waste) > sheet.lengthMm) continue;

        const reused = sheet.shelves.length ? 0 : 1;
        const score = sheet.type === 'remnant'
          ? [reused, sheet.widthMm * sheet.lengthMm, added, gap, sheet.id, Number(orientation.rotated)]
          : [added, reused, gap, sheet.id, Number(orientation.rotated)];
        const firstDifference = best ? score.findIndex((value, index) => value !== best?.score[index]) : -1;
        if (!best || (firstDifference >= 0 && score[firstDifference]! < best.score[firstDifference]!)) {
          best = { sheet, shelf, ...orientation, score };
        }
      }
    }
  }
  return best;
}

function place({ sheet, shelf, widthMm, lengthMm, rotated }: Placement, { name, sourceIndex }: Piece) {
  if (!shelf) {
    shelf = { alongMm: sheet.layoutLengthMm, lengthMm, usedWidthMm: 0, pieces: [] };
    sheet.shelves.push(shelf);
    sheet.layoutLengthMm += shelf.lengthMm;
  }
  shelf.pieces.push({ acrossMm: shelf.usedWidthMm, alongMm: shelf.alongMm, widthMm, lengthMm, rotated, name,
    ...(sourceIndex === undefined ? {} : { sourceIndex }) });
  shelf.usedWidthMm += widthMm;
}

function rollOffcuts(sheet: Sheet, minEdge: number): CutRectangle[] {
  return sheet.shelves.flatMap((shelf) => {
    const tail = {
      acrossMm: shelf.usedWidthMm, alongMm: shelf.alongMm,
      widthMm: sheet.widthMm - shelf.usedWidthMm, lengthMm: shelf.lengthMm,
    };
    const gaps = shelf.pieces.map((piece) => ({
      acrossMm: piece.acrossMm, alongMm: shelf.alongMm + piece.lengthMm,
      widthMm: piece.widthMm, lengthMm: shelf.lengthMm - piece.lengthMm,
    }));
    return [tail, ...gaps].filter(({ widthMm, lengthMm }) => widthMm >= minEdge && lengthMm >= minEdge);
  });
}

function describe(sheet: Sheet, waste: number, minEdge: number): FilmStockPlan {
  const isRoll = sheet.type === 'roll';
  const drawLengthMm = isRoll ? withWaste(sheet.layoutLengthMm, waste) : sheet.lengthMm;
  const costCentavos = isRoll
    ? allocateStockCost(sheet.costCentavos, sheet.costBasisLengthMm, sheet.originalLengthMm)
      - allocateStockCost(sheet.costCentavos, sheet.costBasisLengthMm - drawLengthMm, sheet.originalLengthMm)
    : sheet.costCentavos;
  return {
    type: sheet.type, id: sheet.id, stockWidthMm: sheet.widthMm, stockLengthMm: sheet.lengthMm,
    layoutLengthMm: sheet.layoutLengthMm, drawLengthMm,
    bufferLengthMm: isRoll ? drawLengthMm - sheet.layoutLengthMm : 0,
    areaDrawnMm2: sheet.widthMm * drawLengthMm,
    costCentavos,
    pieces: sheet.shelves.flatMap(({ pieces }) => pieces),
    offcuts: isRoll ? rollOffcuts(sheet, minEdge) : [],
  };
}

export function packFilm(pieces: Piece[], rolls: EstimateRoll[], remnants: EstimateRemnant[], waste: number, minEdge: number) {
  const rollSheets: Sheet[] = rolls.map((item) => ({
    type: 'roll', id: item.id, widthMm: item.widthMm, lengthMm: item.availableBase,
    originalLengthMm: item.originalBase, costBasisLengthMm: item.physicalBase ?? item.availableBase, costCentavos: item.originalCostCentavos, layoutLengthMm: 0, shelves: [],
  }));
  const remnantSheets: Sheet[] = remnants.map((item) => ({
    type: 'remnant', id: item.id, widthMm: item.widthMm, lengthMm: item.lengthMm,
    originalLengthMm: item.lengthMm, costBasisLengthMm: item.lengthMm, costCentavos: item.costCentavos, layoutLengthMm: 0, shelves: [],
  }));
  const unplaced: { name: string; widthMm: number; lengthMm: number }[] = [];
  const ordered = [...pieces].sort((a, b) =>
    Math.max(b.widthMm, b.lengthMm) - Math.max(a.widthMm, a.lengthMm)
    || b.widthMm * b.lengthMm - a.widthMm * a.lengthMm);
  for (const piece of ordered) {
    const chosen = choosePlacement(remnantSheets, piece, 0) ?? choosePlacement(rollSheets, piece, waste);
    if (chosen) place(chosen, piece);
    else unplaced.push({ name: piece.name, widthMm: piece.widthMm, lengthMm: piece.lengthMm });
  }

  const plans = [...remnantSheets, ...rollSheets].filter((sheet) => sheet.shelves.length)
    .map((sheet) => describe(sheet, waste, minEdge));
  return { plans, unplaced };
}
