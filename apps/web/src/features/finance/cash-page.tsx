import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { cashEntryKinds, paymentMethods } from '@tint/shared-types';
import { Field } from '../calculator/calculator-inputs.js';
import { formatStockChange } from '../inventory/inventory-controls.js';
import { CatalogLoadError, CatalogPager, CatalogRows } from '../materials/catalog-controls.js';
import { useCashActivity } from './finance-api.js';
import { FinanceMetrics, formatCashDate, formValue } from './finance-controls.js';

export function FinanceLayout() {
  return (
    <div className="catalog-workspace">
      <div className="page-heading"><div><h1>Finances</h1><p>Record customer and supplier transactions and track operating expenses.</p></div></div>
      <nav className="catalog-tabs" aria-label="Finance sections">
        <NavLink to="/finances" end>Job balances</NavLink>
        <NavLink to="/finances/expenses">Expenses</NavLink>
        <NavLink to="/finances/cash">Cash activity</NavLink>
        <NavLink to="/finances/categories">Categories</NavLink>
        <Link to="/reports">Reports</Link>
      </nav>
      <Outlet />
    </div>
  );
}

export function CashActivityPage() {
  const [range, setRange] = useState({ from: '', to: '' });
  const [page, setPage] = useState(1);
  const query = useCashActivity(page, range.from, range.to);
  const data = query.data;

  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const params = new FormData(event.currentTarget);
    setRange({ from: formValue(params, 'from'), to: formValue(params, 'to') });
    setPage(1);
  }
  return (
    <section className="card catalog-card" aria-labelledby="finance-cash-heading">
      <div className="catalog-toolbar">
        <div><h2 id="finance-cash-heading">Recorded cash activity</h2><p>Customer receipts, supplier settlements and operating expenses by business date.</p></div>
      </div>
      <form className="catalog-filters finance-date-filter" onSubmit={filter} onReset={() => { setRange({ from: '', to: '' }); setPage(1); }}>
        <Field label="From date"><input type="date" name="from" /></Field>
        <Field label="Through date"><input type="date" name="to" /></Field>
        <div className="finance-actions">
          <button className="button-primary" type="submit">Apply dates</button>
          <button className="button-secondary" type="reset">Clear dates</button>
        </div>
      </form>
      {query.isPending && <p role="status" className="catalog-empty">Loading cash activity…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {data && <>
        <div className="finance-cash-summary">
          <FinanceMetrics label="Cash activity totals" entries={[
            { label: 'Customer receipts', value: data.summary.receivedCentavos },
            { label: 'Customer refunds', value: data.summary.refundedCentavos },
            { label: 'Supplier payments', value: data.summary.supplierPaidCentavos },
            { label: 'Supplier refunds', value: data.summary.supplierRefundedCentavos },
            { label: 'Operating expenses', value: data.summary.expenseCentavos },
            { label: 'Expense reversals', value: data.summary.reversedExpenseCentavos },
            { label: 'Net recorded movement', value: data.summary.netCentavos },
          ]} />
        </div>
        {data.items.length ? <CatalogRows label="Cash ledger">
          <thead><tr><th scope="col">Date</th><th scope="col">Entry</th><th scope="col">Job, supplier, or category</th><th scope="col">Method</th><th scope="col">Change</th></tr></thead>
          <tbody>{data.items.map((entry) => (
            <tr key={entry.kind + '-' + entry.id}>
              <th scope="row" className="catalog-number">{formatCashDate(entry.occurredOn)}</th>
              <td>{entry.title}<span className="catalog-cell-meta">{cashEntryKinds[entry.kind]} #{entry.id}</span></td>
              <td>{entry.jobId !== null
                ? <Link className="customer-link" to={'/finances/jobs/' + entry.jobId}>{entry.account}</Link>
                : entry.purchaseId !== null
                  ? <Link className="customer-link" to={'/finances/purchases/' + entry.purchaseId}>{entry.account}</Link>
                  : entry.account}</td>
              <td>{paymentMethods[entry.method]}{entry.reference && <span className="catalog-cell-meta">{entry.reference}</span>}</td>
              <td className="catalog-number">{formatStockChange(entry.amountCentavos)}</td>
            </tr>
          ))}</tbody>
        </CatalogRows> : <p className="catalog-empty">No cash activity in this date range</p>}
        <CatalogPager data={data} onChange={setPage} />
      </>}
    </section>
  );
}
