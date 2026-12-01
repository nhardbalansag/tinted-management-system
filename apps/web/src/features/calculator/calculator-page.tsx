import { useMutation, useQuery } from '@tanstack/react-query';
import { Calculator } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link } from 'react-router';
import { parseDecimalUnits } from '@tint/calculation-engine';
import { stockDisplayUnits, units } from '@tint/shared-types';
import type { CalculatorInput, CalculatorOptions, CalculatorResult } from '@tint/shared-types';
import { calculatorInputSchema } from '@tint/validation';
import { request } from '../../lib/api.js';
import { catalogError, CatalogLoadError, CatalogSearch } from '../materials/catalog-controls.js';
import { useVehicleTemplate, vehicleKey, vehicleTemplateResource } from '../vehicles/vehicle-api.js';
import {
  ActualSources, Check, CustomWindows, Field, newCut, newSupply, newUsage, SavedWindows, Supplies, templateChoice,
} from './calculator-inputs.js';
import type { SupplyDraft, TemplateChoice, UsageDraft } from './calculator-inputs.js';
import { CalculatorResults } from './calculator-result.js';

const calculatorKey = ['calculator'] as const;
const modes = { template: 'Vehicle template', custom: 'Custom glass', actual: 'Actual usage' } as const;
type Mode = CalculatorInput['mode'];

function optionLabel(vehicle: { makeName: string; modelName: string; name: string; yearFrom: number; yearTo: number }) {
  const years = vehicle.yearFrom === vehicle.yearTo ? vehicle.yearFrom : vehicle.yearFrom + '–' + vehicle.yearTo;
  return [vehicle.makeName, vehicle.modelName, vehicle.name, years].filter(Boolean).join(' ');
}

function patchRows<T extends {key: string}>(rows: T[], key: string, values: Partial<T>) {
  return rows.map((row) => row.key === key ? { ...row, ...values } : row);
}

export function CalculatorPage() {
  const [mode, setMode] = useState<Mode>('template');
  const [search, setSearch] = useState('');
  const [templateId, setTemplateId] = useState<number>();
  const [choices, setChoices] = useState<Record<number, TemplateChoice>>({});
  const [custom, setCustom] = useState(() => [newCut()]);
  const [actual, setActual] = useState<UsageDraft[]>([]);
  const [supplies, setSupplies] = useState<SupplyDraft[]>([]);
  const [waste, setWaste] = useState('10');
  const [offcut, setOffcut] = useState('100');
  const [reuse, setReuse] = useState(true);
  const [error, setError] = useState('');
  const [stale, setStale] = useState(false);
  const options = useQuery({
    queryKey: [...calculatorKey, 'options'],
    queryFn: ({ signal }) => request('/calculator/options', { signal }) as Promise<CalculatorOptions>,
    retry: false,
  });
  const templates = useQuery({
    queryKey: [...vehicleKey, 'calculator', search.trim()],
    queryFn: ({ signal }) => vehicleTemplateResource.list({ q: search.trim(), page: 1 }, signal),
    enabled: mode === 'template',
    retry: false,
  });
  const template = useVehicleTemplate(templateId);
  const estimate = useMutation({
    mutationFn: (input: CalculatorInput) => request('/calculator/estimate', {
      method: 'POST', body: JSON.stringify(input),
    }) as Promise<CalculatorResult>,
  });
  const data = options.data;
  const templateRows = templates.data?.items ?? [];
  const missingOption = templateId !== undefined && !templateRows.some(({ id }) => id === templateId);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || estimate.isPending) return;
    const usage = supplies.map((item) => {
      const material = data.supplies.find(({ id }) => id === Number(item.materialId));
      const unit = material ? units[stockDisplayUnits[material.stockUnit]] : undefined;
      return { materialId: Number(item.materialId), quantityBase: parseDecimalUnits(item.quantity, unit?.decimalPlaces ?? 0) };
    });
    const policy = { wasteBasisPoints: parseDecimalUnits(waste, 2), minOffcutEdgeMm: parseDecimalUnits(offcut, 0), useRemnants: reuse };
    const input = mode === 'template'
      ? {
        mode, ...policy, supplies: usage, templateId,
        windows: (template.data?.windows ?? []).flatMap((window) => {
          const choice = templateChoice(window, choices);
          return choice.included ? [{ windowId: window.id, filmId: Number(choice.filmId), allowRotation: choice.allowRotation }] : [];
        }),
      }
      : mode === 'custom'
        ? {
          mode, ...policy, supplies: usage,
          windows: custom.map((item, index) => ({
            name: item.name.trim() || 'Glass pane ' + (index + 1), widthMm: parseDecimalUnits(item.width, 1),
            heightMm: parseDecimalUnits(item.height, 1), quantity: parseDecimalUnits(item.quantity, 0),
            allowanceMm: parseDecimalUnits(item.allowance, 0), filmId: Number(item.filmId), allowRotation: item.allowRotation,
          })),
        }
        : {
          mode, supplies: usage,
          film: actual.map((item) => {
            const [type, value] = item.source.split(':');
            const id = Number(value);
            return type === 'roll' ? { type, id, lengthMm: parseDecimalUnits(item.length, 3) } : { type, id };
          }),
        };

    const parsed = calculatorInputSchema.safeParse(input);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const row = issue?.path[1];
      setError((typeof row === 'number' ? 'Line ' + (row + 1) + '. ' : '') + (issue?.message ?? 'Check the calculation inputs.'));
      return;
    }

    setError('');
    setStale(false);
    estimate.mutate(parsed.data);
  }

  function changed() {
    setError('');
    if (estimate.data || estimate.isPending) setStale(true);
    if (estimate.isError) estimate.reset();
  }

  return (
    <div className="catalog-workspace calculator-workspace">
      <div className="page-heading">
        <div><h1>Material calculator</h1><p>Estimate film cuts and consumables, or price measured usage against stock.</p></div>
      </div>
      <nav className="calc-modes" aria-label="Calculation mode">
        {(Object.keys(modes) as Mode[]).map((item) => (
          <button className="button-secondary" aria-pressed={item === mode} key={item} onClick={() => {
            if (mode === item) return;
            setMode(item); setError(''); setStale(false); estimate.reset();
          }}>{modes[item]}</button>
        ))}
      </nav>
      {options.isPending && <p className="catalog-empty" role="status">Loading materials and available stock…</p>}
      {options.isError && <CatalogLoadError error={options.error} retry={() => void options.refetch()} />}
      {data && (
        <form className="calc-form" onSubmit={submit} onChange={changed}>
          <section className="card panel" aria-labelledby="calc-input-title">
            <div className="panel-heading"><h2 id="calc-input-title">{modes[mode]}</h2></div>
            {mode === 'template' && (
              <div className="calc-template">
                <div className="calc-template-picker">
                  <CatalogSearch label="Search vehicle templates" value={search} onChange={setSearch} />
                  <Field label="Saved template">
                    <select required value={templateId ?? ''} onChange={(event) => {
                      setTemplateId(event.target.value ? Number(event.target.value) : undefined);
                      setChoices({});
                    }}>
                      <option value="">Choose a template</option>
                      {missingOption && <option value={templateId}>{template.data ? optionLabel(template.data) : 'Selected template'}</option>}
                      {templateRows.map((item) => <option key={item.id} value={item.id}>{optionLabel(item)}</option>)}
                    </select>
                  </Field>
                </div>
                {templates.isError && <CatalogLoadError error={templates.error} retry={() => void templates.refetch()} />}
                {templates.data && templates.data.total > templates.data.items.length && <p className="calc-help">Refine the search to find more templates.</p>}
                {templateId !== undefined && template.isPending && <p role="status" className="calc-help">Loading saved measurements…</p>}
                {template.isError && <CatalogLoadError error={template.error} retry={() => void template.refetch()} />}
                {template.data && <SavedWindows windows={template.data.windows} choices={choices} films={data.films}
                  change={(id, choice) => setChoices((previous) => ({ ...previous, [id]: choice }))} />}
              </div>
            )}
            {mode !== 'actual' && !data.films.length && <p className="calc-help">Add a film in Materials or start from a <Link className="underline" to="/materials/tint-presets">tint preset</Link> before estimating.</p>}
            {mode === 'custom' && <>
              <p className="calc-help">Enter measured glass sizes for homes, buildings, boats, electric carts or any custom installation. Use the width and height of a rectangular blank for curved or irregular panes.</p>
              <CustomWindows rows={custom} films={data.films}
                add={() => { setCustom((rows) => [...rows, newCut()]); changed(); }}
                edit={(key, values) => setCustom((rows) => patchRows(rows, key, values))}
                remove={(key) => { setCustom((rows) => rows.filter((row) => row.key !== key)); changed(); }} />
            </>}
            {mode === 'actual' && (
              <>
                {!data.rolls.length && !data.remnants.length && <p className="calc-help">Receive film in Inventory to select a stock source.</p>}
                {(data.rolls.length > 0 || data.remnants.length > 0) && <ActualSources rows={actual} options={data}
                  add={() => { setActual((rows) => [...rows, newUsage()]); changed(); }}
                  edit={(key, values) => setActual((rows) => patchRows(rows, key, values))}
                  remove={(key) => { setActual((rows) => rows.filter((row) => row.key !== key)); changed(); }} />}
              </>
            )}
          </section>
          {mode !== 'actual' && (
            <section className="card panel" aria-labelledby="calc-options-title">
              <div className="panel-heading"><h2 id="calc-options-title">Cutting options</h2></div>
              <div className="catalog-fields calc-option-fields">
                <Field label="Waste buffer (%)">
                  <input value={waste} required inputMode="decimal" onChange={(event) => setWaste(event.target.value)} />
                </Field>
                <Field label="Minimum offcut edge (mm)">
                  <input value={offcut} required type="number" min={1} max={10000} onChange={(event) => setOffcut(event.target.value)} />
                </Field>
              </div>
              <Check label="Use available remnants first" value={reuse} change={setReuse} />
            </section>
          )}
          <section className="card panel" aria-labelledby="calc-supply-title">
            <div className="panel-heading"><h2 id="calc-supply-title">Consumables</h2></div>
            <Supplies rows={supplies} supplies={data.supplies}
              add={() => { setSupplies((rows) => [...rows, newSupply()]); changed(); }}
              edit={(key, values) => setSupplies((rows) => patchRows(rows, key, values))}
              remove={(key) => { setSupplies((rows) => rows.filter((row) => row.key !== key)); changed(); }} />
          </section>
          {(error || estimate.isError) && <p className="form-error" role="alert">{error || catalogError(estimate.error)}</p>}
          <div className="calc-submit">
            <button className="button-primary catalog-add" disabled={estimate.isPending}>
              <Calculator size={17} aria-hidden="true" /> {estimate.isPending ? 'Calculating…' : 'Calculate'}
            </button>
            <p className="calc-help">Inventory balances stay as recorded.</p>
          </div>
        </form>
      )}
      {estimate.data && <CalculatorResults result={estimate.data} stale={stale} />}
    </div>
  );
}
