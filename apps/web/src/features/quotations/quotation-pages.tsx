import { ArrowLeft, FileText, Plus } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link, useParams } from 'react-router';
import { quotationStatuses } from '@tint/shared-types';
import type { QuotationDecisionKind, QuotationDetail, QuotationVersion } from '@tint/shared-types';
import { catalogIdSchema } from '@tint/validation';
import { Field } from '../calculator/calculator-inputs.js';
import { QuotationJobAction } from '../jobs/job-convert.js';
import {
  CatalogDialog, CatalogLoadError, CatalogPager, CatalogRows, CatalogSearch, catalogError, useCatalogPage,
} from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { WorkspaceDownload } from '../../components/workspace-download.js';
import { quotationPdfPath, quotationResource, useQuotation, useQuotationAction, useQuotationVersion } from './quotation-api.js';
import { QuotationEditor } from './quotation-editor.js';
import { QuotationAmounts } from './quotation-summary.js';

const days = new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', dateStyle: 'medium' });

function date(value: string) {
  return days.format(new Date(value + 'T00:00:00Z'));
}

export function QuotationsPage() {
  const { query, search, changeSearch, setPage } = useCatalogPage(quotationResource);
  const data = query.data;
  return (
    <div className="catalog-workspace">
      <div className="page-heading">
        <div><h1>Quotations</h1><p>Prepare estimates, issue offers, and record customer decisions.</p></div>
        <Link to="/quotations/new" className="button-primary catalog-add"><Plus size={17} aria-hidden="true" />New quotation</Link>
      </div>
      <section className="card catalog-card" aria-label="Quotation directory">
        <div className="catalog-filters">
          <CatalogSearch label="Search by number or customer" value={search} onChange={changeSearch} />
        </div>
        {query.isPending && <p className="catalog-empty" role="status">Loading quotations…</p>}
        {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
        {data && (
          <>
            {data.items.length ? <CatalogRows label="Quotations">
              <thead><tr><th scope="col">Quotation</th><th scope="col">Customer</th><th scope="col">Status</th><th scope="col">Total</th></tr></thead>
              <tbody>{data.items.map((item) => (
                <tr key={item.id}>
                  <th scope="row"><Link className="customer-link" to={'/quotations/' + item.id}>
                    {item.number ?? 'Draft #' + item.id}
                  </Link></th>
                  <td>{item.customerName}</td>
                  <td><span className="quote-status" data-status={item.status}>{quotationStatuses[item.status]}</span></td>
                  <td className="catalog-number">{item.sellingCentavos === null ? '—' : formatPesos(item.sellingCentavos)}</td>
                </tr>
              ))}</tbody>
            </CatalogRows> : (
              <div className="catalog-empty">
                <span className="icon-tile"><FileText size={19} aria-hidden="true" /></span>
                <strong>{search.trim() ? 'No matching quotations' : 'No quotations yet'}</strong>
              </div>
            )}
            <CatalogPager data={data} onChange={setPage} />
          </>
        )}
      </section>
    </div>
  );
}

function PdfLinks({ id, version }: { id: number; version: number }) {
  return (
    <div className="quote-actions">
      <WorkspaceDownload className="button-primary" path={quotationPdfPath(id, version, 'customer')}>Download customer PDF</WorkspaceDownload>
      <WorkspaceDownload className="button-secondary" path={quotationPdfPath(id, version, 'owner')}>Download owner PDF</WorkspaceDownload>
    </div>
  );
}

function VersionHistory({ quote }: { quote: QuotationDetail }) {
  if (!quote.versions.length) return null;
  return (
    <section className="card catalog-card quote-history" aria-labelledby="quote-history-heading">
      <div className="catalog-toolbar"><h2 id="quote-history-heading">Issued versions</h2></div>
      <CatalogRows label="Issued quotation versions">
        <thead><tr><th scope="col">Version</th><th scope="col">Issued</th><th scope="col">Decision</th><th scope="col">Total payable</th></tr></thead>
        <tbody>{quote.versions.map((version) => (
          <tr key={version.version}>
            <th scope="row"><Link className="customer-link" to={'/quotations/' + quote.id + '/versions/' + version.version}>
              Version {version.version}
            </Link></th>
            <td>{date(version.issuedOn)}</td>
            <td>{version.decision ? quotationStatuses[version.decision.outcome] : '—'}</td>
            <td className="catalog-number">{formatPesos(version.sellingCentavos)}</td>
          </tr>
        ))}</tbody>
      </CatalogRows>
    </section>
  );
}

function DecisionDialog({ quote, outcome, close }: { quote: QuotationDetail; outcome: QuotationDecisionKind; close: () => void }) {
  const [reference, setReference] = useState('');
  const action = useQuotationAction(quote.id, close);
  const approval = outcome === 'approved';
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (action.isPending) return;
    action.mutate({
      action: approval ? 'decision/approved' : 'decision/declined',
      input: { revision: quote.revision, version: quote.latestVersion, reference },
    });
  }

  return (
    <CatalogDialog title={approval ? 'Record customer approval' : 'Record customer decline'} close={close} busy={action.isPending}>
      <form onSubmit={submit}>
        <p className="quote-dialog-copy">{approval
          ? 'Record acceptance of version ' + quote.latestVersion + '. This locks the quotation for use in a job order.'
          : 'Record the customer’s decision for version ' + quote.latestVersion + '.'}</p>
        <Field label="Decision reference"><input value={reference} maxLength={200}
          onChange={(event) => setReference(event.target.value)} /></Field>
        {action.isError && <p className="form-error" role="alert">{catalogError(action.error)}</p>}
        <div className="catalog-dialog-actions">
          <button type="button" className="button-secondary" disabled={action.isPending} onClick={close}>Cancel</button>
          <button type="submit" className="button-primary" disabled={action.isPending}>
            {action.isPending ? 'Saving…' : approval ? 'Save approval' : 'Save decline'}
          </button>
        </div>
      </form>
    </CatalogDialog>
  );
}

function CurrentActions({ quote }: { quote: QuotationDetail }) {
  const [decision, setDecision] = useState<QuotationDecisionKind>();
  const revise = useQuotationAction(quote.id);
  if (quote.status === 'approved') return <QuotationJobAction quotationId={quote.id} />;
  if (quote.status !== 'issued' && quote.status !== 'declined') return null;
  return (
    <>
      <div className="quote-actions">
        {quote.status === 'issued' && (
          <>
            <button type="button" className="button-secondary" disabled={revise.isPending}
              onClick={() => setDecision('approved')}>Record approval</button>
            <button type="button" className="button-secondary" disabled={revise.isPending}
              onClick={() => setDecision('declined')}>Record decline</button>
          </>
        )}
        <button type="button" className="button-secondary" disabled={revise.isPending}
          onClick={() => revise.mutate({ action: 'revise', input: { revision: quote.revision } })}>
          {revise.isPending ? 'Creating revision…' : 'Revise quotation'}
        </button>
      </div>
      {revise.isError && <p className="form-error" role="alert">{catalogError(revise.error)}</p>}
      {decision && <DecisionDialog quote={quote} outcome={decision} close={() => setDecision(undefined)} />}
    </>
  );
}

function VersionContent({ id, version, children }: { id: number; version: QuotationVersion; children?: ReactNode }) {
  const { snapshot } = version;
  return (
    <>
      <div className="quote-version-bar">
        <p>Version {version.version} · Issued {date(version.issuedOn)} · Valid through {date(version.validUntil)}</p>
        <PdfLinks id={id} version={version.version} />
      </div>
      <div className="quote-detail-grid">
        <section className="card panel quote-section" aria-labelledby="quote-record-heading">
          <h2 id="quote-record-heading">Issued offer</h2>
          <dl className="quote-records">
            <div><dt>Prepared for</dt><dd>{snapshot.customer.name}</dd></div>
            <div><dt>Vehicle</dt><dd>{snapshot.vehicle
              ? snapshot.vehicle.label + (snapshot.vehicle.plate ? ' · ' + snapshot.vehicle.plate : '') : '—'}</dd></div>
            <div><dt>Shop</dt><dd>{snapshot.offer.shopName}</dd></div>
            {snapshot.offer.shopContact && <div><dt>Shop contact</dt><dd>{snapshot.offer.shopContact}</dd></div>}
            <div><dt>Warranty</dt><dd>{snapshot.offer.warranty}</dd></div>
            <div><dt>Terms</dt><dd>{snapshot.offer.terms}</dd></div>
            {version.decision && <div>
              <dt>Customer decision</dt>
              <dd>{quotationStatuses[version.decision.outcome]}{version.decision.reference && ' · ' + version.decision.reference}</dd>
            </div>}
          </dl>
          {children}
        </section>
        <section className="card panel quote-section" aria-labelledby="quote-totals-heading">
          <h2 id="quote-totals-heading">Issued totals</h2>
          <QuotationAmounts snapshot={snapshot} />
        </section>
      </div>
    </>
  );
}

function IssuedVersion({ id, version, quote }: { id: number; version: number; quote?: QuotationDetail }) {
  const query = useQuotationVersion(id, version);
  if (query.isPending) return <p className="catalog-empty" role="status">Loading issued version…</p>;
  if (query.isError) return <CatalogLoadError error={query.error} retry={() => void query.refetch()} />;
  const record = query.data;
  return (
    <>
      {!quote && <div className="page-heading"><h1>{record.number}</h1></div>}
      <VersionContent id={id} version={record}>{quote && <CurrentActions quote={quote} />}</VersionContent>
    </>
  );
}

function QuotationDetailPage({ id }: { id: number }) {
  const query = useQuotation(id);
  if (query.isPending) return <p className="catalog-empty" role="status">Loading quotation…</p>;
  if (query.isError) return <CatalogLoadError error={query.error} retry={() => void query.refetch()} />;
  const quote = query.data;
  return (
    <>
      <div className="page-heading">
        <div className="quote-heading">
          <h1>{quote.number ?? 'Draft quotation'}</h1>
          <span className="quote-status" data-status={quote.status}>{quotationStatuses[quote.status]}</span>
        </div>
        {quote.status === 'draft' && <a className="button-secondary quote-preview-link" href="#quote-preview">View pricing preview</a>}
      </div>
      {quote.status === 'draft' ? <QuotationEditor key={quote.id + '-' + quote.revision} source={quote} />
        : <IssuedVersion key={quote.id + '-' + quote.latestVersion} id={id} version={quote.latestVersion} quote={quote} />}
      <VersionHistory quote={quote} />
    </>
  );
}

function routeId(raw: string | undefined) {
  return catalogIdSchema.safeParse(raw && /^\d+$/.test(raw) ? Number(raw) : undefined);
}

export function QuotationPage() {
  const { id, version } = useParams();
  const quoteId = routeId(id);
  const versionId = routeId(version);
  return (
    <div className="catalog-workspace">
      <Link to={quoteId.success && version ? '/quotations/' + quoteId.data : '/quotations'} className="customer-link customer-back">
        <ArrowLeft size={16} aria-hidden="true" />{version ? 'Back to quotation' : 'Back to quotations'}
      </Link>
      {id === undefined ? (
        <>
          <div className="page-heading">
            <h1>New quotation</h1>
            <a className="button-secondary quote-preview-link" href="#quote-preview">View pricing preview</a>
          </div>
          <QuotationEditor />
        </>
      ) : quoteId.success && versionId.success ? <IssuedVersion id={quoteId.data} version={versionId.data} />
        : quoteId.success && version === undefined ? <QuotationDetailPage id={quoteId.data} />
          : <p className="catalog-empty" role="alert">The quotation was not found.</p>}
    </div>
  );
}
