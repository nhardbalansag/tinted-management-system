import { useQuery } from '@tanstack/react-query';
import { Boxes } from 'lucide-react';
import { useState } from 'react';
import type { ReactNode } from 'react';
import { decimalUnitInput } from '@tint/calculation-engine';
import { businessDefaults, stockDisplayUnits, units } from '@tint/shared-types';
import type { StockUnitCode } from '@tint/shared-types';
import { CatalogPager, CatalogRows, CatalogSearch } from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { inventoryError, inventoryKey, listInventory } from './inventory-api.js';
import type { InventoryFilter, InventorySection } from './inventory-api.js';

const timestamp = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: businessDefaults.timezone,
});

export const formatMovementTime = (value: number) => timestamp.format(value);

export function formatStockQuantity(base: number, stockUnit: StockUnitCode) {
  const unit = units[stockDisplayUnits[stockUnit]];
  return decimalUnitInput(base, unit.decimalPlaces) + ' ' + unit.symbol;
}

export function formatStockChange(value: number) {
  return (value < 0 ? '−' : value > 0 ? '+' : '') + formatPesos(Math.abs(value));
}

interface TableColumn<T> {
  label: string;
  render: (item: T) => ReactNode;
}

export function InventoryTable<T extends {id: number}>({ title, section, searchLabel, name, columns, filters }: {
  title: string;
  section: InventorySection;
  searchLabel: string;
  name: (item: T) => ReactNode;
  columns: TableColumn<T>[];
  filters?: { value: InventoryFilter; label: string }[];
}) {
  const [q, search] = useState('');
  const [page, setPage] = useState(1);
  const [filter, setFilter] = useState<InventoryFilter>('all');
  const term = q.trim();
  const query = useQuery({
    queryKey: [...inventoryKey, section, page, term, filter],
    queryFn: ({ signal }) => listInventory<T>(section, page, term, filter, signal),
    retry: false,
  });

  return (
    <section className="card catalog-card" aria-labelledby="inventory-section-title">
      <div className="catalog-toolbar"><h2 id="inventory-section-title">{title}</h2></div>
      <div className="catalog-filters">
        <CatalogSearch value={q} label={searchLabel} onChange={(value) => { search(value); setPage(1); }} />
        {filters && (
          <label className="catalog-filter">
            <span className="sr-only">Filter {title.toLowerCase()}</span>
            <select value={filter} onChange={(event) => {
              setFilter(event.target.value as InventoryFilter);
              setPage(1);
            }}>
              {filters.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </label>
        )}
      </div>
      {query.isPending && <p className="catalog-empty" role="status">Loading {title.toLowerCase()}…</p>}
      {query.isError && (
        <div className="catalog-empty"><p role="alert">{inventoryError(query.error)}</p>
          <button className="button-secondary" onClick={() => void query.refetch()}>Try again</button></div>
      )}
      {query.data && (
        <>
          {query.data.items.length ? (
            <CatalogRows label={title}>
              <thead><tr>
                <th scope="col">{section === 'purchases' ? 'Receipt' : 'Material'}</th>
                {columns.map(({ label }) => <th key={label} scope="col">{label}</th>)}
              </tr></thead>
              <tbody>{query.data.items.map((item) => (
                <tr key={item.id}>
                  <th scope="row">{name(item)}</th>
                  {columns.map(({ label, render }) => <td key={label}>{render(item)}</td>)}
                </tr>
              ))}</tbody>
            </CatalogRows>
          ) : (
            <div className="catalog-empty">
              <span className="icon-tile"><Boxes size={19} aria-hidden="true" /></span>
              <strong>{term || filter !== 'all' ? 'No matching records' : 'No ' + title.toLowerCase() + ' yet'}</strong>
            </div>
          )}
          <CatalogPager data={query.data} onChange={setPage} />
        </>
      )}
    </section>
  );
}

export function InventoryField({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  return <label className={'catalog-field' + (wide ? ' catalog-field-wide' : '')}><span>{label}</span>{children}</label>;
}

export function InventoryFormActions({ pending, cancel, action }: { pending: boolean; cancel: () => void; action: string }) {
  return (
    <div className="catalog-dialog-actions">
      <button type="button" className="button-secondary" disabled={pending} onClick={cancel}>Cancel</button>
      <button className="button-primary" disabled={pending}>{pending ? 'Saving…' : action}</button>
    </div>
  );
}
