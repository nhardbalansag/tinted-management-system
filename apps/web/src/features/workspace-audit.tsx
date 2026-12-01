import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router';
import { auditActions, auditActors, auditEntities, businessDefaults } from '@tint/shared-types';
import type { AuditEntry } from '@tint/shared-types';
import { auditPageSchema } from '@tint/validation';
import { request } from '../lib/api.js';
import { CatalogLoadError, CatalogPager, CatalogRows } from './materials/catalog-controls.js';

const occurrenceTime = new Intl.DateTimeFormat('en-PH', {
  timeZone: businessDefaults.timezone, dateStyle: 'medium', timeStyle: 'medium',
});
const relatedNames: Record<string, string> = {
  'quotation:issued': 'Version', 'quotation:approved': 'Version', 'quotation:declined': 'Version',
  'job:converted': 'Quotation', 'customerHistory:created': 'Customer', 'stockMovement:reversed': 'Reverses movement',
  'payment:posted': 'Job', 'payment:refunded': 'Refund', 'supplierPayment:posted': 'Receipt', 'supplierPayment:refunded': 'Refund',
};

function AuditRecord({ entry }: { entry: AuditEntry }) {
  const relatedName = relatedNames[entry.entity + ':' + entry.action] ?? 'Related record';
  return <tr>
    <th scope="row" className="catalog-number">
      <time dateTime={new Date(entry.occurredAt).toISOString()}>{occurrenceTime.format(entry.occurredAt)}</time>
      <span className="catalog-cell-meta">Entry #{entry.id}</span>
    </th>
    <td>{auditActors[entry.actor]}</td>
    <td>{auditActions[entry.action]}</td>
    <td>{auditEntities[entry.entity]}{entry.entityId !== null && ' #' + entry.entityId}
      {entry.relatedId !== null && <span className="catalog-cell-meta">{relatedName} #{entry.relatedId}</span>}
    </td>
  </tr>;
}

export function AuditHistoryPage() {
  const [page, setPage] = useState(1);
  const [entity, setEntity] = useState('');
  const query = useQuery({
    queryKey: ['workspace-audit', page, entity],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ page: String(page), ...(entity && { entity }) });
      return auditPageSchema.parse(await request('/workspace/audit?' + params, { signal }));
    },
    retry: false,
  });

  return <div className="catalog-workspace">
    <div className="page-heading">
      <div><h1>Audit history</h1><p>Account and shop activity in {businessDefaults.timezone}.</p></div>
      <Link className="button-secondary" to="/settings">Workspace settings</Link>
    </div>
    <section className="card catalog-card" aria-labelledby="audit-entries">
      <div className="catalog-toolbar">
        <div><h2 id="audit-entries">Recorded activity</h2></div>
        <label className="catalog-field"><span>Record type</span>
          <select value={entity} onChange={(event) => { setEntity(event.target.value); setPage(1); }}>
            <option value="">All records</option>
            {Object.entries(auditEntities).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
      </div>
      {query.isPending && <p role="status" className="catalog-empty">Loading activity…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {query.data && <>
        {query.data.items.length ? <CatalogRows label="Audit entries">
          <thead><tr><th scope="col">When</th><th scope="col">Actor</th><th scope="col">Action</th><th scope="col">Record</th></tr></thead>
          <tbody>{query.data.items.map((entry) => <AuditRecord key={entry.id} entry={entry} />)}</tbody>
        </CatalogRows> : <p className="catalog-empty">No activity matches this filter.</p>}
        <CatalogPager data={query.data} onChange={setPage} />
      </>}
    </section>
  </div>;
}
