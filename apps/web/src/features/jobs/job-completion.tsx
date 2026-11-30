import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { parseDecimalUnits } from '@tint/calculation-engine';
import { jobStockName, stockDisplayUnits, units } from '@tint/shared-types';
import type { JobCompletionInput, JobDetail, JobStockOption, JobUsageInput } from '@tint/shared-types';
import { jobCompletionSchema } from '@tint/validation';
import { Check, Field } from '../calculator/calculator-inputs.js';
import { formatStockQuantity, InventoryFormActions } from '../inventory/inventory-controls.js';
import { CatalogDialog, CatalogLoadError, catalogError } from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { useJobAction, useJobStock } from './job-api.js';

interface UsageDraft {
  key: string;
  source: string;
  amount: string;
  saveOffcut: boolean;
  offcutWidth: string;
  offcutLength: string;
}

const blankUsage = (source = ''): UsageDraft => ({
  key: crypto.randomUUID(), source, amount: '', saveOffcut: false, offcutWidth: '', offcutLength: '',
});

function toUsage(draft: UsageDraft, target: JobStockOption | undefined): JobUsageInput | undefined {
  if (!target) return undefined;
  if (target.kind === 'remnant') return { kind: 'remnant', id: target.id };
  const quantityBase = parseDecimalUnits(draft.amount, units[stockDisplayUnits[target.stockUnit]].decimalPlaces);
  if (quantityBase === null || quantityBase <= 0) return undefined;
  if (target.kind === 'supply') return { kind: 'supply', id: target.id, quantityBase };
  const widthMm = parseDecimalUnits(draft.offcutWidth, 0);
  const lengthMm = parseDecimalUnits(draft.offcutLength, 0);
  if (draft.saveOffcut && (!widthMm || !lengthMm)) return undefined;
  return { kind: 'roll', id: target.id, quantityBase, offcut: draft.saveOffcut && widthMm && lengthMm ? { widthMm, lengthMm } : null };
}

function CompletionForm({ job, stock, pending, error, close, save, requestId }: {
  job: JobDetail; stock: JobStockOption[]; pending: boolean; error: unknown; close: () => void;
  save: (body: JobCompletionInput) => void; requestId: string;
}) {
  const [rows, setRows] = useState(() => job.reservations.filter((row) => row.releasedAt === null)
    .map(({ kind, stockId }) => blankUsage(kind + ':' + stockId)));
  const [validation, setValidation] = useState('');
  const stockByKey = new Map(stock.map((item) => [item.kind + ':' + item.id, item]));

  function changeRow(key: string, update: Partial<UsageDraft>) {
    setRows((items) => items.map((item) => item.key === key ? { ...item, ...update } : item));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    const actual = rows.map((row) => toUsage(row, stockByKey.get(row.source)));
    if (actual.some((row) => row === undefined)) {
      setValidation('Check the stock sources and measured quantities, or remove any unused line.');
      return;
    }
    const payload = jobCompletionSchema.safeParse({
      requestId, revision: job.revision, usage: actual,
      labor: job.services.map((service) => ({
        serviceId: service.id, minutes: service.hourlyCentavos === null ? 0 : parseDecimalUnits(String(data.get('labor-' + service.id)), 0),
      })),
      note: String(data.get('note') ?? ''),
    });
    if (!payload.success) {
      setValidation(payload.error.issues[0]?.message ?? 'Check the actual usage and labor.');
      return;
    }
    setValidation('');
    save(payload.data);
  }

  return (
    <form onSubmit={submit}>
      <p className="job-hint">Enter the material and labor actually used. Remove any unused stock line.</p>
      <div className="job-usage-editor">
        {rows.map((row, index) => {
          const target = stockByKey.get(row.source);
          const quantityUnit = target ? units[stockDisplayUnits[target.stockUnit]] : null;
          return (
            <fieldset className="calc-row catalog-fields" key={row.key}>
              <legend>Stock use {index + 1}</legend>
              <Field label="Stock source" wide>
                <select required value={row.source} onChange={(event) => changeRow(row.key, {
                  source: event.target.value, amount: '', saveOffcut: false, offcutWidth: '', offcutLength: '',
                })}>
                  <option value="">Choose stock</option>
                  {!target && row.source && <option value={row.source}>Previously reserved stock is unavailable</option>}
                  {stock.map((item) => {
                    const key = item.kind + ':' + item.id;
                    return <option key={key} value={key} disabled={rows.some((other) => other.key !== row.key && other.source === key)}>
                      {item.materialName} · {jobStockName(item.kind, item.id)} · {item.kind === 'remnant'
                        ? item.widthMm + ' × ' + item.lengthMm + ' mm' : formatStockQuantity(item.availableBase, item.stockUnit) + ' available'}
                    </option>;
                  })}
                </select>
              </Field>
              {target && target.kind !== 'remnant' && quantityUnit && (
                <Field label={'Measured quantity (' + quantityUnit.symbol + ')'}>
                  <input required inputMode="decimal" maxLength={16} value={row.amount}
                    onChange={(event) => changeRow(row.key, { amount: event.target.value })} />
                </Field>
              )}
              {target?.kind === 'remnant' && <p className="job-hint">Used as a whole piece.</p>}
              {target?.kind === 'roll' && <Check label="Save a reusable offcut" value={row.saveOffcut}
                change={(saveOffcut) => changeRow(row.key, { saveOffcut })} />}
              {target?.kind === 'roll' && row.saveOffcut && <>
                <Field label="Offcut width (mm)"><input required inputMode="numeric" value={row.offcutWidth}
                  onChange={(event) => changeRow(row.key, { offcutWidth: event.target.value })} /></Field>
                <Field label="Offcut length (mm)"><input required inputMode="numeric" value={row.offcutLength}
                  onChange={(event) => changeRow(row.key, { offcutLength: event.target.value })} /></Field>
              </>}
              <button className="button-secondary" type="button" aria-label={'Remove stock use ' + (index + 1)}
                onClick={() => setRows((items) => items.filter((item) => item.key !== row.key))}><X size={16} aria-hidden="true" />Remove</button>
            </fieldset>
          );
        })}
        <button className="button-secondary" type="button" disabled={rows.length >= 600 || stock.length === 0}
          onClick={() => setRows((items) => [...items, blankUsage()])}><Plus size={16} aria-hidden="true" /> Add stock use</button>
      </div>
      <fieldset className="job-labor-fields">
        <legend>Actual labor</legend>
        <div className="catalog-fields">
          {job.services.map((service) => (
            <div key={service.id}>
              <Field label={service.name + ' minutes'}>
                <input name={'labor-' + service.id} type="number" min={0} max={6000} required
                  disabled={service.hourlyCentavos === null} defaultValue={service.hourlyCentavos === null ? 0 : ''} />
              </Field>
              <p className="job-hint">{service.estimatedMinutes} min estimated{service.hourlyCentavos === null
                ? ' · No labor rate' : ' · ' + formatPesos(service.hourlyCentavos) + ' per hour'}</p>
            </div>
          ))}
        </div>
      </fieldset>
      <Field label="Completion notes"><textarea name="note" rows={2} maxLength={500} /></Field>
      {validation && <p className="form-error" role="alert">{validation}</p>}
      {error != null && <p className="form-error" role="alert">{catalogError(error)}</p>}
      <InventoryFormActions pending={pending} cancel={close} action="Post completion" />
    </form>
  );
}

export function CompletionDialog({ job, close }: { job: JobDetail; close: () => void }) {
  const [initial] = useState(job);
  const [requestId] = useState(() => crypto.randomUUID());
  const stock = useJobStock(initial.id);
  const action = useJobAction(initial.id, close);
  return (
    <CatalogDialog title="Complete job order" close={close} busy={action.isPending}>
      {stock.isPending && <p role="status">Loading available stock…</p>}
      {stock.isError && <CatalogLoadError error={stock.error} retry={() => void stock.refetch()} />}
      {stock.data && <CompletionForm job={initial} stock={stock.data} close={close} pending={action.isPending} error={action.error}
        requestId={requestId} save={(input) => action.mutate({ action: 'complete', input }, {
          onError: () => { void stock.refetch(); },
        })} />}
    </CatalogDialog>
  );
}
