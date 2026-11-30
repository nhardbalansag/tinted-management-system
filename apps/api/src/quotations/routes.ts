import { asc, sql } from 'drizzle-orm';
import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import type { ZodType } from 'zod';
import { CalculationError, PricingError } from '@tint/calculation-engine';
import {
  catalogIdSchema, quotationDecisionSchema, quotationInputSchema, quotationIssueSchema, quotationQuerySchema,
  quotationRevisionSchema, quotationUpdateSchema,
} from '@tint/validation';
import type { DatabaseConnection } from '../database/connection.js';
import { servicePackages } from '../database/services-schema.js';
import { getSqliteCode } from '../database/sqlite-error.js';
import { ServiceError } from '../services/service.js';
import { VehicleError } from '../vehicles/service.js';
import { renderQuotationPdf } from './pdf.js';
import { estimateQuotation, QuotationError } from './pricing.js';
import { decideQuotation, getQuotation, getQuotationVersion, issueQuotation, listQuotations, reviseQuotation, saveQuotation } from './service.js';

function parse<T>(schema: ZodType<T>, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new QuotationError(400, parsed.error.issues[0]?.message ?? 'Check the quotation details.');
  return parsed.data;
}

function readId(value: unknown) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new QuotationError(400, 'Invalid quotation or version ID.');
  return parse(catalogIdSchema, Number(value));
}

export function createQuotationsRouter(db: DatabaseConnection['db']) {
  const router = Router();

  router.get('/', (req, res) => { res.json(listQuotations(db, parse(quotationQuerySchema, req.query))); });
  router.get('/packages', (_req, res) => {
    res.json(db.select({ id: servicePackages.id, name: servicePackages.name }).from(servicePackages)
      .orderBy(sql`lower(${servicePackages.name})`, asc(servicePackages.id)).all());
  });
  router.post('/preview', (req, res) => { res.json(estimateQuotation(db, parse(quotationInputSchema, req.body))); });
  router.post('/', (req, res) => { res.status(201).json(saveQuotation(db, parse(quotationInputSchema, req.body))); });
  router.get('/:id', (req, res) => { res.json(getQuotation(db, readId(req.params.id))); });
  router.put('/:id', (req, res) => {
    const { revision, ...input } = parse(quotationUpdateSchema, req.body);
    res.json(saveQuotation(db, input, { id: readId(req.params.id), revision }));
  });
  router.post('/:id/issue', (req, res) => {
    const { revision, token } = parse(quotationIssueSchema, req.body);
    res.status(201).json(issueQuotation(db, readId(req.params.id), revision, token));
  });
  router.post('/:id/revise', (req, res) => {
    const { revision } = parse(quotationRevisionSchema, req.body);
    reviseQuotation(db, readId(req.params.id), revision);
    res.sendStatus(204);
  });
  router.post('/:id/decision/:outcome', (req, res) => {
    const { outcome } = req.params;
    if (outcome !== 'approved' && outcome !== 'declined') throw new QuotationError(404, 'Quotation decision was not found.');
    decideQuotation(db, readId(req.params.id), { ...parse(quotationDecisionSchema, req.body), outcome });
    res.sendStatus(204);
  });
  router.get('/:id/versions/:version', (req, res) => {
    res.json(getQuotationVersion(db, readId(req.params.id), readId(req.params.version)));
  });
  router.get('/:id/versions/:version/pdf/:audience', async (req, res) => {
    const { audience } = req.params;
    if (audience !== 'customer' && audience !== 'owner') throw new QuotationError(404, 'Quotation document was not found.');
    const version = getQuotationVersion(db, readId(req.params.id), readId(req.params.version));
    const pdf = await renderQuotationPdf(version, audience);
    res.attachment(version.number + '-v' + version.version + '-' + audience + '.pdf').type('pdf').send(pdf);
  });

  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof QuotationError || error instanceof ServiceError || error instanceof VehicleError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error instanceof CalculationError || error instanceof PricingError || error instanceof RangeError) {
      res.status(400).json({ error: error instanceof RangeError ? 'Quotation totals exceed the supported range.' : error.message });
      return;
    }
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      next(error);
      return;
    }
    next(new Error('Quotation request failed (' + (getSqliteCode(error) ?? 'unexpected error') + ').'));
  };
  router.use(onError);
  return router;
}
