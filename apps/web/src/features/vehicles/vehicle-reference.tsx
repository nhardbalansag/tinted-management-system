import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { catalogIdSchema } from '@tint/validation';
import { z } from 'zod';
import { request } from '../../lib/api.js';
import { CatalogDialog, catalogError, CatalogPager, CatalogRows, CatalogSearch } from '../materials/catalog-controls.js';
import { TemplateEditor } from './template-editor.js';
import { vehicleKey } from './vehicle-api.js';
import { firstReferenceYear, lastReferenceYear, referenceBodies, vehicleReferences } from './vehicle-reference-data.js';
import type { VehicleReference } from './vehicle-reference-data.js';

const makes = [...new Set(vehicleReferences.map(({ make }) => make))];
const modelYears = Array.from({ length: lastReferenceYear - firstReferenceYear + 1 }, (_, index) => lastReferenceYear - index);
const pageSize = 20;
const savedReference = z.object({ id: catalogIdSchema, created: z.boolean() });

function ReferenceTemplateDialog({ vehicle, preferredYear, close, saved }: {
  vehicle: VehicleReference;
  preferredYear: number;
  close: () => void;
  saved: (id: number, created: boolean) => void;
}) {
  const [year, setYear] = useState(preferredYear || vehicle.through);
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: async () => savedReference.parse(await request('/vehicle-reference/templates', {
      method: 'POST', body: JSON.stringify({ referenceId: vehicle.id, year }),
    })),
    onSuccess: async ({ id, created }) => {
      await queryClient.invalidateQueries({ queryKey: vehicleKey });
      saved(id, created);
    },
  });
  return (
    <CatalogDialog title={vehicle.make + ' ' + vehicle.model} close={close} busy={save.isPending}>
      <form onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending) save.mutate();
      }}>
        <p className="vehicle-detail-caption">Choose the vehicle’s year, then enter measurements in the template.</p>
        <label className="catalog-field">
          <span>Model year</span>
          <select value={year} onChange={(event) => setYear(Number(event.target.value))} disabled={save.isPending}>
            {modelYears.filter((value) => value >= vehicle.from && value <= vehicle.through)
              .map((value) => <option value={value} key={value}>{value}</option>)}
          </select>
        </label>
        {save.isError && <p className="form-error" role="alert">{catalogError(save.error)}</p>}
        <div className="catalog-dialog-actions">
          <button type="button" className="button-secondary" onClick={close} disabled={save.isPending}>Cancel</button>
          <button type="submit" className="button-primary" disabled={save.isPending}>
            {save.isPending ? 'Opening…' : 'Open template'}
          </button>
        </div>
      </form>
    </CatalogDialog>
  );
}

export function VehicleReferencePage() {
  const [search, setSearch] = useState('');
  const [make, setMake] = useState('');
  const [body, setBody] = useState('');
  const [year, setYear] = useState(0);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<VehicleReference>();
  const [editor, setEditor] = useState<number>();
  const [message, setMessage] = useState('');
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matches = vehicleReferences.filter((vehicle) => (!make || vehicle.make === make)
    && (!body || vehicle.body === body) && (!year || (vehicle.from <= year && vehicle.through >= year))
    && words.every((word) => (vehicle.make + ' ' + vehicle.model).toLowerCase().includes(word)));
  const rows = matches.slice((page - 1) * pageSize, page * pageSize);

  return (
    <section className="card catalog-card" aria-labelledby="vehicle-reference-title">
      <div className="catalog-toolbar">
        <div>
          <h2 id="vehicle-reference-title">Philippine vehicle catalog</h2>
          <p>{firstReferenceYear}–{lastReferenceYear} · Approximate local market years. Verify the year and measure the glass on the vehicle.</p>
        </div>
      </div>
      <div className="catalog-filters">
        <CatalogSearch label="Search make or model" value={search} onChange={(value) => { setSearch(value); setPage(1); }} />
        <label className="catalog-filter">
          <span className="sr-only">Filter by make</span>
          <select value={make} onChange={(event) => { setMake(event.target.value); setPage(1); }}>
            <option value="">All makes</option>
            {makes.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
        <label className="catalog-filter">
          <span className="sr-only">Filter by body type</span>
          <select value={body} onChange={(event) => { setBody(event.target.value); setPage(1); }}>
            <option value="">All body types</option>
            {Object.entries(referenceBodies).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="catalog-filter">
          <span className="sr-only">Filter by model year</span>
          <select value={year} onChange={(event) => { setYear(Number(event.target.value)); setPage(1); }}>
            <option value={0}>All years</option>
            {modelYears.map((value) => <option key={value} value={value}>{value}</option>)}
          </select>
        </label>
      </div>
      {message && <p className="catalog-status" role="status">{message} <Link to="/vehicles" className="underline">View templates</Link></p>}
      {rows.length ? (
        <CatalogRows label="Philippine vehicle models">
          <thead><tr>
            <th scope="col">Vehicle</th><th scope="col">Body type</th><th scope="col">Market years</th><th scope="col">Template</th>
          </tr></thead>
          <tbody>{rows.map((vehicle) => (
            <tr key={vehicle.id}>
              <th scope="row">{vehicle.make} {vehicle.model}</th>
              <td>{referenceBodies[vehicle.body]}</td>
              <td>{vehicle.from === vehicle.through ? vehicle.from : vehicle.from + '–' + vehicle.through}</td>
              <td><button className="button-secondary" aria-label={'Use ' + vehicle.make + ' ' + vehicle.model + ' ' + referenceBodies[vehicle.body]}
                onClick={() => { setSelected(vehicle); setMessage(''); }}>Use model</button></td>
            </tr>
          ))}</tbody>
        </CatalogRows>
      ) : <p className="catalog-empty">No vehicles match these filters.</p>}
      <CatalogPager data={{ items: rows, total: matches.length, page, pageSize }} onChange={setPage} />
      {selected && <ReferenceTemplateDialog vehicle={selected} preferredYear={year} close={() => setSelected(undefined)}
        saved={(id, created) => {
          setSelected(undefined);
          setEditor(id);
          setMessage(created ? 'Vehicle template added.' : 'The existing template is ready to edit.');
        }} />}
      {editor !== undefined && <TemplateEditor id={editor} close={() => setEditor(undefined)} saved={() => {
        setEditor(undefined);
        setMessage('Vehicle template saved.');
      }} />}
    </section>
  );
}
