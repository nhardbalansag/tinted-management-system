import { useQuery } from '@tanstack/react-query';
import { Boxes, Layers3, Plus, TriangleAlert, Wallet } from 'lucide-react';
import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { formatPesos } from '../materials/format.js';
import { getInventorySummary, inventoryError, summaryKey } from './inventory-api.js';
import { ReceiptEditor } from './receipt-editor.js';

export function InventoryLayout() {
  const [receiving, setReceiving] = useState(false);
  const [message, setMessage] = useState('');
  const summary = useQuery({
    queryKey: summaryKey,
    queryFn: ({ signal }) => getInventorySummary(signal),
    retry: false,
  });
  const data = summary.data;
  const metrics = [
    { label: 'Inventory value', value: data && formatPesos(data.valueCentavos), icon: Wallet },
    { label: 'Active film rolls', value: data?.activeRolls, icon: Boxes },
    { label: 'Reusable remnants', value: data?.activeRemnants, icon: Layers3 },
    { label: 'Low-stock materials', value: data?.lowCount, icon: TriangleAlert },
  ];

  return (
    <div className="catalog-workspace">
      <div className="page-heading">
        <div><h1>Inventory</h1><p>Receive purchases and track what remains in stock.</p></div>
        <button className="button-primary catalog-add" onClick={() => { setMessage(''); setReceiving(true); }}>
          <Plus size={17} aria-hidden="true" /> Record stock receipt
        </button>
      </div>
      <dl className="metric-grid inventory-metrics" aria-label="Inventory totals">
        {metrics.map(({ label, value, icon: Icon }) => (
          <div className="card metric" key={label}>
            <span className="icon-tile"><Icon size={18} aria-hidden="true" /></span>
            <dt>{label}</dt><dd>{value ?? '—'}</dd>
          </div>
        ))}
      </dl>
      {summary.isError && <div className="inventory-inline-error">
        <p className="form-error" role="alert">{inventoryError(summary.error)}</p>
        <button className="button-secondary" onClick={() => void summary.refetch()}>Retry totals</button>
      </div>}
      <nav className="catalog-tabs" aria-label="Inventory sections">
        <NavLink to="/inventory" end>Stock</NavLink>
        <NavLink to="/inventory/lots">Lots &amp; rolls</NavLink>
        <NavLink to="/inventory/remnants">Remnants</NavLink>
        <NavLink to="/inventory/receipts">Receipts</NavLink>
        <NavLink to="/inventory/movements">Movements</NavLink>
        <NavLink to="/inventory/reservations">Reservations</NavLink>
      </nav>
      {message && <p className="catalog-status inventory-feedback" role="status">{message}</p>}
      <Outlet />
      {receiving && <ReceiptEditor close={() => setReceiving(false)} saved={() => {
        setReceiving(false);
        setMessage('Stock receipt saved.');
      }} />}
    </div>
  );
}
