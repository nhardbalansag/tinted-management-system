import { calculatorLimits } from '@tint/shared-types';
import type {
  ActualCalculation, ActualEstimateInput, ActualFilmLine, CalculatorStock, EstimateFilm, EstimateLot, EstimateWindow,
  FilmEstimate, PlannedCalculation, SupplyEstimate, SupplyUsage,
} from '@tint/shared-types';
import { allocateStockCost } from './inventory.js';
import { roundCentavos } from './money.js';
import { packFilm, withWaste } from './shelf-layout.js';
import type { Piece } from './shelf-layout.js';

export class CalculationError extends Error {}

interface PlanInput {
  mode: 'template' | 'custom';
  windows: (EstimateWindow & { sourceIndex?: number })[];
  supplies: SupplyUsage[];
  wasteBasisPoints: number;
  minOffcutEdgeMm: number;
  useRemnants: boolean;
}

function removedCost(lot: EstimateLot, quantity: number) {
  const baseline = lot.physicalBase ?? lot.availableBase;
  return allocateStockCost(lot.originalCostCentavos, baseline, lot.originalBase)
    - allocateStockCost(lot.originalCostCentavos, baseline - quantity, lot.originalBase);
}

function sumCosts(costs: number[]) {
  return roundCentavos(costs.reduce((sum, value) => sum + BigInt(value), 0n), 1n);
}

function calculateSupplies(stock: CalculatorStock, requested: SupplyUsage[]): SupplyEstimate[] {
  return requested.map((row) => {
    const material = stock.supplies.find((item) => item.id === row.materialId);
    if (!material) throw new CalculationError('Choose a consumable supply from Materials.');
    const candidates = stock.supplyLots.filter(({ materialId }) => materialId === material.id)
      .sort((a, b) => a.receivedOn.localeCompare(b.receivedOn) || a.id - b.id);
    let remaining = row.quantityBase;
    const lots: SupplyEstimate['lots'] = [];
    for (const lot of candidates) {
      const quantityBase = Math.min(remaining, lot.availableBase);
      if (!quantityBase) break;
      lots.push({ id: lot.id, quantityBase, costCentavos: removedCost(lot, quantityBase) });
      remaining -= quantityBase;
    }
    return {
      ...row, name: material.name, stockUnit: material.stockUnit, lots,
      availableBase: candidates.reduce((total, lot) => total + lot.availableBase, 0),
      catalogCostCentavos: allocateStockCost(material.costCentavos, row.quantityBase, material.quantityBase),
      stockCostCentavos: remaining > 0 ? null : sumCosts(lots.map(({ costCentavos }) => costCentavos)),
    };
  });
}

function estimateFilm(film: EstimateFilm, windows: PlanInput['windows'], stock: CalculatorStock, input: PlanInput): FilmEstimate {
  let glassAreaMm2 = 0;
  let cutAreaMm2 = 0;
  const pieces: Piece[] = [];
  for (const window of windows) {
    const widthMm = window.widthMm + 2 * window.allowanceMm;
    const lengthMm = window.heightMm + 2 * window.allowanceMm;
    glassAreaMm2 += window.widthMm * window.heightMm * window.quantity;
    cutAreaMm2 += widthMm * lengthMm * window.quantity;
    for (let copy = 0; copy < window.quantity; copy += 1) {
      pieces.push({ name: window.name, widthMm, lengthMm, allowRotation: window.allowRotation,
        ...(window.sourceIndex === undefined ? {} : { sourceIndex: window.sourceIndex }) });
    }
  }
  const areaWithWasteMm2 = withWaste(cutAreaMm2, input.wasteBasisPoints);
  const rolls = stock.rolls.filter((item) => item.materialId === film.id);
  const remnants = input.useRemnants ? stock.remnants.filter((item) => item.materialId === film.id) : [];
  const { plans, unplaced } = packFilm(pieces, rolls, remnants, input.wasteBasisPoints, input.minOffcutEdgeMm);
  return {
    id: film.id, name: film.name, pieceCount: pieces.length, glassAreaMm2, cutAreaMm2, areaWithWasteMm2, plans, unplaced,
    catalogCostCentavos: allocateStockCost(film.costCentavos, areaWithWasteMm2, film.widthMm * film.lengthMm),
  };
}

export function calculateFilmPlan(input: PlanInput, stock: CalculatorStock): PlannedCalculation {
  if (input.windows.reduce((count, window) => count + window.quantity, 0) > calculatorLimits.pieces) {
    throw new CalculationError('An estimate can contain up to 500 pieces.');
  }

  const films = [...new Set(input.windows.map(({ filmId }) => filmId))].map((id) => {
    const film = stock.films.find((item) => item.id === id);
    if (!film) throw new CalculationError('Choose a tint film from Materials for every included window.');
    return estimateFilm(film, input.windows.filter((window) => window.filmId === film.id), stock, input);
  });
  const supplies = calculateSupplies(stock, input.supplies);
  const complete = films.every(({ unplaced }) => !unplaced.length) && supplies.every(({ stockCostCentavos }) => stockCostCentavos !== null);
  const filmCosts = films.flatMap(({ plans }) => plans.map(({ costCentavos }) => costCentavos));

  return {
    mode: input.mode, films, supplies,
    glassAreaMm2: films.reduce((total, film) => total + film.glassAreaMm2, 0),
    cutAreaMm2: films.reduce((total, film) => total + film.cutAreaMm2, 0),
    areaWithWasteMm2: films.reduce((total, film) => total + film.areaWithWasteMm2, 0),
    catalogCostCentavos: sumCosts([...films, ...supplies].map(({ catalogCostCentavos }) => catalogCostCentavos)),
    stockCostCentavos: complete ? sumCosts([...filmCosts, ...supplies.map(({ stockCostCentavos }) => stockCostCentavos ?? 0)]) : null,
  };
}

export function calculateActualUsage(input: ActualEstimateInput, stock: CalculatorStock): ActualCalculation {
  const film: ActualFilmLine[] = input.film.map((usage) => {
    if (usage.type === 'roll') {
      const roll = stock.rolls.find((item) => item.id === usage.id);
      if (!roll || usage.lengthMm > roll.availableBase) {
        throw new CalculationError('Roll #' + usage.id + ' does not have enough length available for that usage.');
      }
      return {
        type: usage.type, id: roll.id,
        name: stock.films.find(({ id }) => id === roll.materialId)?.name ?? 'Tint film',
        widthMm: roll.widthMm, lengthMm: usage.lengthMm, costCentavos: removedCost(roll, usage.lengthMm),
      };
    }

    const remnant = stock.remnants.find((item) => item.id === usage.id);
    if (!remnant) throw new CalculationError('Remnant #' + usage.id + ' is no longer available.');
    return {
      type: usage.type, id: remnant.id,
      name: stock.films.find(({ id }) => id === remnant.materialId)?.name ?? 'Tint film',
      widthMm: remnant.widthMm, lengthMm: remnant.lengthMm, costCentavos: remnant.costCentavos,
    };
  });
  const supplies = calculateSupplies(stock, input.supplies);
  const complete = supplies.every(({ stockCostCentavos }) => stockCostCentavos !== null);
  return {
    mode: 'actual', film, supplies,
    areaDrawnMm2: film.reduce((total, line) => total + line.widthMm * line.lengthMm, 0),
    stockCostCentavos: complete ? sumCosts([
      ...film.map(({ costCentavos }) => costCentavos), ...supplies.map(({ stockCostCentavos }) => stockCostCentavos ?? 0),
    ]) : null,
  };
}

export function afterEstimatedDraw(stock: CalculatorStock, plan: PlannedCalculation): CalculatorStock {
  const lengths = new Map<number, number>();
  const usedRemnants = new Set<number>();
  for (const { plans } of plan.films) {
    for (const piece of plans) {
      if (piece.type === 'roll') lengths.set(piece.id, piece.drawLengthMm);
      else usedRemnants.add(piece.id);
    }
  }
  const amounts = new Map<number, number>();
  for (const { lots } of plan.supplies) {
    for (const { id, quantityBase } of lots) amounts.set(id, (amounts.get(id) ?? 0) + quantityBase);
  }
  const remaining = <T extends EstimateLot>(row: T, draw: number): T => ({
    ...row, availableBase: row.availableBase - draw,
    ...(row.physicalBase === undefined ? {} : { physicalBase: row.physicalBase - draw }),
  });
  return {
    ...stock,
    rolls: stock.rolls.map((row) => remaining(row, lengths.get(row.id) ?? 0))
      .filter(({ availableBase }) => availableBase > 0),
    remnants: stock.remnants.filter(({ id }) => !usedRemnants.has(id)),
    supplyLots: stock.supplyLots.map((row) => remaining(row, amounts.get(row.id) ?? 0))
      .filter(({ availableBase }) => availableBase > 0),
  };
}
