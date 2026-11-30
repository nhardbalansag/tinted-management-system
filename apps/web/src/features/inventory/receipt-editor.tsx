import { useQuery } from '@tanstack/react-query';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { decimalUnitInput, parseDecimalUnits } from '@tint/calculation-engine';
import { businessDefaults, receiptSources, stockDisplayUnits, units } from '@tint/shared-types';
import type { ReceiptInput, ReceiptSource } from '@tint/shared-types';
import { receiptInputSchema } from '@tint/validation';
import { CatalogDialog } from '../materials/catalog-controls.js';
import { getInventoryOptions, inventoryError, inventoryKey, useInventoryWrite } from './inventory-api.js';
import { InventoryField, InventoryFormActions } from './inventory-controls.js';

interface DraftLine {
  key: string;
  materialId: string;
  quantity: string;
  rollCount: string;
  width: string;
  cost: string;
}

function blankLine(): DraftLine {
  return { key: crypto.randomUUID(), materialId: '', quantity: '', rollCount: '1', width: '', cost: '' };
}

const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: businessDefaults.timezone, dateStyle: 'short' });

export function ReceiptEditor({ close, saved }: { close: () => void; saved: () => void }) {
  const [lines, setLines] = useState(() => [blankLine()]);
  const [requestId] = useState(() => crypto.randomUUID());
  const [source, setSource] = useState<ReceiptSource>('purchase');
  const [error, setError] = useState('');
  const options = useQuery({
    queryKey: [...inventoryKey, 'options'],
    queryFn: ({ signal }) => getInventoryOptions(signal),
    retry: false,
  });
  const save = useInventoryWrite<ReceiptInput>('purchases', saved);
  const materialFor = (id: string) => options.data?.materials.find((material) => material.id === Number(id));

  function update(key: string, values: Partial<Omit<DraftLine, 'key'>>) {
    setLines((previous) => previous.map((line) => line.key === key ? { ...line, ...values } : line));
  }

  function chooseMaterial(key: string, materialId: string) {
    const material = materialFor(materialId);
    const unit = material ? units[stockDisplayUnits[material.stockUnit]] : undefined;
    update(key, {
      materialId, rollCount: '1', cost: '',
      quantity: material && unit ? decimalUnitInput(material.purchaseQuantityBase, unit.decimalPlaces) : '',
      width: decimalUnitInput(material?.rollWidthMm ?? null, 3),
    });
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const data = new FormData(event.currentTarget);
    const parsed = receiptInputSchema.safeParse({
      requestId,
      source,
      supplierId: source === 'purchase' && data.get('supplier') ? Number(data.get('supplier')) : null,
      receivedOn: data.get('date'),
      reference: data.get('reference'),
      note: data.get('note'),
      lines: lines.map((line) => {
        const material = materialFor(line.materialId);
        const film = material?.kind === 'film';
        const unit = material ? units[stockDisplayUnits[material.stockUnit]] : undefined;
        return {
          materialId: Number(line.materialId),
          quantityBase: parseDecimalUnits(line.quantity, unit?.decimalPlaces ?? 0),
          rollCount: film ? parseDecimalUnits(line.rollCount, 0) : 1,
          widthMm: film ? parseDecimalUnits(line.width, 3) : null,
          costCentavos: parseDecimalUnits(line.cost, 2),
        };
      }),
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const line = issue?.path[1];
      setError(typeof line === 'number'
        ? 'Check the material, quantity, dimensions and total cost on line ' + (line + 1) + '.'
        : (issue?.message ?? 'Check the receipt details.'));
      return;
    }
    setError('');
    save.mutate(parsed.data);
  }

  return (
    <CatalogDialog title="Record stock receipt" close={close} busy={save.isPending}>
      {options.isPending && <p role="status">Loading materials and suppliers…</p>}
      {options.isError && <div className="inventory-inline-error">
        <p role="alert">{inventoryError(options.error)}</p>
        <button className="button-secondary" onClick={() => void options.refetch()}>Try again</button>
      </div>}
      {options.data?.materials.length === 0 && <p>Add a material to your catalog before receiving stock.</p>}
      {options.data && options.data.materials.length > 0 && (
        <form onSubmit={submit}>
          <div className="catalog-fields">
            <InventoryField label="Receipt type">
              <select value={source} onChange={(event) => setSource(event.target.value as ReceiptSource)}>
                {Object.entries(receiptSources).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
              </select>
            </InventoryField>
            <InventoryField label="Date received">
              <input name="date" type="date" required defaultValue={businessDate.format()} />
            </InventoryField>
            {source === 'purchase' && (
              <InventoryField label="Supplier">
                <select name="supplier" defaultValue="">
                  <option value="">No supplier selected</option>
                  {options.data.suppliers.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </InventoryField>
            )}
            <InventoryField label="Reference">
              <input name="reference" maxLength={120} />
            </InventoryField>
            <InventoryField label="Note" wide>
              <textarea name="note" rows={2} required={source !== 'purchase'} maxLength={500} />
            </InventoryField>
          </div>
          {lines.map((line, index) => {
            const material = materialFor(line.materialId);
            const film = material?.kind === 'film';
            const unit = material ? units[stockDisplayUnits[material.stockUnit]] : undefined;
            return (
              <fieldset className="inventory-receipt-line" key={line.key}>
                <legend>Line {index + 1}</legend>
                {lines.length > 1 && (
                  <button type="button" className="icon-button" aria-label={'Remove line ' + (index + 1)}
                    onClick={() => setLines((items) => items.filter(({ key }) => key !== line.key))}>
                    <X size={17} aria-hidden="true" />
                  </button>
                )}
                <div className="catalog-fields">
                  <InventoryField label="Material" wide>
                    <select required value={line.materialId} onChange={(event) => chooseMaterial(line.key, event.target.value)}>
                      <option value="">Choose a material</option>
                      {options.data.materials.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
                    </select>
                  </InventoryField>
                  {film && (
                    <>
                      <InventoryField label="Roll count">
                        <input required inputMode="numeric" maxLength={3} value={line.rollCount}
                          onChange={(event) => update(line.key, { rollCount: event.target.value })} />
                      </InventoryField>
                      <InventoryField label="Width per roll (m)">
                        <input required inputMode="decimal" maxLength={10} value={line.width}
                          onChange={(event) => update(line.key, { width: event.target.value })} />
                      </InventoryField>
                    </>
                  )}
                  {material && (
                    <>
                      <InventoryField label={film ? 'Length per roll (m)' : 'Quantity received (' + unit?.symbol + ')'}>
                        <input required inputMode="decimal" maxLength={16} value={line.quantity}
                          onChange={(event) => update(line.key, { quantity: event.target.value })} />
                      </InventoryField>
                      <InventoryField label="Line total cost (₱)">
                        <input required inputMode="decimal" maxLength={16} value={line.cost}
                          onChange={(event) => update(line.key, { cost: event.target.value })} />
                      </InventoryField>
                    </>
                  )}
                </div>
              </fieldset>
            );
          })}
          <button type="button" className="button-secondary" disabled={lines.length === 25}
            onClick={() => setLines((items) => [...items, blankLine()])}><Plus size={16} aria-hidden="true" /> Add line</button>
          {(error || save.isError) && <p className="form-error" role="alert">{error || inventoryError(save.error)}</p>}
          <InventoryFormActions pending={save.isPending} cancel={close} action="Save receipt" />
        </form>
      )}
    </CatalogDialog>
  );
}
