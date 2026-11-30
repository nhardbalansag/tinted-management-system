import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import type { ZodType } from 'zod';
import {
  catalogIdSchema, inventoryQuerySchema, inventoryReverseSchema, receiptInputSchema, stockMovementSchema,
} from '@tint/validation';
import type { DatabaseConnection } from '../database/connection.js';
import { OperationConflict } from '../database/operations.js';
import {
  inventoryOptions, inventorySummary, listLots, listMovements, listReceipts, listRemnants, listStock, receiptDetail,
} from './queries.js';
import { listStockReservations } from '../jobs/service.js';
import { InventoryError, recordOutgoing, recordReceipt, reverseMovement } from './service.js';

function parse<T>(schema: ZodType<T>, raw: unknown) {
  const parsed = schema.safeParse(raw);
  if (parsed.success) return parsed.data;
  throw new InventoryError(400, parsed.error.issues[0]?.message ?? 'Check the stock details.');
}

export function createInventoryRouter(db: DatabaseConnection['db']) {
  const router = Router();
  router.get('/reservations', (req, res) => { res.json(listStockReservations(db, parse(inventoryQuerySchema, req.query))); });
  router.get('/summary', (_req, res) => { res.json(inventorySummary(db)); });
  router.get('/options', (_req, res) => { res.json(inventoryOptions(db)); });
  router.get('/stock', (req, res) => { res.json(listStock(db, parse(inventoryQuerySchema, req.query))); });
  router.get('/lots', (req, res) => { res.json(listLots(db, parse(inventoryQuerySchema, req.query))); });
  router.get('/remnants', (req, res) => { res.json(listRemnants(db, parse(inventoryQuerySchema, req.query))); });
  router.get('/purchases', (req, res) => { res.json(listReceipts(db, parse(inventoryQuerySchema, req.query))); });
  router.get('/movements', (req, res) => { res.json(listMovements(db, parse(inventoryQuerySchema, req.query))); });

  router.get('/purchases/:id', (req, res) => {
    const id = parse(catalogIdSchema, /^\d+$/.test(req.params.id) ? Number(req.params.id) : undefined);
    const receipt = receiptDetail(db, id);
    if (!receipt) throw new InventoryError(404, 'The receipt was not found.');
    res.json(receipt);
  });

  router.post('/purchases', (req, res) => {
    const result = recordReceipt(db, parse(receiptInputSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });
  router.post('/movements', (req, res) => {
    const result = recordOutgoing(db, parse(stockMovementSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });
  router.post('/reversals', (req, res) => {
    const result = reverseMovement(db, parse(inventoryReverseSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });

  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof InventoryError || error instanceof OperationConflict) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    next(error);
  };
  router.use(onError);
  return router;
}
