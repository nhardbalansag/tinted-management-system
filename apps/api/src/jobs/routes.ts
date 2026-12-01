import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import type { ZodType } from 'zod';
import { CalculationError } from '@tint/calculation-engine';
import {
  catalogIdSchema, jobCancelSchema, jobCompletionSchema, jobConvertSchema, jobQuerySchema, jobReverseSchema,
  jobRevisionSchema, jobScheduleSchema,
} from '@tint/validation';
import type { DatabaseConnection } from '../database/connection.js';
import { OperationConflict } from '../database/operations.js';
import { getSqliteCode } from '../database/sqlite-error.js';
import { InventoryError } from '../inventory/service.js';
import { QuotationError } from '../quotations/pricing.js';
import { completeJob, reverseJob } from './completion.js';
import { cutPlanSheetSvg, getCutPlan, getCutPlanExport } from './cut-plan.js';
import { changeJob, convertQuotation, findJobForQuotation, getJob, getJobStock, JobError, listJobs } from './service.js';

function parse<T>(schema: ZodType<T>, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new JobError(400, parsed.error.issues[0]?.message ?? 'Check the job order details.');
  return parsed.data;
}

function readId(value: unknown) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new JobError(400, 'Invalid job order or quotation ID.');
  return parse(catalogIdSchema, Number(value));
}

export function createJobsRouter(db: DatabaseConnection['db']) {
  const router = Router();
  router.get('/', (req, res) => { res.json(listJobs(db, parse(jobQuerySchema, req.query))); });
  router.post('/from-quotation', (req, res) => {
    const { quotationId } = parse(jobConvertSchema, req.body);
    const result = convertQuotation(db, quotationId);
    res.status(result.replayed ? 200 : 201).json(result);
  });
  router.get('/for-quotation/:id', (req, res) => { res.json(findJobForQuotation(db, readId(req.params.id))); });
  router.get('/:id', (req, res) => { res.json(getJob(db, readId(req.params.id))); });
  router.get('/:id/stock', (req, res) => { res.json(getJobStock(db, readId(req.params.id))); });
  router.get('/:id/cut-plan', (req, res) => { res.json(getCutPlan(db, readId(req.params.id))); });
  router.get('/:id/cut-plan/:revision/download', (req, res) => {
    const plan = getCutPlanExport(db, readId(req.params.id), readId(req.params.revision));
    res.attachment('cut-plan-job-' + plan.jobId + '-r' + plan.planRevision + '.json').json(plan);
  });
  router.get('/:id/cut-plan/:revision/sheets/:sheetId/svg', (req, res) => {
    const plan = getCutPlanExport(db, readId(req.params.id), readId(req.params.revision));
    const sheetId = readId(req.params.sheetId);
    const sheet = plan.sheets.find(({ id }) => id === sheetId);
    if (!sheet) throw new JobError(404, 'The cut plan sheet was not found.');
    res.attachment('cut-plan-job-' + plan.jobId + '-r' + plan.planRevision + '-sheet-' + sheet.id + '.svg')
      .type('image/svg+xml').send(cutPlanSheetSvg(plan, sheet));
  });
  router.post('/:id/schedule', (req, res) => {
    changeJob(db, readId(req.params.id), { action: 'schedule', ...parse(jobScheduleSchema, req.body) });
    res.sendStatus(204);
  });
  router.post('/:id/replan', (req, res) => {
    changeJob(db, readId(req.params.id), { action: 'replan', ...parse(jobRevisionSchema, req.body) });
    res.sendStatus(204);
  });
  router.post('/:id/start', (req, res) => {
    changeJob(db, readId(req.params.id), { action: 'start', ...parse(jobRevisionSchema, req.body) });
    res.sendStatus(204);
  });
  router.post('/:id/cancel', (req, res) => {
    changeJob(db, readId(req.params.id), { action: 'cancel', ...parse(jobCancelSchema, req.body) });
    res.sendStatus(204);
  });
  router.post('/:id/complete', (req, res) => {
    const result = completeJob(db, readId(req.params.id), parse(jobCompletionSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });
  router.post('/:id/reverse', (req, res) => {
    const result = reverseJob(db, readId(req.params.id), parse(jobReverseSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });

  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof JobError || error instanceof InventoryError || error instanceof QuotationError || error instanceof OperationConflict) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error instanceof CalculationError || error instanceof RangeError) {
      res.status(400).json({ error: error instanceof RangeError ? 'Job costs exceed the supported range.' : error.message });
      return;
    }
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      next(error);
      return;
    }
    next(new Error('Job order request failed (' + (getSqliteCode(error) ?? 'unexpected error') + ').'));
  };
  router.use(onError);
  return router;
}
