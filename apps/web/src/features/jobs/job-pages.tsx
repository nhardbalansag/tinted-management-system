import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ClipboardList } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useParams } from 'react-router';
import { jobStatuses, jobStockName, reservationReleaseLabels } from '@tint/shared-types';
import type { JobCosts, JobDetail, JobStatus } from '@tint/shared-types';
import { catalogIdSchema } from '@tint/validation';
import { Field } from '../calculator/calculator-inputs.js';
import { formatMovementTime, formatStockQuantity, InventoryFormActions } from '../inventory/inventory-controls.js';
import { CatalogDialog, CatalogLoadError, CatalogPager, CatalogRows, CatalogSearch, catalogError } from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { jobResource, useJob, useJobAction } from './job-api.js';
import { CompletionDialog } from './job-completion.js';
import { JobCutPlan } from './job-cut-plan.js';

const days = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'UTC' });

function date(value: string | null) {
  return value === null ? 'Unscheduled' : days.format(new Date(value + 'T00:00:00Z'));
}

function JobStatusLabel({ status }: { status: JobStatus }) {
  return <span className="job-status" data-status={status}>{jobStatuses[status]}</span>;
}

export function JobOrdersPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const q = search.trim();
  const query = useQuery({
    queryKey: [...jobResource.queryKey, 'list', q, page, status],
    queryFn: ({ signal }) => jobResource.list({ q, page, filters: status ? { status } : undefined }, signal),
    retry: false,
  });
  const data = query.data;
  return (
    <div className="catalog-workspace">
      <div className="page-heading">
        <div><h1>Job orders</h1><p>Track installations, reserved stock, and completed job costs.</p></div>
        <Link to="/quotations" className="button-secondary">Open quotations</Link>
      </div>
      <section className="card catalog-card" aria-label="Job order directory">
        <div className="catalog-filters">
          <CatalogSearch label="Search job, quote, customer, or vehicle" value={search}
            onChange={(value) => { setSearch(value); setPage(1); }} />
          <label className="catalog-filter"><span className="sr-only">Filter job status</span>
            <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
              <option value="">All statuses</option>
              {Object.entries(jobStatuses).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </label>
        </div>
        {query.isPending && <p className="catalog-empty" role="status">Loading job orders…</p>}
        {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
        {data && <>
          {data.items.length ? <CatalogRows label="Job orders">
            <thead><tr><th scope="col">Job order</th><th scope="col">Customer and vehicle</th><th scope="col">Date</th><th scope="col">Status</th></tr></thead>
            <tbody>{data.items.map((job) => (
              <tr key={job.id}>
                <th scope="row"><Link className="customer-link" to={'/job-orders/' + job.id}>{job.number}</Link>
                  <span className="catalog-cell-meta">{job.quotationNumber}</span>
                </th>
                <td>{job.customerName}{job.vehicleLabel && <span className="catalog-cell-meta">{job.vehicleLabel}</span>}</td>
                <td className="catalog-number">{date(job.scheduledOn)}</td>
                <td><JobStatusLabel status={job.status} /></td>
              </tr>
            ))}</tbody>
          </CatalogRows> : <div className="catalog-empty">
            <span className="icon-tile"><ClipboardList size={19} aria-hidden="true" /></span>
            <strong>{q || status ? 'No matching job orders' : 'No job orders yet'}</strong>
            {!q && !status && <p>Open an approved quotation to create a job order.</p>}
          </div>}
          <CatalogPager data={data} onChange={setPage} />
        </>}
      </section>
    </div>
  );
}

type JobDialog = 'complete' | 'schedule' | 'cancel' | 'reverse';

function EditJobDialog({ action, job, close }: { action: Exclude<JobDialog, 'complete'>; job: JobDetail; close: () => void }) {
  const [revision] = useState(job.revision);
  const [requestId] = useState(() => crypto.randomUUID());
  const write = useJobAction(job.id, close);
  const title = action === 'schedule' ? 'Schedule installation' : action === 'cancel' ? 'Cancel job order' : 'Reverse completion';
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (write.isPending) return;
    const data = new FormData(event.currentTarget);
    const reason = String(data.get('reason') ?? '');
    const input = action === 'schedule' ? { revision, scheduledOn: data.get('scheduledOn') || null }
      : action === 'reverse' ? { revision, requestId, reason } : { revision, reason };
    write.mutate({ action, input });
  }
  return (
    <CatalogDialog title={title} busy={write.isPending} close={close}>
      <form onSubmit={submit}>
        {action === 'schedule'
          ? <Field label="Installation date"><input type="date" name="scheduledOn" defaultValue={job.scheduledOn ?? ''} /></Field>
          : <>
            <p className="job-hint">{action === 'cancel' ? 'Cancelling releases the outstanding stock holds.'
              : 'Posting a reversal restores the stock and retains the original completion record.'}</p>
            <Field label="Reason"><textarea required rows={3} name="reason" maxLength={500} /></Field>
          </>}
        {write.isError && <p className="form-error" role="alert">{catalogError(write.error)}</p>}
        <InventoryFormActions pending={write.isPending} cancel={close}
          action={action === 'schedule' ? 'Save date' : action === 'cancel' ? 'Confirm cancellation' : 'Post reversal'} />
      </form>
    </CatalogDialog>
  );
}

function Installation({ job }: { job: JobDetail }) {
  const [dialog, setDialog] = useState<JobDialog>();
  const write = useJobAction(job.id);
  const open = job.status === 'scheduled' || job.status === 'inProgress';
  return (
    <section className="card panel job-section" aria-labelledby="installation-heading">
      <h2 id="installation-heading">Installation</h2>
      <dl className="job-facts">
        <div><dt>Customer</dt><dd>{job.customerName}</dd></div>
        <div><dt>Vehicle</dt><dd>{job.vehicleLabel || '—'}</dd></div>
        <div><dt>Approved quotation</dt><dd><Link className="customer-link"
          to={'/quotations/' + job.quotationId + '/versions/' + job.quotationVersion}>
          {job.quotationNumber} · Version {job.quotationVersion}
        </Link></dd></div>
        <div><dt>Installation date</dt><dd>{date(job.scheduledOn)}</dd></div>
        {job.startedAt !== null && <div><dt>Started</dt><dd>{formatMovementTime(job.startedAt)}</dd></div>}
        {job.completion && <div><dt>Completed</dt><dd>{formatMovementTime(job.completion.completedAt)}</dd></div>}
        {job.cancelledAt !== null && <div><dt>Cancelled</dt><dd>{formatMovementTime(job.cancelledAt)} · {job.cancellationReason}</dd></div>}
        {job.reversal && <div><dt>Reversed</dt><dd>{formatMovementTime(job.reversal.reversedAt)} · {job.reversal.reason}</dd></div>}
      </dl>
      <div className="job-actions">
        {job.status === 'scheduled' && <button type="button" className="button-primary" disabled={write.isPending}
          onClick={() => write.mutate({ action: 'start', input: { revision: job.revision } })}>Start installation</button>}
        {job.status === 'inProgress' && <button type="button" className="button-primary" disabled={write.isPending}
          onClick={() => setDialog('complete')}>Complete job order</button>}
        {open && <>
          <button type="button" className="button-secondary" disabled={write.isPending}
            onClick={() => setDialog('schedule')}>Schedule installation</button>
          <button type="button" className="button-secondary" disabled={write.isPending}
            onClick={() => setDialog('cancel')}>Cancel job order</button>
        </>}
        <Link to={'/finances/jobs/' + job.id} className="button-secondary">Open payments</Link>
        {job.status === 'completed' && <button type="button" className="button-secondary" onClick={() => setDialog('reverse')}>
          Reverse completion
        </button>}
      </div>
      {write.isError && <p className="form-error" role="alert">{catalogError(write.error)}</p>}
      {dialog === 'complete' ? <CompletionDialog job={job} close={() => setDialog(undefined)} />
        : dialog && <EditJobDialog action={dialog} job={job} close={() => setDialog(undefined)} />}
    </section>
  );
}

const costRows: { key: keyof JobCosts; name: string }[] = [
  { key: 'materialCentavos', name: 'Materials' }, { key: 'laborCentavos', name: 'Labor' },
  { key: 'equipmentCentavos', name: 'Equipment' }, { key: 'overheadCentavos', name: 'Overhead' },
  { key: 'additionalCentavos', name: 'Additional costs' }, { key: 'totalCentavos', name: 'Total cost' },
];

function JobCostSummary({ job }: { job: JobDetail }) {
  const actual = job.completion?.costs;
  return (
    <section className="card catalog-card job-section" aria-labelledby="job-cost-heading">
      <div className="catalog-toolbar"><h2 id="job-cost-heading">Job costs</h2></div>
      <CatalogRows label="Cost comparison">
        <thead><tr><th scope="col">Cost</th><th scope="col">Quoted estimate</th>
          {actual && <th scope="col">{job.reversal ? 'Original completion' : 'Recorded cost'}</th>}</tr></thead>
        <tbody>
          {costRows.map(({ key, name }) => <tr key={key}>
            <th scope="row">{name}</th><td>{formatPesos(job.estimated[key])}</td>{actual && <td>{formatPesos(actual[key])}</td>}
          </tr>)}
          <tr><th scope="row">Sale amount</th><td>{formatPesos(job.salesCentavos)}</td>
            {actual && <td>{formatPesos(job.salesCentavos)}</td>}</tr>
          <tr className="quote-total"><th scope="row">{actual ? 'Profit' : 'Estimated profit'}</th>
            <td>{formatPesos(job.salesCentavos - job.estimated.totalCentavos)}</td>
            {actual && <td>{formatPesos(job.salesCentavos - actual.totalCentavos)}</td>}</tr>
        </tbody>
      </CatalogRows>
      {actual && <p className="job-footnote">Equipment, overhead and additional costs use the approved allocations.</p>}
    </section>
  );
}

function Requirements({ job }: { job: JobDetail }) {
  return (
    <section className="card panel job-section" aria-labelledby="job-requirements-heading">
      <h2 id="job-requirements-heading">Quoted service requirements</h2>
      {job.services.map((service) => <details className="calc-detail" key={service.id}>
        <summary>{service.name}</summary>
        <p>{service.coverage} · {service.estimatedMinutes} min estimated labor</p>
        {service.windows.length > 0 && <ul>
          {service.windows.map((window, index) => <li key={index}>
            {window.name} · {window.quantity} × {window.widthMm + 2 * window.allowanceMm} × {window.heightMm + 2 * window.allowanceMm} mm
          </li>)}
        </ul>}
        {service.supplies.length > 0 && <ul>
          {service.supplies.map((material, index) => <li key={index}>
            {material.name} · {formatStockQuantity(material.quantityBase, material.stockUnit)}
          </li>)}
        </ul>}
      </details>)}
    </section>
  );
}

function Reservations({ job }: { job: JobDetail }) {
  const write = useJobAction(job.id);
  const open = job.status === 'scheduled' || job.status === 'inProgress';
  return (
    <section className="card catalog-card" aria-labelledby="job-reservations-heading">
      <div className="catalog-toolbar">
        <h2 id="job-reservations-heading">Stock reservations</h2>
        {open && <button type="button" className="button-secondary" disabled={write.isPending}
          onClick={() => write.mutate({ action: 'replan', input: { revision: job.revision } })}>
          {write.isPending ? 'Refreshing…' : 'Replan reservations'}
        </button>}
      </div>
      {write.isError && <p className="form-error" role="alert">{catalogError(write.error)}</p>}
      {open && job.shortages.length > 0 && <div className="job-shortages">
        <strong>Stock coverage is incomplete</strong>
        <ul>{job.shortages.map((message, index) => <li key={index}>{message}</li>)}</ul>
      </div>}
      {job.reservations.length ? <CatalogRows label="Job stock reservations">
        <thead><tr><th scope="col">Stock</th><th scope="col">Reserved</th><th scope="col">Used from hold</th><th scope="col">Status</th></tr></thead>
        <tbody>{job.reservations.map((row) => <tr key={row.id}>
          <th scope="row">{row.materialName}<span className="catalog-cell-meta">{jobStockName(row.kind, row.stockId)}</span></th>
          <td>{formatStockQuantity(row.quantityBase, row.stockUnit)}</td>
          <td>{row.usedBase === null ? '—' : formatStockQuantity(row.usedBase, row.stockUnit)}</td>
          <td>{row.releasedAt === null ? 'Held' : 'Released'}
            <span className="catalog-cell-meta">{row.releasedAt === null ? formatMovementTime(row.reservedAt)
              : (row.releaseReason ? reservationReleaseLabels[row.releaseReason] : '') + ' · ' + formatMovementTime(row.releasedAt)}</span>
          </td>
        </tr>)}</tbody>
      </CatalogRows> : <p className="catalog-empty">No stock reservations</p>}
    </section>
  );
}

function CompletionRecord({ job }: { job: JobDetail }) {
  const entry = job.completion;
  if (!entry) return null;
  return (
    <section className="card catalog-card" aria-labelledby="job-actual-heading">
      <div className="catalog-toolbar"><h2 id="job-actual-heading">Recorded usage and labor</h2></div>
      {entry.usage.length > 0 ? <CatalogRows label="Actual material usage">
        <thead><tr><th scope="col">Stock</th><th scope="col">Used</th><th scope="col">Net cost</th><th scope="col">Movement</th></tr></thead>
        <tbody>{entry.usage.map((usage) => <tr key={usage.movementId}>
          <th scope="row">{usage.materialName}<span className="catalog-cell-meta">{jobStockName(usage.kind, usage.stockId)}</span></th>
          <td>{formatStockQuantity(usage.quantityBase, usage.stockUnit)}
            {usage.offcut && <span className="catalog-cell-meta">Offcut {usage.offcut.widthMm} × {usage.offcut.lengthMm} mm</span>}</td>
          <td>{formatPesos(usage.costCentavos)}</td><td>#{usage.movementId}</td>
        </tr>)}</tbody>
      </CatalogRows> : <p className="job-footnote">No material use recorded.</p>}
      <div className="job-footnote">
        <ul>{entry.labor.map((labor) => <li key={labor.serviceId}>
          {labor.name} · {labor.minutes} min · {formatPesos(labor.costCentavos)}
        </li>)}</ul>
        {entry.note && <p className="job-note">{entry.note}</p>}
      </div>
    </section>
  );
}

function JobData({ id }: { id: number }) {
  const query = useJob(id);
  if (query.isPending) return <p className="catalog-empty" role="status">Loading job order…</p>;
  if (query.isError) return <CatalogLoadError error={query.error} retry={() => void query.refetch()} />;
  const job = query.data;
  return (
    <>
      <div className="page-heading"><div className="job-actions">
        <h1>{job.number}</h1><JobStatusLabel status={job.status} />
      </div></div>
      <div className="job-content">
        <div className="job-grid">
          <div className="job-content"><Installation job={job} /><Requirements job={job} /></div>
          <JobCostSummary job={job} />
        </div>
        <Reservations job={job} />
        {(job.status === 'scheduled' || job.status === 'inProgress') && <JobCutPlan id={job.id} />}
        <CompletionRecord job={job} />
      </div>
    </>
  );
}

export function JobOrderPage() {
  const { id } = useParams();
  const parsed = catalogIdSchema.safeParse(id && /^\d+$/.test(id) ? Number(id) : undefined);
  return (
    <div className="catalog-workspace">
      <Link className="customer-link customer-back" to="/job-orders"><ArrowLeft size={16} aria-hidden="true" />Back to job orders</Link>
      {parsed.success ? <JobData key={parsed.data} id={parsed.data} /> : <p className="catalog-empty" role="alert">The job order was not found.</p>}
    </div>
  );
}
