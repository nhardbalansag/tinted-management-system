import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { paymentMethods } from '@tint/shared-types';
import type { PurchaseAccount } from '@tint/shared-types';
import { catalogIdSchema, refundInputSchema, supplierPaymentInputSchema } from '@tint/validation';
import { Field } from '../calculator/calculator-inputs.js';
import { CatalogLoadError, CatalogRows } from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { usePurchaseAccount } from './finance-api.js';
import { CashFields, FinanceDialog, FinanceMetrics, formatCashDate, formValue, readCashFields } from './finance-controls.js';

type SupplierPayment = PurchaseAccount['payments'][number];

function PurchaseLedger({ id }: { id: number }) {
  const query = usePurchaseAccount(id);
  const [dialog, setDialog] = useState<'payment' | SupplierPayment>();
  const close = () => setDialog(undefined);
  if (query.isPending) return <p role="status" className="catalog-empty">Loading supplier payments…</p>;
  if (query.isError) return <CatalogLoadError error={query.error} retry={() => void query.refetch()} />;
  const account = query.data;
  const path = '/purchases/' + id + '/payments';

  return (
    <>
      <FinanceMetrics label="Purchase balance" entries={[
        { label: 'Purchase total', value: account.totalCentavos },
        { label: 'Net paid', value: account.netPaidCentavos },
        { label: 'Balance due', value: account.dueCentavos },
      ]} />
      <section className="card catalog-card" aria-labelledby="supplier-ledger">
        <div className="catalog-toolbar">
          <div>
            <h2 id="supplier-ledger">{account.supplier ?? 'Purchase #' + id}</h2>
            <p>Receipt #{id} · Received {formatCashDate(account.receivedOn)}{account.reference && ' · ' + account.reference}</p>
          </div>
          {account.dueCentavos > 0 && <button className="button-primary" onClick={() => setDialog('payment')}>Record payment</button>}
        </div>
        {account.payments.length ? <CatalogRows label="Supplier payment records">
          <thead><tr><th scope="col">Payment</th><th scope="col">Date and method</th><th scope="col">Amount</th><th scope="col">Refunds</th><th scope="col">Actions</th></tr></thead>
          <tbody>{account.payments.map((payment) => <tr key={payment.id}>
            <th scope="row">Payment #{payment.id}
              {payment.reference && <span className="catalog-cell-meta">{payment.reference}</span>}
              {payment.note && <span className="catalog-cell-meta">{payment.note}</span>}
            </th>
            <td>{formatCashDate(payment.occurredOn)}<span className="catalog-cell-meta">{paymentMethods[payment.method]}</span></td>
            <td className="catalog-number">{formatPesos(payment.amountCentavos)}</td>
            <td>{payment.refunds.length ? <ul className="report-refunds">{payment.refunds.map((refund) => <li key={refund.id}>
              {formatPesos(refund.amountCentavos)} · {formatCashDate(refund.occurredOn)}
              <span className="catalog-cell-meta">{paymentMethods[refund.method]} · {refund.reason}{refund.reference && ' · ' + refund.reference}</span>
            </li>)}</ul> : '—'}</td>
            <td>{payment.refundableCentavos > 0 && <button className="button-secondary" onClick={() => setDialog(payment)}>Record refund</button>}</td>
          </tr>)}</tbody>
        </CatalogRows> : <p className="catalog-empty">No supplier payments recorded for this purchase.</p>}
      </section>
      {dialog === 'payment' && <FinanceDialog title="Record supplier payment" action="Save payment" path={path} close={close}
        schema={supplierPaymentInputSchema} fields={(data) => ({ ...readCashFields(data), note: formValue(data, 'note') })}>
        <p className="inventory-dialog-caption">Balance due {formatPesos(account.dueCentavos)}</p>
        <CashFields dateLabel="Date paid" />
        <Field label="Note"><textarea name="note" rows={2} maxLength={500} /></Field>
      </FinanceDialog>}
      {dialog && dialog !== 'payment' && <FinanceDialog title="Record supplier refund" action="Save refund" close={close}
        path={path + '/' + dialog.id + '/refunds'} schema={refundInputSchema}
        fields={(data) => ({ ...readCashFields(data), reason: formValue(data, 'reason') })}>
        <p className="inventory-dialog-caption">Available to refund {formatPesos(dialog.refundableCentavos)}</p>
        <CashFields dateLabel="Date refunded" minimum={dialog.occurredOn} method={dialog.method} />
        <Field label="Reason"><textarea name="reason" required rows={2} maxLength={500} /></Field>
      </FinanceDialog>}
    </>
  );
}

export function PurchasePaymentsPage() {
  const { id } = useParams();
  const parsed = catalogIdSchema.safeParse(id && /^\d+$/.test(id) ? Number(id) : undefined);

  return <div className="catalog-workspace">
    <div className="page-heading"><div>
      <Link className="customer-link" to="/inventory/receipts">Stock receipts</Link>
      <h1>Supplier payments</h1>
      <p>Track payments and refunds against a stock purchase.</p>
    </div></div>
    {parsed.success ? <PurchaseLedger key={parsed.data} id={parsed.data} /> : <p role="alert">Invalid purchase number.</p>}
  </div>;
}
