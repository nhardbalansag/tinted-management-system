import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Plus, Wallet } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { jobStatuses, paymentKinds, paymentMethods } from '@tint/shared-types';
import type { JobAccount, JobPayment } from '@tint/shared-types';
import { catalogIdSchema, paymentInputSchema, refundInputSchema } from '@tint/validation';
import { Field } from '../calculator/calculator-inputs.js';
import { CatalogLoadError, CatalogPager, CatalogRows, CatalogSearch } from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { accountResource, useJobAccount } from './finance-api.js';
import { CashFields, FinanceDialog, FinanceMetrics, formatCashDate, formValue, readCashFields } from './finance-controls.js';

export function AccountsPage() {
  const [q, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const term = q.trim();
  const query = useQuery({
    queryKey: [...accountResource.queryKey, 'accounts', term, page, filter],
    queryFn: ({ signal }) => accountResource.list({ q: term, page, filters: { filter } }, signal),
    retry: false,
  });
  return (
    <section className="card catalog-card" aria-labelledby="finance-accounts-heading">
      <div className="catalog-toolbar"><h2 id="finance-accounts-heading">Job balances</h2></div>
      <div className="catalog-filters">
        <CatalogSearch label="Search by job, quote, customer, or vehicle" value={q} onChange={(value) => { setSearch(value); setPage(1); }} />
        <label className="catalog-filter">
          <span className="sr-only">Filter job balances</span>
          <select value={filter} onChange={(event) => { setFilter(event.target.value); setPage(1); }}>
            <option value="all">All jobs</option><option value="due">Balance due</option><option value="refundDue">Refund due</option>
          </select>
        </label>
      </div>
      {query.isPending && <p role="status" className="catalog-empty">Loading job balances…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {query.data && <>
        {query.data.items.length ? <CatalogRows label="Job payment accounts">
          <thead><tr><th scope="col">Job order</th><th scope="col">Customer</th><th scope="col">Status</th>
            <th scope="col">Net received</th><th scope="col">Balance due</th><th scope="col">Refund due</th></tr></thead>
          <tbody>{query.data.items.map((job) => <tr key={job.id}>
            <th scope="row"><Link className="customer-link" to={'/finances/jobs/' + job.id}>{job.number}</Link>
              <span className="catalog-cell-meta">{job.quotationNumber}</span></th>
            <td>{job.customerName}{job.vehicleLabel && <span className="catalog-cell-meta">{job.vehicleLabel}</span>}</td>
            <td>{jobStatuses[job.status]}</td>
            <td className="catalog-number">{formatPesos(job.netReceivedCentavos)}</td>
            <td className="catalog-number">{formatPesos(job.dueCentavos)}</td>
            <td className="catalog-number">{formatPesos(job.refundDueCentavos)}</td>
          </tr>)}</tbody>
        </CatalogRows> : <div className="catalog-empty">
          <span className="icon-tile"><Wallet size={19} aria-hidden="true" /></span>
          <strong>{term || filter !== 'all' ? 'No matching accounts' : 'No job orders yet'}</strong>
          {!term && filter === 'all' && <Link className="customer-link" to="/job-orders">Open job orders</Link>}
        </div>}
        <CatalogPager data={query.data} onChange={setPage} />
      </>}
    </section>
  );
}

function PaymentDialog({ job, close }: { job: JobAccount; close: () => void }) {
  return (
    <FinanceDialog title="Record payment" action="Save payment" path={'/jobs/' + job.id + '/payments'}
      close={close} schema={paymentInputSchema}
      fields={(data) => ({ ...readCashFields(data), kind: formValue(data, 'kind'), note: formValue(data, 'note') })}>
      <p className="finance-form-hint catalog-field-wide">Balance due {formatPesos(job.dueCentavos)}</p>
      <Field label="Payment type" wide>
        <select name="kind" defaultValue={job.status === 'completed' ? 'payment' : 'deposit'}>
          {Object.entries(paymentKinds).map(([value, label]) => <option value={value} key={value}>{label}</option>)}
        </select>
      </Field>
      <CashFields dateLabel="Date received" />
      <Field label="Payment notes" wide><textarea name="note" rows={2} maxLength={500} /></Field>
    </FinanceDialog>
  );
}

function RefundDialog({ jobId, payment, close }: { jobId: number; payment: JobPayment; close: () => void }) {
  return (
    <FinanceDialog title="Record refund" action="Save refund" path={'/jobs/' + jobId + '/payments/' + payment.id + '/refunds'}
      close={close} schema={refundInputSchema} fields={(data) => ({ ...readCashFields(data), reason: formValue(data, 'reason') })}>
      <p className="finance-form-hint catalog-field-wide">Payment #{payment.id} · {formatPesos(payment.refundableCentavos)} refundable</p>
      <CashFields dateLabel="Date refunded" minimum={payment.occurredOn} method={payment.method} />
      <Field label="Refund reason" wide><textarea name="reason" rows={3} maxLength={500} required /></Field>
    </FinanceDialog>
  );
}

function PaymentHistory({ job }: { job: JobAccount }) {
  const [adding, setAdding] = useState(false);
  const [refunding, setRefunding] = useState<JobPayment>();
  const closed = job.status === 'cancelled' || job.status === 'reversed';
  return (
    <section className="card catalog-card" aria-labelledby="finance-payment-heading">
      <div className="catalog-toolbar">
        <h2 id="finance-payment-heading">Payment history</h2>
        {!closed && job.dueCentavos > 0 && <button type="button" className="button-primary catalog-add" onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" />Record payment
        </button>}
      </div>
      {job.payments.length ? <ol className="customer-records">
        {job.payments.map((payment) => (
          <li className="finance-payment" key={payment.id}>
            <div className="finance-payment-heading">
              <div>
                <h3>{paymentKinds[payment.kind]} #{payment.id}</h3>
                <p className="finance-meta">{formatCashDate(payment.occurredOn)} · {paymentMethods[payment.method]}
                  {payment.reference && ' · ' + payment.reference}</p>
              </div>
              <strong>{formatPesos(payment.amountCentavos)}</strong>
            </div>
            {payment.note && <p className="finance-entry-note">{payment.note}</p>}
            {payment.refunds.length > 0 && <ul className="finance-refunds">
              {payment.refunds.map((refund) => (
                <li key={refund.id}>
                  <div className="finance-payment-heading"><strong>Refund #{refund.id}</strong><strong>{formatPesos(-refund.amountCentavos)}</strong></div>
                  <p className="finance-meta">{formatCashDate(refund.occurredOn)} · {paymentMethods[refund.method]}
                    {refund.reference && ' · ' + refund.reference}</p>
                  <p className="finance-entry-note">{refund.reason}</p>
                </li>
              ))}
            </ul>}
            {payment.refundableCentavos > 0 && <button type="button" className="button-secondary"
              aria-label={'Refund payment ' + payment.id} onClick={() => setRefunding(payment)}>Record refund</button>}
          </li>
        ))}
      </ol> : <p className="catalog-empty">No payments recorded</p>}
      {adding && <PaymentDialog job={job} close={() => setAdding(false)} />}
      {refunding && <RefundDialog jobId={job.id} payment={refunding} close={() => setRefunding(undefined)} />}
    </section>
  );
}

function JobAccountContent({ id }: { id: number }) {
  const query = useJobAccount(id);
  if (query.isPending) return <p className="catalog-empty" role="status">Loading payment account…</p>;
  if (query.isError) return <CatalogLoadError error={query.error} retry={() => void query.refetch()} />;
  const job = query.data;
  const closed = job.status === 'cancelled' || job.status === 'reversed';
  return (
    <>
      <div className="page-heading">
        <div><h1>Payments for {job.number}</h1><p>{job.customerName} · {jobStatuses[job.status]}</p></div>
        <Link to={'/job-orders/' + job.id} className="button-secondary">Open job order</Link>
      </div>
      <FinanceMetrics label="Job payment totals" entries={[
        { label: 'Approved total', value: job.salesCentavos }, { label: 'Payments received', value: job.receivedCentavos },
        { label: 'Refunds recorded', value: job.refundedCentavos }, { label: 'Net received', value: job.netReceivedCentavos },
        closed ? { label: 'Refund due', value: job.refundDueCentavos } : { label: 'Balance due', value: job.dueCentavos },
      ]} />
      <PaymentHistory key={job.id} job={job} />
    </>
  );
}

export function JobPaymentsPage() {
  const { id } = useParams();
  const parsed = catalogIdSchema.safeParse(id && /^\d+$/.test(id) ? Number(id) : undefined);
  return (
    <div className="catalog-workspace">
      <Link className="customer-link customer-back" to="/finances"><ArrowLeft size={16} aria-hidden="true" />Back to job balances</Link>
      {parsed.success ? <JobAccountContent id={parsed.data} /> : <p className="catalog-empty" role="alert">The account was not found.</p>}
    </div>
  );
}
