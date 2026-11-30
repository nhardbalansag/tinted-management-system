import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import { calculateActualUsage, calculateFilmPlan, CalculationError } from '@tint/calculation-engine';
import type { EstimateWindow, TemplateEstimateInput } from '@tint/shared-types';
import { calculatorInputSchema } from '@tint/validation';
import type { DatabaseConnection } from '../database/connection.js';
import { getVariant, VehicleError } from '../vehicles/service.js';
import { getCalculatorStock } from './stock.js';

function resolveWindowMeasurements(db: DatabaseConnection['db'], input: TemplateEstimateInput): EstimateWindow[] {
  const template = getVariant(db, input.templateId);
  return input.windows.map(({ windowId, filmId, allowRotation }) => {
    const measurement = template.windows.find(({ id }) => id === windowId);
    if (!measurement) throw new CalculationError('An included window no longer belongs to this template. Reopen it to refresh the measurements.');
    const { name, widthMm, heightMm, quantity, allowanceMm } = measurement;
    return { name, widthMm, heightMm, quantity, allowanceMm, filmId, allowRotation };
  });
}

export function createCalculatorRouter(db: DatabaseConnection['db']) {
  const router = Router();
  router.get('/options', (_req, res) => {
    const { films, supplies, rolls, remnants } = getCalculatorStock(db);
    res.json({ films, supplies, rolls, remnants });
  });

  router.post('/estimate', (req, res) => {
    const parsed = calculatorInputSchema.safeParse(req.body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const row = issue?.path[1];
      const prefix = typeof row === 'number' ? 'Line ' + (row + 1) + '. ' : '';
      res.status(400).json({ error: prefix + (issue?.message ?? 'Check the calculation inputs.') });
      return;
    }

    const input = parsed.data;
    const stock = getCalculatorStock(db);
    if (input.mode === 'actual') {
      res.json(calculateActualUsage(input, stock));
      return;
    }

    const windows = input.mode === 'template' ? resolveWindowMeasurements(db, input) : input.windows;
    res.json(calculateFilmPlan({ ...input, windows }, stock));
  });

  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof CalculationError || error instanceof VehicleError) {
      res.status(error instanceof VehicleError ? error.status : 400).json({ error: error.message });
      return;
    }
    if (error instanceof RangeError) {
      res.status(400).json({ error: 'The measurements and material costs exceed the calculation limits.' });
      return;
    }
    next(error);
  };
  router.use(onError);
  return router;
}
