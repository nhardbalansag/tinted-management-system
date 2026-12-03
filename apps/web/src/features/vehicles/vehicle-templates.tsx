import { useQuery } from '@tanstack/react-query';
import { Car, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { decimalUnitInput } from '@tint/calculation-engine';
import { vehicleBodies, vehicleLimits, windowPositions } from '@tint/shared-types';
import type { VehicleBody, VehicleVariantSummary } from '@tint/shared-types';
import { WorkspaceDownload } from '../../components/workspace-download.js';
import {
  CatalogDeleteDialog, CatalogDialog, CatalogLoadError, CatalogPager, CatalogRows, CatalogSearch, RowActions,
} from '../materials/catalog-controls.js';
import { formatGlassSize, GlassUnitSelect } from './glass-display.js';
import type { GlassUnit } from './glass-display.js';
import { TemplateEditor } from './template-editor.js';
import { useVehicleOptions, useVehicleTemplate, vehicleKey, vehicleTemplateResource } from './vehicle-api.js';

function vehicleTitle(vehicle: VehicleVariantSummary) {
  return [vehicle.makeName, vehicle.modelName, vehicle.name].filter(Boolean).join(' ');
}

function modelYears(vehicle: VehicleVariantSummary) {
  return vehicle.yearFrom === vehicle.yearTo ? String(vehicle.yearFrom) : vehicle.yearFrom + '–' + vehicle.yearTo;
}

function TemplateDetails({ vehicle, unit, changeUnit, close }: {
  vehicle: VehicleVariantSummary; unit: GlassUnit; changeUnit: (unit: GlassUnit) => void; close: () => void;
}) {
  const detail = useVehicleTemplate(vehicle.id);
  const item = detail.data;
  const current = item ?? vehicle;

  return (
    <CatalogDialog title={vehicleTitle(current)} busy={false} close={close}>
      <p className="vehicle-detail-caption">
        {modelYears(current)} · {vehicleBodies[current.body]}{current.generation && ' · ' + current.generation}
      </p>
      {detail.isPending && <p role="status">Loading window measurements…</p>}
      {detail.isError && <CatalogLoadError error={detail.error} retry={() => void detail.refetch()} />}
      {item && (
        <>
          {(item.notes || item.imageUrl) && (
            <div className="vehicle-reference">
              {item.notes && <><h3>Installation notes</h3><p>{item.notes}</p></>}
              {item.imageUrl && <a className="dashboard-inventory-link" href={item.imageUrl} target="_blank" rel="noopener noreferrer">
                Open reference image
              </a>}
            </div>
          )}
          {item.windows.length ? (
            <>
              <div className="vehicle-window-heading mb-3">
                <h3>Window measurements</h3>
                <GlassUnitSelect unit={unit} change={changeUnit} />
              </div>
              <CatalogRows label="Window measurements">
                <thead><tr>
                  <th scope="col">Window</th><th scope="col">Width × height ({unit})</th><th scope="col">Qty</th>
                  <th scope="col">Allowance / edge</th><th scope="col">Film and VLT</th>
                </tr></thead>
                <tbody>{item.windows.map((window) => (
                  <tr key={window.id}>
                    <th scope="row">{window.name}<span className="catalog-cell-meta">
                      {windowPositions[window.position]}{window.optional && ' · Optional'}
                    </span></th>
                    <td>{formatGlassSize(window, unit)}</td>
                    <td>{window.quantity}</td>
                    <td>{window.allowanceMm} mm</td>
                    <td>{window.filmName ?? '—'}{window.vltBasisPoints !== null && <span className="catalog-cell-meta">
                      {decimalUnitInput(window.vltBasisPoints, 2)}% VLT
                    </span>}</td>
                  </tr>
                ))}</tbody>
              </CatalogRows>
            </>
          ) : <p>No window measurements have been added.</p>}
        </>
      )}
      <div className="catalog-dialog-actions">
        {item && item.windows.length > 0 && <WorkspaceDownload className="button-secondary"
          path={'/vehicles/templates/' + item.id + '/pattern/' + item.revision}>Download vehicle pattern JSON</WorkspaceDownload>}
        <button className="button-secondary" onClick={close}>Close</button>
      </div>
    </CatalogDialog>
  );
}

export function VehicleTemplates() {
  const [search, setSearch] = useState('');
  const [body, setBody] = useState<VehicleBody | ''>('');
  const [year, setYear] = useState('');
  const [unit, setUnit] = useState<GlassUnit>('cm');
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<number | null | undefined>();
  const [viewing, setViewing] = useState<VehicleVariantSummary>();
  const [deleting, setDeleting] = useState<VehicleVariantSummary>();
  const [message, setMessage] = useState('');
  const options = useVehicleOptions();
  const q = search.trim();
  const modelYear = Number(year);
  const yearFilter = Number.isInteger(modelYear) && modelYear >= vehicleLimits.firstYear && modelYear <= vehicleLimits.lastYear
    ? String(modelYear) : '';
  const query = useQuery({
    queryKey: [...vehicleKey, 'templates', page, q, body, yearFilter],
    queryFn: ({ signal }) => vehicleTemplateResource.list({
      q, page, filters: { ...(body && { body }), ...(yearFilter && { year: yearFilter }) },
    }, signal),
    retry: false,
  });
  const data = query.data;

  function openEditor(id: number | null) {
    setMessage('');
    setEditor(id);
  }

  return (
    <section className="card catalog-card" aria-labelledby="vehicle-templates-title">
      <div className="catalog-toolbar">
        <div><h2 id="vehicle-templates-title">Vehicle templates</h2><p>Find a make, model, year, or trim.</p></div>
        <button className="button-primary catalog-add" disabled={options.data?.models.length === 0} onClick={() => openEditor(null)}>
          <Plus size={17} aria-hidden="true" /> Add vehicle template
        </button>
      </div>
      <div className="catalog-filters">
        <CatalogSearch label="Search vehicle templates" value={search} onChange={(value) => { setSearch(value); setPage(1); }} />
        <label className="catalog-filter">
          <span className="sr-only">Filter by body type</span>
          <select value={body} onChange={(event) => { setBody(event.target.value as VehicleBody | ''); setPage(1); }}>
            <option value="">All body types</option>
            {Object.entries(vehicleBodies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="catalog-filter vehicle-year-filter">
          <span className="sr-only">Filter by model year</span>
          <input type="number" min={vehicleLimits.firstYear} max={vehicleLimits.lastYear} placeholder="Model year"
            value={year} onChange={(event) => { setYear(event.target.value); setPage(1); }} />
        </label>
      </div>
      {message && <p role="status" className="catalog-status">{message}</p>}
      {query.isPending && <p className="catalog-empty" role="status">Loading vehicle templates…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {data && (
        <>
          {data.items.length ? (
            <CatalogRows label="Vehicle template records">
              <thead><tr>
                <th scope="col">Vehicle</th><th scope="col">Model years</th><th scope="col">Body type</th>
                <th scope="col">Measurements</th><th scope="col">Actions</th>
              </tr></thead>
              <tbody>{data.items.map((item) => {
                const title = vehicleTitle(item);
                const label = title + ' ' + modelYears(item);
                return (
                  <tr key={item.id}>
                    <th scope="row">{title}{item.generation && <span className="catalog-cell-meta">{item.generation}</span>}</th>
                    <td>{modelYears(item)}</td>
                    <td>{vehicleBodies[item.body]}</td>
                    <td>{item.windowCount || 'No measurements'}{item.optionalCount > 0 &&
                      <span className="catalog-cell-meta">{item.optionalCount} optional</span>}</td>
                    <td>
                      <span className="catalog-row-actions">
                        <button className="button-secondary" aria-label={'View ' + label} onClick={() => setViewing(item)}>View</button>
                        <RowActions name={label} onEdit={() => openEditor(item.id)} onDelete={() => { setMessage(''); setDeleting(item); }} />
                      </span>
                    </td>
                  </tr>
                );
              })}</tbody>
            </CatalogRows>
          ) : (
            <div className="catalog-empty">
              <span className="icon-tile"><Car size={19} aria-hidden="true" /></span>
              <strong>{q || body || yearFilter ? 'No matching vehicles' : 'No vehicle templates yet'}</strong>
              {options.data?.models.length === 0 && <p>Choose a vehicle from the <Link to="/vehicles/reference" className="underline">Philippine catalog</Link> or add a custom <Link to="/vehicles/makes" className="underline">make</Link> and <Link to="/vehicles/models" className="underline">model</Link>.</p>}
            </div>
          )}
          <CatalogPager data={data} onChange={setPage} />
        </>
      )}
      {editor !== undefined && <TemplateEditor id={editor ?? undefined} close={() => setEditor(undefined)} saved={() => {
        setEditor(undefined);
        setMessage('Vehicle template saved.');
      }} />}
      {viewing && <TemplateDetails vehicle={viewing} unit={unit} changeUnit={setUnit} close={() => setViewing(undefined)} />}
      {deleting && <CatalogDeleteDialog resource={vehicleTemplateResource} entity="Vehicle template"
        record={{ id: deleting.id, name: vehicleTitle(deleting) + ' ' + modelYears(deleting) }} close={() => setDeleting(undefined)}
        removed={() => {
          if (page > 1 && data?.items.length === 1) setPage(page - 1);
          setDeleting(undefined);
          setMessage('Vehicle template deleted.');
        }} />}
    </section>
  );
}
