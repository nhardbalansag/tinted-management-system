import { and, asc, count, desc, eq, getTableColumns, sql } from 'drizzle-orm';
import type { Expense, ExpenseInput, ExpenseReversalInput } from '@tint/shared-types';
import type { catalogQuerySchema, expenseQuerySchema } from '@tint/validation';
import type { z } from 'zod';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { expenseCategories, expenseReversals, expenses } from '../database/finance-schema.js';
import { recordOperation } from '../database/operations.js';
import { getSqliteCode } from '../database/sqlite-error.js';
import { checkCashDate, FinanceError } from './records.js';

type Db = DatabaseConnection['db'];
const categoryOrder = sql`lower(${expenseCategories.name})`;

export function listExpenseCategories(db: Db, query: z.infer<typeof catalogQuerySchema>) {
  return db.transaction((tx) => {
    const where = search(query.q, expenseCategories.name);
    const items = tx.select().from(expenseCategories).where(where).orderBy(categoryOrder, asc(expenseCategories.id))
      .limit(query.pageSize).offset(offset(query)).all();
    const total = tx.select({ total: count() }).from(expenseCategories).where(where).get()?.total ?? 0;
    return { items, total, page: query.page, pageSize: query.pageSize };
  });
}

export function expenseOptions(db: Db) {
  return db.select().from(expenseCategories).orderBy(categoryOrder, asc(expenseCategories.id)).all();
}

export function saveExpenseCategory(db: Db, name: string, id?: number) {
  try {
    if (id === undefined) {
      return db.insert(expenseCategories).values({ name }).returning({ id: expenseCategories.id }).get();
    }
    const update = db.update(expenseCategories).set({ name }).where(eq(expenseCategories.id, id)).run();
    if (!update.changes) throw new FinanceError(404, 'The expense category was not found.');
    return { id };
  } catch (error) {
    if (getSqliteCode(error) === 'SQLITE_CONSTRAINT_UNIQUE') throw new FinanceError(409, 'This expense category already exists.');
    throw error;
  }
}

export function listExpenses(db: Db, query: z.infer<typeof expenseQuerySchema>) {
  return db.transaction((tx) => {
    const where = and(
      search(query.q, expenses.description, expenses.payee, expenses.reference, expenses.categoryName),
      query.categoryId === undefined ? undefined : eq(expenses.categoryId, query.categoryId),
    );
    const items: Expense[] = tx.select({
      ...getTableColumns(expenses),
      reversal: { occurredOn: expenseReversals.occurredOn, postedAt: expenseReversals.postedAt, reason: expenseReversals.reason },
    }).from(expenses).leftJoin(expenseReversals, eq(expenseReversals.expenseId, expenses.id)).where(where)
      .orderBy(desc(expenses.occurredOn), desc(expenses.id)).limit(query.pageSize).offset(offset(query)).all();
    const total = tx.select({ total: count() }).from(expenses).where(where).get()?.total ?? 0;
    return { items, total, page: query.page, pageSize: query.pageSize };
  });
}

export function recordExpense(db: Db, input: ExpenseInput) {
  const { requestId, ...entry } = input;
  return recordOperation(db, 'finance-expense', { requestId, ...entry }, (tx) => {
    checkCashDate(input.occurredOn);
    const category = tx.select().from(expenseCategories).where(eq(expenseCategories.id, input.categoryId)).get();
    if (!category) throw new FinanceError(400, 'Choose an existing expense category.');
    return tx.insert(expenses).values({ ...entry, categoryName: category.name, postedAt: Date.now() })
      .returning({ id: expenses.id }).get().id;
  });
}

export function recordExpenseReversal(db: Db, expenseId: number, input: ExpenseReversalInput) {
  return recordOperation(db, 'finance-expense-reversal', { ...input, expenseId }, (tx) => {
    const original = tx.select().from(expenses).where(eq(expenses.id, expenseId)).get();
    if (!original) throw new FinanceError(404, 'The expense was not found.');
    checkCashDate(input.occurredOn, original.occurredOn);
    if (tx.select({ id: expenseReversals.expenseId }).from(expenseReversals).where(eq(expenseReversals.expenseId, expenseId)).get()) {
      throw new FinanceError(409, 'This expense has already been reversed.');
    }
    tx.insert(expenseReversals).values({
      expenseId, occurredOn: input.occurredOn, reason: input.reason, postedAt: Date.now(),
    }).run();
    return expenseId;
  });
}
