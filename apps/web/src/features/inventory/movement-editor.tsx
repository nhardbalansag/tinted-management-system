import { useState } from 'react';
import type { FormEvent } from 'react';
import { parseDecimalUnits } from '@tint/calculation-engine';
import { movementLabels, outgoingReasons, stockDisplayUnits, units } from '@tint/shared-types';
import type { InventoryLot, InventoryMovement, InventoryRemnant, InventoryReverseInput, OutgoingReason, StockMovementInput } from '@tint/shared-types';
import { stockMovementSchema } from '@tint/validation';
import { CatalogDialog } from '../materials/catalog-controls.js';
import { inventoryError, useInventoryWrite } from './inventory-api.js';
import { formatStockQuantity, InventoryField, InventoryFormActions } from './inventory-controls.js';

type StockTarget = { lot: InventoryLot } | { remnant: InventoryRemnant };

export function MovementEditor({ target, close, saved }: { target: StockTarget; close: () => void; saved: () => void }) {
  const lot = 'lot' in target ? target.lot : null;
  const remnant = 'remnant' in target ? target.remnant : null;
  const [reason, setReason] = useState<OutgoingReason>(lot?.kind === 'equipment' ? 'damaged' : 'used');
  const [saveRemnant, setSaveRemnant] = useState(false);
  const [requestId] = useState(() => crypto.randomUUID());
  const [error, setError] = useState('');
  const mutation = useInventoryWrite<StockMovementInput>('movements', saved);
  const unit = lot ? units[stockDisplayUnits[lot.stockUnit]] : null;
  const filmUse = lot?.widthMm != null && reason === 'used';
  const reasons = (Object.keys(outgoingReasons) as OutgoingReason[]).filter((value) =>
    (value !== 'returned' || lot?.source === 'purchase') && (value !== 'used' || lot?.kind !== 'equipment'));

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending) return;
    const data = new FormData(event.currentTarget);
    const parsed = stockMovementSchema.safeParse({
      requestId, reason, lotId: lot?.id ?? null, remnantId: remnant?.id ?? null,
      quantityBase: unit ? parseDecimalUnits(String(data.get('quantity')), unit.decimalPlaces) : null,
      remnant: filmUse && saveRemnant ? {
        widthMm: parseDecimalUnits(String(data.get('width')), 3),
        lengthMm: parseDecimalUnits(String(data.get('length')), 3),
      } : null,
      note: data.get('note'),
    });
    if (!parsed.success) {
      setError('Enter a valid quantity, note, and dimensions for any remnant you’re saving.');
      return;
    }
    setError('');
    mutation.mutate(parsed.data);
  }

  return (
    <CatalogDialog title="Record stock movement" close={close} busy={mutation.isPending}>
      <p className="inventory-dialog-caption">
        {lot ? lot.materialName + ' · ' + (lot.widthMm === null ? 'Lot #' : 'Roll #') + lot.id
          + ' · ' + formatStockQuantity(lot.quantityBase - lot.reservedBase, lot.stockUnit) + ' available for movements'
          : remnant?.materialName + ' · Remnant #' + remnant?.id + ' · Whole piece'}
      </p>
      <form onSubmit={submit}>
        <div className="catalog-fields">
          <InventoryField label="Reason">
            <select value={reason} onChange={(event) => setReason(event.target.value as OutgoingReason)}>
              {reasons.map((value) => <option key={value} value={value}>{outgoingReasons[value]}</option>)}
            </select>
          </InventoryField>
          {unit && (
            <InventoryField label={'Quantity removed (' + unit.symbol + ')'}>
              <input name="quantity" inputMode="decimal" maxLength={16} required />
            </InventoryField>
          )}
          <InventoryField label="Movement note" wide>
            <textarea name="note" rows={2} maxLength={500} required />
          </InventoryField>
          {filmUse && (
            <label className="inventory-check catalog-field-wide">
              <input type="checkbox" checked={saveRemnant} onChange={(event) => setSaveRemnant(event.target.checked)} />
              Save a reusable remnant
            </label>
          )}
          {filmUse && saveRemnant && (
            <>
              <InventoryField label="Remnant width (m)"><input name="width" required inputMode="decimal" maxLength={10} /></InventoryField>
              <InventoryField label="Remnant length (m)"><input name="length" required inputMode="decimal" maxLength={10} /></InventoryField>
            </>
          )}
        </div>
        {(error || mutation.isError) && <p className="form-error" role="alert">{error || inventoryError(mutation.error)}</p>}
        <InventoryFormActions pending={mutation.isPending} cancel={close} action="Save movement" />
      </form>
    </CatalogDialog>
  );
}

export function ReversalEditor({ movement, close, saved }: { movement: InventoryMovement; close: () => void; saved: () => void }) {
  const [requestId] = useState(() => crypto.randomUUID());
  const mutation = useInventoryWrite<InventoryReverseInput>('reversals', saved);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!mutation.isPending) {
      mutation.mutate({ requestId, movementId: movement.id, note: String(new FormData(event.currentTarget).get('note')) });
    }
  }

  return (
    <CatalogDialog title="Reverse stock movement" close={close} busy={mutation.isPending}>
      <p className="inventory-dialog-caption">{movement.materialName} · {movementLabels[movement.kind]} #{movement.id}</p>
      <form onSubmit={submit}>
        <InventoryField label="Reason for reversal"><textarea name="note" rows={2} required maxLength={500} /></InventoryField>
        {mutation.isError && <p className="form-error" role="alert">{inventoryError(mutation.error)}</p>}
        <InventoryFormActions pending={mutation.isPending} cancel={close} action="Record reversal" />
      </form>
    </CatalogDialog>
  );
}
