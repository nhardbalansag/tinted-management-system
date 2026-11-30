import { asc, count, eq, sql } from 'drizzle-orm';
import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import type { ZodType } from 'zod';
import { CalculationError, PricingError } from '@tint/calculation-engine';
import {
  catalogIdSchema, catalogQuerySchema, laborRateInputSchema, pricingDefaultsSchema, serviceInputSchema,
  servicePreviewSchema, serviceUpdateSchema,
} from '@tint/validation';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { laborRates, pricingDefaults, servicePackages } from '../database/services-schema.js';
import { getSqliteCode } from '../database/sqlite-error.js';
import { VehicleError } from '../vehicles/service.js';
import {
  getServiceOptions, getServicePackage, listServicePackages, previewService, readPricingDefaults, saveServicePackage, ServiceError,
} from './service.js';

function parse<T>(schema: ZodType<T>, input: unknown) {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  throw new ServiceError(400, parsed.error.issues[0]?.message ?? 'Check the service details.');
}

function readId(value: unknown) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new ServiceError(400, 'Invalid service record ID.');
  return parse(catalogIdSchema, Number(value));
}

function write<T>(action: () => T, duplicate?: string) {
  try {
    return action();
  } catch (error) {
    const code = getSqliteCode(error);
    if (code === 'SQLITE_CONSTRAINT_UNIQUE' && duplicate) throw new ServiceError(409, duplicate);
    if (code === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      throw new ServiceError(400, 'Choose existing materials, labor rates and vehicle templates.');
    }
    throw error;
  }
}

function removeRecord(action: () => { changes: number }, label: string) {
  try {
    if (!action().changes) throw new ServiceError(404, label + ' was not found.');
  } catch (error) {
    if (getSqliteCode(error) === 'SQLITE_CONSTRAINT_FOREIGNKEY') {
      throw new ServiceError(409, label + ' is still used by another record.');
    }
    throw error;
  }
}

export function createServicesRouter(db: DatabaseConnection['db']) {
  const router = Router();
  router.get('/options', (_req, res) => { res.json(getServiceOptions(db)); });
  router.get('/defaults', (_req, res) => { res.json(readPricingDefaults(db)); });
  router.put('/defaults', (req, res) => {
    const { rule, ...defaults } = parse(pricingDefaultsSchema, req.body);
    db.update(pricingDefaults).set({ ...defaults, ...rule }).where(eq(pricingDefaults.id, 1)).run();
    res.sendStatus(204);
  });
  router.post('/preview', (req, res) => {
    const input = parse(servicePreviewSchema, req.body);
    res.json(previewService(db, input));
  });

  router.get('/packages', (req, res) => { res.json(listServicePackages(db, parse(catalogQuerySchema, req.query))); });
  router.get('/packages/:id', (req, res) => { res.json(getServicePackage(db, readId(req.params.id))); });
  router.post('/packages', (req, res) => {
    const input = parse(serviceInputSchema, req.body);
    res.status(201).json(write(() => saveServicePackage(db, input), 'That service package name is already in use.'));
  });
  router.put('/packages/:id', (req, res) => {
    const id = readId(req.params.id);
    const { revision, ...input } = parse(serviceUpdateSchema, req.body);
    res.json(write(() => saveServicePackage(db, input, { id, revision }), 'That service package name is already in use.'));
  });
  router.delete('/packages/:id', (req, res) => {
    const id = readId(req.params.id);
    removeRecord(() => db.delete(servicePackages).where(eq(servicePackages.id, id)).run(), 'Service package');
    res.sendStatus(204);
  });

  router.get('/labor-rates', (req, res) => {
    const query = parse(catalogQuerySchema, req.query);
    const where = search(query.q, laborRates.name);
    const items = db.select().from(laborRates).where(where).orderBy(sql`lower(${laborRates.name})`, asc(laborRates.id))
      .limit(query.pageSize).offset(offset(query)).all();
    const total = db.select({ total: count() }).from(laborRates).where(where).get()?.total ?? 0;
    res.json({ items, total, page: query.page, pageSize: query.pageSize });
  });
  router.post('/labor-rates', (req, res) => {
    const input = parse(laborRateInputSchema, req.body);
    res.status(201).json(write(() => db.insert(laborRates).values(input).returning({ id: laborRates.id }).get(),
      'That labor rate name is already in use.'));
  });
  router.put('/labor-rates/:id', (req, res) => {
    const id = readId(req.params.id);
    const input = parse(laborRateInputSchema, req.body);
    const updated = write(() => db.update(laborRates).set(input).where(eq(laborRates.id, id)).run(),
      'That labor rate name is already in use.');
    if (!updated.changes) throw new ServiceError(404, 'Labor rate was not found.');
    res.sendStatus(204);
  });
  router.delete('/labor-rates/:id', (req, res) => {
    const id = readId(req.params.id);
    removeRecord(() => db.delete(laborRates).where(eq(laborRates.id, id)).run(), 'Labor rate');
    res.sendStatus(204);
  });

  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof ServiceError || error instanceof VehicleError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error instanceof PricingError || error instanceof CalculationError) {
      res.status(400).json({ error: error.message });
      return;
    }
    if (error instanceof RangeError) {
      res.status(400).json({ error: 'The cost or price exceeds the calculation limits.' });
      return;
    }
    next(error);
  };
  router.use(onError);
  return router;
}
