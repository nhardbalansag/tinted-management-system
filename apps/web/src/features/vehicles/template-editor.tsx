import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { decimalUnitInput, parseDecimalUnits } from '@tint/calculation-engine';
import { vehicleBodies, vehicleLimits, windowPositions } from '@tint/shared-types';
import type { VehicleOptions, VehicleVariant, VehicleWindow, WindowPosition } from '@tint/shared-types';
import { variantInputSchema } from '@tint/validation';
import { CatalogDialog, catalogError, CatalogLoadError, useCatalogSave } from '../materials/catalog-controls.js';
import { useVehicleOptions, useVehicleTemplate, vehicleTemplateResource } from './vehicle-api.js';

interface WindowDraft {
  key: string;
  id: number | null;
  name: string;
  position: WindowPosition;
  width: string;
  height: string;
  quantity: string;
  allowance: string;
  optional: boolean;
  filmId: string;
  vlt: string;
}

function toDraft(window?: VehicleWindow): WindowDraft {
  return {
    key: crypto.randomUUID(),
    id: window?.id ?? null,
    name: window?.name ?? '',
    position: window?.position ?? 'custom',
    width: decimalUnitInput(window?.widthMm ?? null, 1),
    height: decimalUnitInput(window?.heightMm ?? null, 1),
    quantity: String(window?.quantity ?? 1),
    allowance: String(window?.allowanceMm ?? 0),
    optional: window?.optional ?? false,
    filmId: window?.filmId ? String(window.filmId) : '',
    vlt: decimalUnitInput(window?.vltBasisPoints ?? null, 2),
  };
}

function Field({ label, wide, children }: { label: string; wide?: boolean; children: ReactNode }) {
  return <label className={'catalog-field' + (wide ? ' catalog-field-wide' : '')}><span>{label}</span>{children}</label>;
}

function WindowFields({ index, draft, films, change, remove }: {
  index: number;
  draft: WindowDraft;
  films: VehicleOptions['films'];
  change: (values: Partial<WindowDraft>) => void;
  remove: () => void;
}) {
  return (
    <fieldset className="vehicle-window">
      <legend>Window {index + 1}</legend>
      <div className="catalog-fields">
        <Field label="Window position">
          <select value={draft.position} onChange={(event) => {
            const position = event.target.value as WindowPosition;
            const usesPositionName = draft.name === windowPositions[draft.position] || !draft.name.trim();
            change({ position, name: usesPositionName && position !== 'custom' ? windowPositions[position] : draft.name });
          }}>
            {Object.entries(windowPositions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </Field>
        <Field label="Window name">
          <input required maxLength={100} value={draft.name} onChange={(event) => change({ name: event.target.value })} />
        </Field>
        <Field label="Width (cm)">
          <input required inputMode="decimal" maxLength={10} value={draft.width} onChange={(event) => change({ width: event.target.value })} />
        </Field>
        <Field label="Height (cm)">
          <input required inputMode="decimal" maxLength={10} value={draft.height} onChange={(event) => change({ height: event.target.value })} />
        </Field>
        <Field label="Quantity">
          <input required type="number" min={1} max={50} value={draft.quantity} onChange={(event) => change({ quantity: event.target.value })} />
        </Field>
        <Field label="Cut allowance per edge (mm)">
          <input required type="number" min={0} max={500} value={draft.allowance} onChange={(event) => change({ allowance: event.target.value })} />
        </Field>
        <Field label="Tint film">
          <select value={draft.filmId} onChange={(event) => {
            const filmId = event.target.value;
            const film = films.find((entry) => entry.id === Number(filmId));
            change({ filmId, vlt: draft.vlt || decimalUnitInput(film?.vltBasisPoints ?? null, 2) });
          }}>
            <option value="">No film assigned</option>
            {films.map((film) => <option key={film.id} value={film.id}>{film.code} · {film.name}</option>)}
          </select>
        </Field>
        <Field label="VLT (%)">
          <input inputMode="decimal" maxLength={8} value={draft.vlt} onChange={(event) => change({ vlt: event.target.value })} />
        </Field>
      </div>
      <div className="vehicle-window-actions">
        <label className="inventory-check">
          <input type="checkbox" checked={draft.optional} onChange={(event) => change({ optional: event.target.checked })} />
          Optional window
        </label>
        <button className="button-secondary" type="button" onClick={remove} aria-label={'Remove window ' + (index + 1)}>
          <Trash2 size={16} aria-hidden="true" /> Remove
        </button>
      </div>
    </fieldset>
  );
}

function TemplateForm({ vehicle: current, options, close, saved }: {
  vehicle?: VehicleVariant; options: VehicleOptions; close: () => void; saved: () => void;
}) {
  const [vehicle] = useState(() => current);
  const [windows, setWindows] = useState<WindowDraft[]>(() => vehicle?.windows.map(toDraft) ?? []);
  const [error, setError] = useState('');
  const save = useCatalogSave(vehicleTemplateResource, vehicle?.id, saved);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    save.reset();
    const values = new FormData(event.currentTarget);
    const yearFrom = Number(values.get('yearFrom'));
    const result = variantInputSchema.safeParse({
      modelId: Number(values.get('model')),
      name: values.get('name'),
      generation: values.get('generation'),
      yearFrom,
      yearTo: values.get('yearTo') ? Number(values.get('yearTo')) : yearFrom,
      body: values.get('body'),
      imageUrl: values.get('imageUrl'),
      notes: values.get('notes'),
      windows: windows.map((window) => ({
        id: window.id,
        name: window.name,
        position: window.position,
        widthMm: parseDecimalUnits(window.width, 1),
        heightMm: parseDecimalUnits(window.height, 1),
        quantity: parseDecimalUnits(window.quantity, 0),
        allowanceMm: parseDecimalUnits(window.allowance, 0),
        optional: window.optional,
        filmId: window.filmId ? Number(window.filmId) : null,
        vltBasisPoints: window.vlt.trim() ? (parseDecimalUnits(window.vlt, 2) ?? NaN) : null,
      })),
    });

    if (!result.success) {
      const issue = result.error.issues[0];
      const window = issue?.path[1];
      setError(typeof window === 'number'
        ? 'Check the name, dimensions, quantity, allowance, and VLT for window ' + (window + 1) + '.'
        : (issue?.message ?? 'Check the vehicle details.'));
      return;
    }
    setError('');
    save.mutate(vehicle ? { ...result.data, revision: vehicle.revision } : result.data);
  }

  return (
    <CatalogDialog title={vehicle ? 'Edit vehicle template' : 'Add vehicle template'} close={close} busy={save.isPending}>
      <form onSubmit={submit}>
        <div className="catalog-fields">
          <Field label="Make and model" wide>
            <select name="model" defaultValue={vehicle?.modelId ?? ''} required>
              <option value="">Choose a make and model</option>
              {options.models.map((model) => <option key={model.id} value={model.id}>{model.makeName} · {model.name}</option>)}
            </select>
          </Field>
          <Field label="Variant or trim"><input name="name" maxLength={100} defaultValue={vehicle?.name ?? ''} /></Field>
          <Field label="Generation"><input name="generation" maxLength={100} defaultValue={vehicle?.generation ?? ''} /></Field>
          <Field label="First model year">
            <input name="yearFrom" type="number" required min={vehicleLimits.firstYear} max={vehicleLimits.lastYear} defaultValue={vehicle?.yearFrom} />
          </Field>
          <Field label="Last model year">
            <input name="yearTo" type="number" min={vehicleLimits.firstYear} max={vehicleLimits.lastYear} placeholder="Same as first year"
              defaultValue={vehicle && vehicle.yearTo !== vehicle.yearFrom ? vehicle.yearTo : undefined} />
          </Field>
          <Field label="Body type">
            <select name="body" defaultValue={vehicle?.body ?? ''} required>
              <option value="">Choose a body type</option>
              {Object.entries(vehicleBodies).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
          </Field>
          <Field label="Reference image URL"><input name="imageUrl" type="url" maxLength={1024} placeholder="https://" defaultValue={vehicle?.imageUrl ?? ''} /></Field>
          <Field label="Installation notes" wide>
            <textarea name="notes" rows={3} maxLength={1500} defaultValue={vehicle?.notes ?? ''} />
          </Field>
        </div>
        <section className="vehicle-editor-windows" aria-labelledby="window-editor-heading">
          <div className="vehicle-window-heading">
            <h3 id="window-editor-heading">Window measurements</h3>
            <button className="button-secondary" type="button" disabled={windows.length === vehicleLimits.windows}
              onClick={() => { const draft = toDraft(); setWindows((items) => [...items, draft]); }}>
              <Plus size={16} aria-hidden="true" /> Add window
            </button>
          </div>
          {windows.map((draft, index) => (
            <WindowFields key={draft.key} draft={draft} index={index} films={options.films}
              change={(values) => setWindows((items) => items.map((window) => window.key === draft.key ? { ...window, ...values } : window))}
              remove={() => setWindows((items) => items.filter((window) => window.key !== draft.key))} />
          ))}
        </section>
        {(error || save.isError) && <p role="alert" className="form-error">{error || catalogError(save.error)}</p>}
        <div className="catalog-dialog-actions">
          <button className="button-secondary" type="button" onClick={close} disabled={save.isPending}>Cancel</button>
          <button className="button-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save template'}</button>
        </div>
      </form>
    </CatalogDialog>
  );
}

export function TemplateEditor({ id, close, saved }: { id?: number; close: () => void; saved: () => void }) {
  const options = useVehicleOptions();
  const vehicle = useVehicleTemplate(id);
  const ready = options.data && (id === undefined || vehicle.data);
  if (ready) return <TemplateForm vehicle={vehicle.data} options={options.data} close={close} saved={saved} />;

  const failed = options.isError ? options : vehicle.isError ? vehicle : null;
  return (
    <CatalogDialog title={id === undefined ? 'Add vehicle template' : 'Edit vehicle template'} close={close} busy={false}>
      {failed ? <CatalogLoadError error={failed.error} retry={() => void failed.refetch()} />
        : <p role="status">Loading vehicle details…</p>}
    </CatalogDialog>
  );
}
