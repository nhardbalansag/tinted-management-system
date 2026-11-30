import { Router } from 'express';
import type { ErrorRequestHandler } from 'express';
import type { ZodType } from 'zod';
import {
  accountQuerySchema, cashQuerySchema, catalogIdSchema, catalogQuerySchema, expenseCategoryInputSchema,
  expenseInputSchema, expenseQuerySchema, expenseReversalInputSchema, paymentInputSchema, refundInputSchema,
  reportQuerySchema, supplierPaymentInputSchema,
} from '@tint/validation';
import type { DatabaseConnection } from '../database/connection.js';
import { OperationConflict } from '../database/operations.js';
import { getSqliteCode } from '../database/sqlite-error.js';
import { getJobAccount, listJobAccounts, recordPayment, recordRefund } from './accounts.js';
import { cashActivity } from './cash.js';
import { expenseOptions, listExpenseCategories, listExpenses, recordExpense, recordExpenseReversal, saveExpenseCategory } from './expenses.js';
import { FinanceError } from './records.js';
import { financialReport } from './reports.js';
import { getPurchaseAccount, recordSupplierPayment, recordSupplierRefund } from './suppliers.js';

function parse<T>(schema: ZodType<T>, input: unknown) {
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new FinanceError(400, parsed.error.issues[0]?.message ?? 'Check the financial record.');
  return parsed.data;
}

function recordId(raw: string) {
  return parse(catalogIdSchema, /^\d+$/.test(raw) ? Number(raw) : undefined);
}

export function createFinanceRouter(db: DatabaseConnection['db']) {
  const router = Router();

  router.get('/accounts', (req, res) => { res.json(listJobAccounts(db, parse(accountQuerySchema, req.query))); });
  router.get('/jobs/:jobId', (req, res) => { res.json(getJobAccount(db, recordId(req.params.jobId))); });
  router.post('/jobs/:jobId/payments', (req, res) => {
    const result = recordPayment(db, recordId(req.params.jobId), parse(paymentInputSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });
  router.post('/jobs/:jobId/payments/:paymentId/refunds', (req, res) => {
    const result = recordRefund(db, recordId(req.params.jobId), recordId(req.params.paymentId), parse(refundInputSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });
  router.get('/cash', (req, res) => { res.json(cashActivity(db, parse(cashQuerySchema, req.query))); });

  router.get('/reports', (req, res) => { res.json(financialReport(db, parse(reportQuerySchema, req.query))); });
  router.get('/purchases/:purchaseId', (req, res) => { res.json(getPurchaseAccount(db, recordId(req.params.purchaseId))); });
  router.post('/purchases/:purchaseId/payments', (req, res) => {
    const result = recordSupplierPayment(db, recordId(req.params.purchaseId), parse(supplierPaymentInputSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });
  router.post('/purchases/:purchaseId/payments/:paymentId/refunds', (req, res) => {
    const result = recordSupplierRefund(db, recordId(req.params.purchaseId), recordId(req.params.paymentId), parse(refundInputSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });

  router.get('/expenses', (req, res) => { res.json(listExpenses(db, parse(expenseQuerySchema, req.query))); });
  router.post('/expenses', (req, res) => {
    const result = recordExpense(db, parse(expenseInputSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });
  router.post('/expenses/:id/reversal', (req, res) => {
    const result = recordExpenseReversal(db, recordId(req.params.id), parse(expenseReversalInputSchema, req.body));
    res.status(result.replayed ? 200 : 201).json(result);
  });

  router.get('/categories/options', (_req, res) => { res.json(expenseOptions(db)); });
  router.get('/categories', (req, res) => { res.json(listExpenseCategories(db, parse(catalogQuerySchema, req.query))); });
  router.post('/categories', (req, res) => {
    const { name } = parse(expenseCategoryInputSchema, req.body);
    res.status(201).json(saveExpenseCategory(db, name));
  });
  router.put('/categories/:id', (req, res) => {
    const { name } = parse(expenseCategoryInputSchema, req.body);
    saveExpenseCategory(db, name, recordId(req.params.id));
    res.sendStatus(204);
  });

  const onError: ErrorRequestHandler = (error, _req, res, next) => {
    if (error instanceof FinanceError || error instanceof OperationConflict) {
      res.status(error.status).json({ error: error.message });
      return;
    }
    if (error.type === 'entity.parse.failed' || error.type === 'entity.too.large') {
      next(error);
      return;
    }
    next(new Error('Finance request failed (' + (getSqliteCode(error) ?? 'unexpected error') + ').'));
  };
  router.use(onError);
  return router;
}
