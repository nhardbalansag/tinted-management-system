import { Plus, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { decimalUnitInput } from '@tint/calculation-engine';
import { calculatorLimits, stockDisplayUnits, units } from '@tint/shared-types';
import type { CalculatorOptions, EstimateSupply, VehicleWindow } from '@tint/shared-types';
import { CatalogRows } from '../materials/catalog-controls.js';

export interface CutDraft {
  key: string;
  name: string;
  width: string;
  height: string;
  quantity: string;
  allowance: string;
  filmId: string;
  allowRotation: boolean;
}

export interface UsageDraft { key: string; source: string; length: string }
export interface SupplyDraft { key: string; materialId: string; quantity: string }
export interface TemplateChoice { included: boolean; filmId: string; allowRotation: boolean }

export const newCut = (): CutDraft => ({
  key: crypto.randomUUID(), name: '', width: '', height: '', quantity: '1', allowance: '0', filmId: '', allowRotation: false,
});
export const newUsage = (): UsageDraft => ({ key: crypto.randomUUID(), source: '', length: '' });
export const newSupply = (): SupplyDraft => ({ key: crypto.randomUUID(), materialId: '', quantity: '' });

export function templateChoice(window: VehicleWindow, choices: Record<number, TemplateChoice>): TemplateChoice {
  return choices[window.id] ?? { included: !window.optional, filmId: String(window.filmId ?? ''), allowRotation: false };
}

export function Field({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={'catalog-field' + (wide ? ' catalog-field-wide' : '')}><span>{label}</span>{children}</label>;
}

export function Check({ label, value, change }: { label: string; value: boolean; change: (value: boolean) => void }) {
  return <label className="inventory-check"><input type="checkbox" checked={value} onChange={(event) => change(event.target.checked)} />{label}</label>;
}

function FilmSelect({ name, value, films, change, required }: {
  name: string; value: string; films: CalculatorOptions['films']; change: (value: string) => void; required?: boolean;
}) {
  return (
    <select aria-label={name} value={value} onChange={(event) => change(event.target.value)} required={required}>
      <option value="">Choose film</option>
      {films.map((film) => <option key={film.id} value={film.id}>{film.code} · {film.name}</option>)}
    </select>
  );
}

export function SavedWindows({ windows, choices, films, change }: {
  windows: VehicleWindow[]; choices: Record<number, TemplateChoice>; films: CalculatorOptions['films'];
  change: (id: number, choice: TemplateChoice) => void;
}) {
  if (!windows.length) return <p className="calc-help">This template has no measurements. Add windows in Vehicles or use custom measurements.</p>;
  return (
    <CatalogRows label="Template window selection">
      <thead><tr><th scope="col">Window</th><th scope="col">Measured glass</th><th scope="col">Tint film</th><th scope="col">Orientation</th></tr></thead>
      <tbody>{windows.map((window) => {
        const current = templateChoice(window, choices);
        return (
          <tr key={window.id}>
            <th scope="row">
              <Check label={window.name} value={current.included} change={(included) => change(window.id, { ...current, included })} />
              {window.optional && <span className="catalog-cell-meta">Optional</span>}
            </th>
            <td>{decimalUnitInput(window.widthMm, 1)} × {decimalUnitInput(window.heightMm, 1)} cm
              <span className="catalog-cell-meta">Qty {window.quantity} · {window.allowanceMm} mm / edge</span>
            </td>
            <td><div className="catalog-field">
              <FilmSelect name={'Tint film for ' + window.name} value={current.filmId} films={films}
                required={current.included} change={(filmId) => change(window.id, { ...current, filmId })} />
            </div></td>
            <td><Check label={'Allow 90° rotation for ' + window.name} value={current.allowRotation}
              change={(allowRotation) => change(window.id, { ...current, allowRotation })} /></td>
          </tr>
        );
      })}</tbody>
    </CatalogRows>
  );
}

type Rows<T> = {
  rows: T[]; add: () => void; edit: (key: string, values: Partial<T>) => void; remove: (key: string) => void;
};

function AddLine({ label, add, count }: { label: string; add: () => void; count: number }) {
  return <button className="button-secondary" type="button" onClick={add} disabled={count >= calculatorLimits.rows}>
    <Plus size={16} aria-hidden="true" /> {label}
  </button>;
}

function RemoveLine({ label, remove }: { label: string; remove: () => void }) {
  return <button className="button-secondary" type="button" aria-label={label} onClick={remove}>
    <Trash2 size={16} aria-hidden="true" /> Remove
  </button>;
}

const glassStarters = [
  'Home window', 'Building window', 'Storefront glass', 'Glass door', 'Glass partition',
  'Skylight', 'Yacht cabin window', 'Boat porthole', 'Electric cart windshield', 'Electric cart side window',
];

export function CustomWindows({ rows, add, edit, remove, films }: Rows<CutDraft> & { films: CalculatorOptions['films'] }) {
  return (
    <div className="calc-lines">
      {rows.map((item, index) => (
        <fieldset className="vehicle-window" key={item.key}>
          <legend>Glass pane {index + 1}</legend>
          <div className="catalog-fields">
            <Field label="Glass starter">
              <select value={glassStarters.find((label) => label === item.name) ?? ''}
                onChange={(event) => edit(item.key, { name: event.target.value })}>
                <option value="" disabled>Choose an optional starter</option>
                {glassStarters.map((label) => <option value={label} key={label}>{label}</option>)}
              </select>
            </Field>
            <Field label="Pane name"><input maxLength={100} value={item.name} placeholder={'Glass pane ' + (index + 1)}
              onChange={(event) => edit(item.key, { name: event.target.value })} /></Field>
            <Field label="Tint film"><FilmSelect name={'Tint film for pane ' + (index + 1)} value={item.filmId} films={films}
              required change={(filmId) => edit(item.key, { filmId })} /></Field>
            <Field label="Width (cm)"><input required inputMode="decimal" value={item.width}
              onChange={(event) => edit(item.key, { width: event.target.value })} /></Field>
            <Field label="Height (cm)"><input required inputMode="decimal" value={item.height}
              onChange={(event) => edit(item.key, { height: event.target.value })} /></Field>
            <Field label="Quantity"><input required type="number" min={1} max={50} value={item.quantity}
              onChange={(event) => edit(item.key, { quantity: event.target.value })} /></Field>
            <Field label="Allowance per edge (mm)"><input required type="number" min={0} max={500} value={item.allowance}
              onChange={(event) => edit(item.key, { allowance: event.target.value })} /></Field>
          </div>
          <div className="vehicle-window-actions">
            <Check label="Allow 90° rotation" value={item.allowRotation} change={(allowRotation) => edit(item.key, { allowRotation })} />
            <RemoveLine label={'Remove pane ' + (index + 1)} remove={() => remove(item.key)} />
          </div>
        </fieldset>
      ))}
      <AddLine label="Add pane" add={add} count={rows.length} />
    </div>
  );
}

export function ActualSources({ rows, add, edit, remove, options }: Rows<UsageDraft> & { options: CalculatorOptions }) {
  const filmName = (id: number) => options.films.find((film) => film.id === id)?.name ?? 'Tint film';
  return (
    <div className="calc-lines">
      {rows.map((item, index) => (
        <fieldset className="vehicle-window" key={item.key}>
          <legend>Film usage {index + 1}</legend>
          <div className="catalog-fields">
            <Field label="Stock source" wide>
              <select required value={item.source} onChange={(event) => edit(item.key, { source: event.target.value, length: '' })}>
                <option value="">Choose a roll or remnant</option>
                {options.rolls.map((roll) => <option key={'roll:' + roll.id} value={'roll:' + roll.id}>
                  {filmName(roll.materialId)} · Roll #{roll.id} · {decimalUnitInput(roll.availableBase, 3)} m available
                </option>)}
                {options.remnants.map((remnant) => <option key={'remnant:' + remnant.id} value={'remnant:' + remnant.id}>
                  {filmName(remnant.materialId)} · Remnant #{remnant.id}
                </option>)}
              </select>
            </Field>
            {item.source.startsWith('roll:') && <Field label="Length used (m)">
              <input required inputMode="decimal" value={item.length} onChange={(event) => edit(item.key, { length: event.target.value })} />
            </Field>}
          </div>
          {item.source.startsWith('remnant:') && <p className="calc-help">Actual usage charges the whole remnant.</p>}
          <div className="vehicle-window-actions"><RemoveLine label={'Remove film usage ' + (index + 1)} remove={() => remove(item.key)} /></div>
        </fieldset>
      ))}
      <AddLine label="Add film usage" add={add} count={rows.length} />
    </div>
  );
}

export function Supplies({ rows, add, edit, remove, supplies }: Rows<SupplyDraft> & { supplies: Pick<EstimateSupply, 'id' | 'code' | 'name' | 'stockUnit'>[] }) {
  return (
    <div className="calc-lines">
      {rows.map((item, index) => {
        const material = supplies.find(({ id }) => id === Number(item.materialId));
        const unit = material ? units[stockDisplayUnits[material.stockUnit]] : undefined;
        return (
          <fieldset className="vehicle-window" key={item.key}>
            <legend>Consumable {index + 1}</legend>
            <div className="catalog-fields">
              <Field label="Consumable material">
                <select required value={item.materialId} onChange={(event) => edit(item.key, { materialId: event.target.value, quantity: '' })}>
                  <option value="">Choose a consumable</option>
                  {supplies.map((entry) => <option key={entry.id} value={entry.id}>{entry.code} · {entry.name}</option>)}
                </select>
              </Field>
              {unit && <Field label={'Quantity (' + unit.symbol + ')'}><input required inputMode="decimal" value={item.quantity}
                onChange={(event) => edit(item.key, { quantity: event.target.value })} /></Field>}
            </div>
            <div className="vehicle-window-actions"><RemoveLine label={'Remove consumable ' + (index + 1)} remove={() => remove(item.key)} /></div>
          </fieldset>
        );
      })}
      {supplies.length ? <AddLine label="Add consumable" add={add} count={rows.length} /> :
        <p className="calc-help">Add consumables in Materials to include them here.</p>}
    </div>
  );
}
