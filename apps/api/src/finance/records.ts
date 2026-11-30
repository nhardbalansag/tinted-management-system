import { businessDefaults } from '@tint/shared-types';

export class FinanceError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) { super(message); }
}

export const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: businessDefaults.timezone, dateStyle: 'short' });

export function checkCashDate(date: string, original?: string) {
  if (date > businessDate.format()) throw new FinanceError(400, 'Enter today’s date or an earlier date.');
  if (original && date < original) throw new FinanceError(400, 'The date must be on or after the original transaction.');
}
