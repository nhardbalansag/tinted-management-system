import { and, sql } from 'drizzle-orm';
import type { CashEntry, CashTotals } from '@tint/shared-types';
import type { cashQuerySchema } from '@tint/validation';
import type { z } from 'zod';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { expenseReversals, expenses, paymentRefunds, payments, supplierPayments, supplierRefunds } from '../database/finance-schema.js';
import { purchases } from '../database/inventory-schema.js';
import { suppliers } from '../database/materials-schema.js';
import { jobOrders } from '../database/jobs-schema.js';
import { jobNumberExpression } from '../jobs/service.js';

type Db = DatabaseConnection['db'];

const ledger = sql`
  select ${payments.id} as id, 'payment' as kind,
    case when ${payments.kind} = 'deposit' then 'Deposit' else 'Payment' end as title,
    ${jobNumberExpression} as account, ${payments.jobId} as jobId, null as purchaseId, ${payments.amountCentavos} as amountCentavos,
    ${payments.occurredOn} as occurredOn, ${payments.method} as method, ${payments.reference} as reference,
    ${payments.postedAt} as postedAt
  from ${payments} join ${jobOrders} on ${jobOrders.id} = ${payments.jobId}
  union all
  select ${paymentRefunds.id}, 'refund', 'Refund', ${jobNumberExpression}, ${payments.jobId}, null, -${paymentRefunds.amountCentavos},
    ${paymentRefunds.occurredOn}, ${paymentRefunds.method}, ${paymentRefunds.reference}, ${paymentRefunds.postedAt}
  from ${paymentRefunds} join ${payments} on ${payments.id} = ${paymentRefunds.paymentId}
    join ${jobOrders} on ${jobOrders.id} = ${payments.jobId}
  union all
  select ${expenses.id}, 'expense', ${expenses.description}, ${expenses.categoryName}, null, null, -${expenses.amountCentavos},
    ${expenses.occurredOn}, ${expenses.method}, ${expenses.reference}, ${expenses.postedAt}
  from ${expenses}
  union all
  select ${expenseReversals.expenseId}, 'expenseReversal', ${expenses.description}, ${expenses.categoryName}, null, null, ${expenses.amountCentavos},
    ${expenseReversals.occurredOn}, ${expenses.method}, ${expenses.reference}, ${expenseReversals.postedAt}
  from ${expenseReversals} join ${expenses} on ${expenses.id} = ${expenseReversals.expenseId}
  union all
  select ${supplierPayments.id}, 'purchasePayment', 'Supplier payment', coalesce(${suppliers.name}, 'Purchase #' || ${purchases.id}),
    null, ${purchases.id}, -${supplierPayments.amountCentavos}, ${supplierPayments.occurredOn}, ${supplierPayments.method},
    ${supplierPayments.reference}, ${supplierPayments.postedAt}
  from ${supplierPayments} join ${purchases} on ${purchases.id} = ${supplierPayments.purchaseId}
    left join ${suppliers} on ${suppliers.id} = ${purchases.supplierId}
  union all
  select ${supplierRefunds.id}, 'purchaseRefund', 'Supplier refund', coalesce(${suppliers.name}, 'Purchase #' || ${purchases.id}),
    null, ${purchases.id}, ${supplierRefunds.amountCentavos}, ${supplierRefunds.occurredOn}, ${supplierRefunds.method},
    ${supplierRefunds.reference}, ${supplierRefunds.postedAt}
  from ${supplierRefunds} join ${supplierPayments} on ${supplierPayments.id} = ${supplierRefunds.paymentId}
    join ${purchases} on ${purchases.id} = ${supplierPayments.purchaseId}
    left join ${suppliers} on ${suppliers.id} = ${purchases.supplierId}
`;

export function cashActivity(db: Db, query: z.infer<typeof cashQuerySchema>) {
  return db.transaction((tx) => {
    const where = and(
      sql`occurredOn between ${query.from ?? '0000-01-01'} and ${query.to ?? '9999-12-31'}`,
      search(query.q, sql.identifier('title'), sql.identifier('account'), sql.identifier('reference')),
    );
    const scoped = sql`with ledger as (${ledger}), activity as (select * from ledger where ${where})`;
    const items = tx.all<CashEntry>(sql`
      ${scoped}
      select id, kind, title, account, jobId, purchaseId, amountCentavos, occurredOn, method, reference
      from activity order by occurredOn desc, postedAt desc, kind, id desc limit ${query.pageSize} offset ${offset(query)}
    `);
    const totals = tx.get<CashTotals & { total: number }>(sql`
      ${scoped}
      select count(*) as total,
        coalesce(sum(case when kind = 'payment' then amountCentavos end), 0) as receivedCentavos,
        coalesce(sum(case when kind = 'refund' then -amountCentavos end), 0) as refundedCentavos,
        coalesce(sum(case when kind = 'expense' then -amountCentavos end), 0) as expenseCentavos,
        coalesce(sum(case when kind = 'expenseReversal' then amountCentavos end), 0) as reversedExpenseCentavos,
        coalesce(sum(case when kind = 'purchasePayment' then -amountCentavos end), 0) as supplierPaidCentavos,
        coalesce(sum(case when kind = 'purchaseRefund' then amountCentavos end), 0) as supplierRefundedCentavos,
        coalesce(sum(amountCentavos), 0) as netCentavos
      from activity
    `)!;
    const { total, ...summary } = totals;
    return { items, total, page: query.page, pageSize: query.pageSize, summary };
  });
}
