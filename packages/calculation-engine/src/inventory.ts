import { roundCentavos } from './money.js';

/** Allocate by each balance or boundary so rounded differences reconcile to the original cost. */
export function allocateStockCost(totalCentavos: number, part: number, whole: number) {
  return roundCentavos(BigInt(totalCentavos) * BigInt(part), BigInt(whole));
}
