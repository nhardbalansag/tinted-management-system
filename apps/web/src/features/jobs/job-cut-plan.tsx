import { jobStockName } from '@tint/shared-types';
import type { CutPlan } from '@tint/shared-types';
import { WorkspaceDownload } from '../../components/workspace-download.js';
import { CatalogLoadError, CatalogRows } from '../materials/catalog-controls.js';
import { useJobCutPlan } from './job-api.js';

function CutPlanDetails({ plan }: { plan: CutPlan }) {
  const patternById = new Map(plan.patterns.map((pattern) => [pattern.id, pattern]));
  const filmById = new Map(plan.films.map((film) => [film.id, film]));
  const base = '/job-orders/' + plan.jobId + '/cut-plan/' + plan.planRevision;
  const missing = plan.unplaced.reduce((count, item) => count + item.quantity, 0);
  const required = plan.patterns.reduce((count, item) => count + item.quantity, 0);
  return <>
    <div className="catalog-toolbar">
      <div><h2 id="job-cut-plan-heading">Film cut plan</h2>
        <p>Plan revision {plan.planRevision} · Quotation version {plan.quotationVersion} · {required - missing} of {required} pieces placed</p>
      </div>
      {!missing && <WorkspaceDownload className="button-secondary" path={base + '/download'}>Download cut plan JSON</WorkspaceDownload>}
    </div>
    <p className="job-footnote">Layouts show rectangular blanks from approved window measurements. Verify the final window contours before cutting.</p>
    {missing > 0 && <div className="job-shortages">
      <strong>Reserve more film before exporting</strong>
      <ul>{plan.unplaced.map(({ patternId, quantity }) => <li key={patternId}>
        {patternById.get(patternId)?.serviceName} · {patternById.get(patternId)?.name} · {quantity} unplaced
      </li>)}</ul>
      <p>Use Replan reservations after receiving compatible film.</p>
    </div>}
    {plan.sheets.length > 0 && <CatalogRows label="Reserved film layouts">
      <thead><tr><th scope="col">Sheet</th><th scope="col">Reserved film</th><th scope="col">Width × length</th>
        <th scope="col">Pieces</th><th scope="col">Layout file</th></tr></thead>
      <tbody>{plan.sheets.map((sheet) => <tr key={sheet.id}>
        <th scope="row">Sheet {sheet.id}</th>
        <td>{filmById.get(sheet.filmId)?.name}
          <span className="catalog-cell-meta">{jobStockName(sheet.source.kind, sheet.source.id)}
            {sheet.source.offsetAlongMm > 0 && ' · Offset ' + sheet.source.offsetAlongMm + ' mm'}</span>
        </td>
        <td className="catalog-number">{sheet.widthMm} × {sheet.lengthMm} mm
          {sheet.bufferLengthMm > 0 && <span className="catalog-cell-meta">{sheet.bufferLengthMm} mm waste buffer</span>}
        </td>
        <td>{sheet.placements.length}</td>
        <td>{!missing && <WorkspaceDownload className="customer-link" path={base + '/sheets/' + sheet.id + '/svg'}
          label={'Download SVG for sheet ' + sheet.id}>Download SVG</WorkspaceDownload>}</td>
      </tr>)}</tbody>
    </CatalogRows>}
  </>;
}

export function JobCutPlan({ id }: { id: number }) {
  const query = useJobCutPlan(id);
  return <section className="card catalog-card" aria-labelledby="job-cut-plan-heading">
    {query.data && !query.isError ? <CutPlanDetails plan={query.data} /> : <>
      <div className="catalog-toolbar"><h2 id="job-cut-plan-heading">Film cut plan</h2></div>
      {query.isPending && <p role="status" className="job-footnote">Loading cut plan…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {query.data === null && <p className="job-footnote">This job has no film patterns in its approved quotation.</p>}
    </>}
  </section>;
}
