import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { jobStockName, materialKinds, movementLabels, receiptSources, reservationReleaseLabels } from '@tint/shared-types';
import type {
  InventoryLot, InventoryMovement, InventoryReceipt, InventoryRemnant, InventoryReservation, StockBalance, StockUnitCode,
} from '@tint/shared-types';
import { CatalogDialog, CatalogRows } from '../materials/catalog-controls.js';
import { formatArea, formatPesos } from '../materials/format.js';
import { getReceipt, inventoryError, inventoryKey } from './inventory-api.js';
import { formatMovementTime, formatStockChange, formatStockQuantity, InventoryTable } from './inventory-controls.js';
import { MovementEditor, ReversalEditor } from './movement-editor.js';

const availability = [
  { value: 'all', label: 'All records' },
  { value: 'active', label: 'In stock' },
  { value: 'finished', label: 'Out of stock' },
] as const;

function MaterialName({ name, code }: { name: string; code: string }) {
  return <>{name}<span className="catalog-cell-meta">{code}</span></>;
}

function changeQuantity(delta: number, unit: StockUnitCode) {
  return delta === 0 ? '—' : (delta < 0 ? '−' : '+') + formatStockQuantity(Math.abs(delta), unit);
}

export function StockView() {
  return (
    <InventoryTable<StockBalance> title="Stock by material" section="stock" searchLabel="Search material name or code"
      filters={[{ value: 'all', label: 'All materials' }, { value: 'low', label: 'Low stock' }]}
      name={(item) => <MaterialName name={item.name} code={item.code} />}
      columns={[
        { label: 'Type', render: (item) => materialKinds[item.kind] },
        { label: 'On hand', render: (item) => <span className="catalog-number">{formatStockQuantity(item.quantityBase, item.stockUnit)}</span> },
        { label: 'Reserved', render: (item) => <>
          {formatStockQuantity(item.reservedBase, item.stockUnit)}
          {item.reservedRemnants > 0 && <span className="catalog-cell-meta">{item.reservedRemnants} held remnants</span>}
        </> },
        { label: 'Threshold', render: (item) => item.threshold === null ? '—' : formatStockQuantity(item.threshold, item.stockUnit) },
        { label: 'Remnants', render: (item) => item.kind !== 'film' ? '—' : (
          <>{item.activeRemnants}{item.activeRemnants > 0 && <span className="catalog-cell-meta">{formatArea(item.remnantAreaMm2)}</span>}</>
        ) },
        { label: 'Value', render: (item) => <span className="catalog-number">{formatPesos(item.valueCentavos)}</span> },
        { label: 'Status', render: (item) => item.low ? <span className="stock-alert">Low stock</span> : (item.quantityBase > 0 ? 'In stock' : 'Out of stock') },
      ]} />
  );
}

export function LotsView() {
  const [target, setTarget] = useState<InventoryLot>();
  return (
    <>
      <InventoryTable<InventoryLot> title="Lots and rolls" section="lots" searchLabel="Search material, code, or lot number"
        filters={[...availability]} name={(item) => <MaterialName name={item.materialName} code={item.materialCode} />}
        columns={[
          { label: 'Lot or roll', render: (item) => <>
            {item.widthMm === null ? 'Lot #' : 'Roll #'}{item.id}
            {item.widthMm !== null && <span className="catalog-cell-meta">{formatStockQuantity(item.widthMm, 'mm')} wide</span>}
          </> },
          { label: 'Receipt', render: (item) => '#' + item.receiptId + ' · ' + item.receivedOn },
          { label: 'Remaining', render: (item) => <>
            {formatStockQuantity(item.quantityBase, item.stockUnit)}
            <span className="catalog-cell-meta">of {formatStockQuantity(item.originalQuantityBase, item.stockUnit)}</span>
          </> },
          { label: 'Reserved', render: (item) => formatStockQuantity(item.reservedBase, item.stockUnit) },
          { label: 'Value', render: (item) => <>
            {formatPesos(item.valueCentavos)}<span className="catalog-cell-meta">Original {formatPesos(item.originalCostCentavos)}</span>
          </> },
          { label: 'Actions', render: (item) => item.quantityBase > item.reservedBase
            ? <button className="button-secondary" aria-label={'Record movement for ' + (item.widthMm === null ? 'lot ' : 'roll ') + item.id} onClick={() => setTarget(item)}>Record movement</button>
            : '—' },
        ]} />
      {target && <MovementEditor target={{ lot: target }} close={() => setTarget(undefined)} saved={() => setTarget(undefined)} />}
    </>
  );
}

export function RemnantsView() {
  const [target, setTarget] = useState<InventoryRemnant>();
  return (
    <>
      <InventoryTable<InventoryRemnant> title="Remnants" section="remnants" searchLabel="Search material, code, or remnant number"
        filters={[...availability]} name={(item) => <MaterialName name={item.materialName} code={item.materialCode} />}
        columns={[
          { label: 'Remnant', render: (item) => <>#{item.id}<span className="catalog-cell-meta">From roll #{item.lotId}</span></> },
          { label: 'Dimensions', render: (item) => formatStockQuantity(item.widthMm, 'mm') + ' × ' + formatStockQuantity(item.lengthMm, 'mm') },
          { label: 'Area', render: (item) => formatArea(item.widthMm * item.lengthMm) },
          { label: 'Value', render: (item) => formatPesos(item.available ? item.costCentavos : 0) },
          { label: 'Actions', render: (item) => item.available && !item.reserved
            ? <button className="button-secondary" aria-label={'Record movement for remnant ' + item.id} onClick={() => setTarget(item)}>Record movement</button>
            : item.reserved ? 'Reserved' : 'Out of stock' },
        ]} />
      {target && <MovementEditor target={{ remnant: target }} close={() => setTarget(undefined)} saved={() => setTarget(undefined)} />}
    </>
  );
}

function ReceiptDetails({ receipt, close }: { receipt: InventoryReceipt; close: () => void }) {
  const query = useQuery({
    queryKey: [...inventoryKey, 'receipt', receipt.id],
    queryFn: ({ signal }) => getReceipt(receipt.id, signal),
    retry: false,
  });
  return (
    <CatalogDialog title={'Receipt #' + receipt.id} busy={false} close={close}>
      <p className="inventory-dialog-caption">{receiptSources[receipt.source]} · {receipt.receivedOn}{receipt.supplierName && ' · ' + receipt.supplierName}</p>
      {receipt.reference && <p>Reference {receipt.reference}</p>}
      {receipt.note && <p className="inventory-dialog-caption">{receipt.note}</p>}
      {query.isPending && <p role="status">Loading receipt lines…</p>}
      {query.isError && <div className="inventory-inline-error">
        <p role="alert">{inventoryError(query.error)}</p><button className="button-secondary" onClick={() => void query.refetch()}>Try again</button>
      </div>}
      {query.data && (
        <>
          <CatalogRows label="Receipt lines">
            <thead><tr><th scope="col">Material</th><th scope="col">Received</th><th scope="col">Cost</th></tr></thead>
            <tbody>{query.data.lines.map((line) => (
              <tr key={line.id}>
                <th scope="row"><MaterialName name={line.materialName} code={line.materialCode} /></th>
                <td>{line.widthMm === null ? formatStockQuantity(line.quantityBase, line.stockUnit)
                  : line.rollCount + ' × ' + formatStockQuantity(line.widthMm, 'mm') + ' wide × ' + formatStockQuantity(line.quantityBase, 'mm') + ' long'}</td>
                <td>{formatPesos(line.costCentavos)}</td>
              </tr>
            ))}</tbody>
          </CatalogRows>
          <p className="inventory-receipt-total">Receipt total <strong>{formatPesos(query.data.totalCentavos)}</strong></p>
        </>
      )}
    </CatalogDialog>
  );
}

export function ReceiptsView() {
  const [receipt, setReceipt] = useState<InventoryReceipt>();
  return (
    <>
      <InventoryTable<InventoryReceipt> title="Stock receipts" section="purchases" searchLabel="Search supplier, reference, or receipt number"
        name={(item) => <>#{item.id}<span className="catalog-cell-meta">{receiptSources[item.source]}</span></>}
        columns={[
          { label: 'Date received', render: (item) => item.receivedOn },
          { label: 'Supplier', render: (item) => item.supplierName || '—' },
          { label: 'Reference', render: (item) => item.reference || '—' },
          { label: 'Lines', render: (item) => item.lineCount },
          { label: 'Total', render: (item) => formatPesos(item.totalCentavos) },
          { label: 'Actions', render: (item) => <div className="finance-actions">
            <button className="button-secondary" aria-label={'View receipt ' + item.id} onClick={() => setReceipt(item)}>View receipt</button>
            {item.source === 'purchase' && <Link className="customer-link" aria-label={'Supplier payments for receipt ' + item.id}
              to={'/finances/purchases/' + item.id}>Supplier payments</Link>}
          </div> },
        ]} />
      {receipt && <ReceiptDetails receipt={receipt} close={() => setReceipt(undefined)} />}
    </>
  );
}

export function ReservationsView() {
  return (
    <InventoryTable<InventoryReservation> title="Stock reservations" section="reservations"
      searchLabel="Search material, job order, or quotation"
      filters={[{ value: 'all', label: 'All reservations' }, { value: 'active', label: 'Held' }, { value: 'finished', label: 'Released' }]}
      name={(item) => <>{item.materialName}<span className="catalog-cell-meta">{jobStockName(item.kind, item.stockId)}</span></>}
      columns={[
        { label: 'Job order', render: (item) => <Link className="customer-link" to={'/job-orders/' + item.jobId}>{item.jobNumber}</Link> },
        { label: 'Reserved quantity', render: (item) => formatStockQuantity(item.quantityBase, item.stockUnit) },
        { label: 'Reserved at', render: (item) => formatMovementTime(item.reservedAt) },
        { label: 'Used from hold', render: (item) => item.usedBase === null ? '—' : formatStockQuantity(item.usedBase, item.stockUnit) },
        { label: 'Status', render: (item) => item.releasedAt === null ? 'Held' : <>
          {item.releaseReason ? reservationReleaseLabels[item.releaseReason] : 'Released'}
          <span className="catalog-cell-meta">{formatMovementTime(item.releasedAt)}</span>
        </> },
      ]} />
  );
}

export function MovementsView() {
  const [movement, setMovement] = useState<InventoryMovement>();
  return (
    <>
      <InventoryTable<InventoryMovement> title="Stock movements" section="movements" searchLabel="Search material, code, or movement note"
        name={(item) => <MaterialName name={item.materialName} code={item.materialCode} />}
        columns={[
          { label: 'Movement', render: (item) => <>
            {movementLabels[item.kind]}
            <span className="catalog-cell-meta">
              #{item.id} · {item.remnantId === null ? 'Lot #' + item.lotId : 'Remnant #' + item.remnantId}
              {item.reversed && ' · Reversed'}{item.reversalOfId !== null && ' · Reverses #' + item.reversalOfId}
            </span>
          </> },
          { label: 'When', render: (item) => formatMovementTime(item.createdAt) },
          { label: 'Quantity change', render: (item) => changeQuantity(item.quantityDelta, item.stockUnit) },
          { label: 'Value change', render: (item) => <span className="catalog-number">{formatStockChange(item.valueDeltaCentavos)}</span> },
          { label: 'Note', render: (item) => item.jobId
            ? <Link className="customer-link" to={'/job-orders/' + item.jobId}>{item.note || 'Open job order'}</Link> : item.note || '—' },
          { label: 'Actions', render: (item) => !item.jobId && !item.reversed && item.kind !== 'reversal' && item.kind !== 'remnantAdded'
            ? <button className="button-secondary" aria-label={'Reverse movement ' + item.id} onClick={() => setMovement(item)}>Reverse</button>
            : '—' },
        ]} />
      {movement && <ReversalEditor movement={movement} close={() => setMovement(undefined)} saved={() => setMovement(undefined)} />}
    </>
  );
}
