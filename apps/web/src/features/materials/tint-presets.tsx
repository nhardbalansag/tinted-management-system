import { useState } from 'react';
import { Link } from 'react-router';
import { decimalUnitInput } from '@tint/calculation-engine';
import { filmTypes, materialKinds } from '@tint/shared-types';
import { andaMotors } from './anda-tint-presets.js';
import { CatalogRows, CatalogSearch } from './catalog-controls.js';
import { MaterialEditor } from './material-editor.js';
import { tintApplications, tintPresets } from './tint-presets-data.js';
import type { TintPreset } from './tint-presets-data.js';

export function TintPresetsPage() {
  const [application, setApplication] = useState('');
  const [source, setSource] = useState('');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<TintPreset>();
  const [message, setMessage] = useState('');
  const query = search.trim().toLowerCase();
  const items = tintPresets.filter((preset) =>
    (!application || preset.application === application)
    && (!source || (preset.source?.name ?? 'generic') === source)
    && (!query || (preset.code + ' ' + preset.name).toLowerCase().includes(query)),
  );

  return (
    <section className="card catalog-card" aria-labelledby="tint-presets-title">
      <div className="catalog-toolbar">
        <div>
          <h2 id="tint-presets-title">Tint film presets</h2>
          <p>Use a preset to add a material. Check the product’s visible light transmission (VLT) and glazing compatibility before use.</p>
        </div>
      </div>
      <div className="catalog-filters">
        <CatalogSearch label="Search by name or product code" value={search} onChange={setSearch} />
        <label className="catalog-filter">
          <span className="sr-only">Filter by application</span>
          <select value={application} onChange={(event) => setApplication(event.target.value)}>
            <option value="">All applications</option>
            {Object.entries(tintApplications).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
        <label className="catalog-filter">
          <span className="sr-only">Filter by source</span>
          <select value={source} onChange={(event) => setSource(event.target.value)}>
            <option value="">All sources</option>
            <option value={andaMotors}>{andaMotors}</option>
            <option value="generic">Generic presets</option>
          </select>
        </label>
      </div>
      {message && <p className="catalog-status" role="status">{message} <Link to="/materials" className="underline">View materials</Link></p>}
      {items.length === 0 ? <p className="catalog-empty">No presets match your search and filters.</p> : <CatalogRows label="Tint material presets">
        <thead><tr>
          <th scope="col">Product</th><th scope="col">Application</th><th scope="col">Type</th>
          <th scope="col">Roll size (W × L)</th><th scope="col">VLT</th><th scope="col">Material</th>
        </tr></thead>
        <tbody>{items.map((preset) => (
          <tr key={preset.code}>
            <th scope="row">
              {preset.name}
              {preset.source && <span className="block text-xs font-normal text-muted">
                {preset.code} · <a className="underline" href={preset.source.url} target="_blank" rel="noreferrer"
                  aria-label={preset.source.name + ' listing for ' + preset.code}>{preset.source.name}</a>
              </span>}
            </th>
            <td>{tintApplications[preset.application]}</td>
            <td>{preset.kind === 'supply' ? materialKinds.supply : preset.filmType ? filmTypes[preset.filmType] : '—'}</td>
            <td>{preset.roll
              ? decimalUnitInput(preset.roll.widthMm, 3) + ' × ' + decimalUnitInput(preset.roll.lengthMm, 3) + ' m'
              : '—'}</td>
            <td>{preset.vlt === undefined ? '—' : preset.vlt + '% example'}</td>
            <td>
              <button className="button-secondary" aria-label={'Use ' + (preset.source ? preset.code + ' ' : '') + preset.name}
                onClick={() => { setSelected(preset); setMessage(''); }}>Use preset</button>
            </td>
          </tr>
        ))}</tbody>
      </CatalogRows>}
      {selected && <MaterialEditor material={null} preset={selected} close={() => setSelected(undefined)} saved={() => {
        setSelected(undefined);
        setMessage('Material added to the catalog.');
      }} />}
    </section>
  );
}
