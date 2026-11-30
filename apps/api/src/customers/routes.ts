import { and, eq } from 'drizzle-orm';
import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import type { ZodType } from 'zod';
import {
  catalogIdSchema, catalogQuerySchema, customerHistoryQuerySchema, customerInputSchema, customerServiceInputSchema,
  customerUpdateSchema, customerVehicleInputSchema, customerVehicleUpdateSchema,
} from '@tint/validation';
import type { DatabaseConnection } from '../database/connection.js';
import { customers } from '../database/customers-schema.js';
import { getSqliteCode } from '../database/sqlite-error.js';
import { CustomerError, getCustomer, listCustomerHistory, listCustomers, recordCustomerService, requireCustomer, saveCustomerVehicle } from './service.js';

function parse<T>(schema: ZodType<T>, input: unknown) {
  const parsed = schema.safeParse(input);
  if (parsed.success) return parsed.data;
  throw new CustomerError(400, parsed.error.issues[0]?.message ?? 'Check the customer details.');
}

function readId(value: unknown) {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) throw new CustomerError(400, 'Invalid customer or vehicle ID.');
  return parse(catalogIdSchema, Number(value));
}

export function createCustomersRouter(db: DatabaseConnection['db']) {
  const router = Router();

  router.get('/', (req, res) => { res.json(listCustomers(db, parse(catalogQuerySchema, req.query))); });
  router.post('/', (req, res) => {
    const input = parse(customerInputSchema, req.body);
    const created = db.insert(customers).values(input).returning({ id: customers.id }).get();
    res.status(201).json(created);
  });
  router.get('/:customerId', (req, res) => { res.json(getCustomer(db, readId(req.params.customerId))); });
  router.put('/:customerId', (req, res) => {
    const id = readId(req.params.customerId);
    const { revision, ...input } = parse(customerUpdateSchema, req.body);
    const result = db.update(customers).set({ ...input, revision: revision + 1 })
      .where(and(eq(customers.id, id), eq(customers.revision, revision))).run();
    if (!result.changes) {
      requireCustomer(db, id);
      throw new CustomerError(409, 'This customer changed in another session. Reopen the profile to edit the latest details.');
    }
    res.sendStatus(204);
  });

  router.post('/:customerId/vehicles', (req, res) => {
    const input = parse(customerVehicleInputSchema, req.body);
    res.status(201).json(saveCustomerVehicle(db, readId(req.params.customerId), input));
  });
  router.put('/:customerId/vehicles/:vehicleId', (req, res) => {
    const { revision, ...input } = parse(customerVehicleUpdateSchema, req.body);
    saveCustomerVehicle(db, readId(req.params.customerId), input, { id: readId(req.params.vehicleId), revision });
    res.sendStatus(204);
  });

  router.get('/:customerId/history', (req, res) => {
    res.json(listCustomerHistory(db, readId(req.params.customerId), parse(customerHistoryQuerySchema, req.query)));
  });
  router.post('/:customerId/history', (req, res) => {
    const input = parse(customerServiceInputSchema, req.body);
    res.status(201).json(recordCustomerService(db, readId(req.params.customerId), input));
  });

  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof CustomerError) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      next(error);
      return;
    }
    next(new Error('Customer request failed (' + (getSqliteCode(error) ?? 'unexpected error') + ').'));
  };
  router.use(onError);
  return router;
}
