import { useState } from 'react';
import { Link } from 'react-router';
import { filmTypes } from '@tint/shared-types';
import { CatalogRows } from './catalog-controls.js';
import { MaterialEditor } from './material-editor.js';
import { tintApplications, tintPresets } from './tint-presets-data.js';
import type { TintPreset } from './tint-presets-data.js';

export function TintPresetsPage() {
  const [application, setApplication] = useState('');
  const [selected, setSelected] = useState<TintPreset>();
  const [message, setMessage] = useState('');
  const items = tintPresets.filter((preset) => !application || preset.application === application);

  return (
    <section className="card catalog-card" aria-labelledby="tint-presets-title">
      <div className="catalog-toolbar">
        <div>
          <h2 id="tint-presets-title">Tint film presets</h2>
          <p>Use a starter to add a film. Check the product’s visible light transmission (VLT) and glazing compatibility before use.</p>
        </div>
      </div>
      <div className="catalog-filters">
        <label className="catalog-filter">
          <span className="sr-only">Filter by application</span>
          <select value={application} onChange={(event) => setApplication(event.target.value)}>
            <option value="">All applications</option>
            {Object.entries(tintApplications).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      {message && <p className="catalog-status" role="status">{message} <Link to="/materials" className="underline">View materials</Link></p>}
      <CatalogRows label="Starter tint films">
        <thead><tr>
          <th scope="col">Film</th><th scope="col">Application</th><th scope="col">Type</th>
          <th scope="col">Example VLT</th><th scope="col">Material</th>
        </tr></thead>
        <tbody>{items.map((preset) => (
          <tr key={preset.code}>
            <th scope="row">{preset.name}</th>
            <td>{tintApplications[preset.application]}</td>
            <td>{filmTypes[preset.filmType]}</td>
            <td>{preset.vlt}%</td>
            <td>
              <button className="button-secondary" aria-label={'Use ' + preset.name}
                onClick={() => { setSelected(preset); setMessage(''); }}>Use preset</button>
            </td>
          </tr>
        ))}</tbody>
      </CatalogRows>
      {selected && <MaterialEditor material={null} preset={selected} close={() => setSelected(undefined)} saved={() => {
        setSelected(undefined);
        setMessage('Tint film added to the material catalog.');
      }} />}
    </section>
  );
}
