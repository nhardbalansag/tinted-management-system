import { useQuery } from '@tanstack/react-query';
import { Archive, BarChart3, CalendarDays, CircleDollarSign, Package, TrendingUp, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { businessDefaults } from '@tint/shared-types';
import { getInventorySummary, summaryKey } from './inventory/inventory-api.js';
import { formatStockQuantity } from './inventory/inventory-controls.js';
import { formatPesos } from './materials/format.js';

const metrics = [
  { name: 'Total sales', icon: CircleDollarSign },
  { name: 'Material costs', icon: Package },
  { name: 'Net operating profit', icon: TrendingUp },
  { name: 'Inventory value', icon: Wallet },
];

export function Dashboard() {
  const inventory = useQuery({ queryKey: summaryKey, queryFn: ({ signal }) => getInventorySummary(signal), retry: false });
  const month = new Intl.DateTimeFormat('en-PH', {
    month: 'long', year: 'numeric', timeZone: businessDefaults.timezone,
  }).format();

  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Business overview</h1>
          <p>Track your shop’s sales, costs, and inventory.</p>
        </div>
        <span className="period"><CalendarDays size={16} aria-hidden="true" />{month}</span>
      </div>
      <dl className="metric-grid" aria-label="Financial indicators">
        {metrics.map(({ name, icon: Icon }) => (
          <div className="card metric" key={name}>
            <span className="icon-tile"><Icon size={19} aria-hidden="true" /></span>
            <dt>{name}</dt>
            <dd>{name === 'Inventory value' && inventory.data ? formatPesos(inventory.data.valueCentavos)
              : <><span aria-hidden="true">—</span><span className="sr-only">No data available</span></>}</dd>
          </div>
        ))}
      </dl>
      <div className="overview-grid">
        <section className="card panel" aria-labelledby="revenue-title">
          <div className="panel-heading">
            <h2 id="revenue-title">Revenue vs. direct costs</h2>
            <p>Monthly performance</p>
          </div>
          <div className="chart-placeholder">
            <div className="empty-content">
              <span className="icon-tile"><BarChart3 size={21} aria-hidden="true" /></span>
              <strong>No financial records yet</strong>
              <p>Sales and direct costs will appear here when reporting is available.</p>
            </div>
          </div>
        </section>
        <section className="card panel" aria-labelledby="inventory-title">
          <div className="panel-heading">
            <h2 id="inventory-title">Inventory alerts</h2>
            <p>Materials that need attention</p>
          </div>
          {inventory.data?.alerts.length ? (
            <ul className="dashboard-alerts">
              {inventory.data.alerts.map((item) => (
                <li key={item.id}>
                  <span><strong>{item.name}</strong><span className="catalog-cell-meta">{item.code}</span></span>
                  <span className="stock-alert">{formatStockQuantity(item.quantityBase, item.stockUnit)} remaining</span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="inventory-placeholder">
              <div className="empty-content">
                <span className="icon-tile"><Archive size={21} aria-hidden="true" /></span>
                <strong>{inventory.isPending ? 'Loading stock alerts…'
                  : inventory.isError ? 'Inventory data is unavailable' : 'No low-stock alerts'}</strong>
                {inventory.isError && <button className="button-secondary mt-3" onClick={() => void inventory.refetch()}>Try again</button>}
              </div>
            </div>
          )}
          <Link className="dashboard-inventory-link" to="/inventory">View inventory</Link>
        </section>
      </div>
    </>
  );
}
