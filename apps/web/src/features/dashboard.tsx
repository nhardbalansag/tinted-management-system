import { Archive, BarChart3, CalendarDays, CircleDollarSign, Package, TrendingUp, Wallet } from 'lucide-react';
import { businessDefaults } from '@tint/shared-types';

const metrics = [
  { name: 'Total sales', icon: CircleDollarSign },
  { name: 'Material costs', icon: Package },
  { name: 'Net operating profit', icon: TrendingUp },
  { name: 'Inventory value', icon: Wallet },
];

export function Dashboard() {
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
            <dd><span aria-hidden="true">—</span><span className="sr-only">No data available</span></dd>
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
          <div className="inventory-placeholder">
            <div className="empty-content">
              <span className="icon-tile"><Archive size={21} aria-hidden="true" /></span>
              <strong>Inventory tracking is planned</strong>
              <p>Low-stock alerts will appear here once inventory is set up.</p>
            </div>
          </div>
        </section>
      </div>
    </>
  );
}
