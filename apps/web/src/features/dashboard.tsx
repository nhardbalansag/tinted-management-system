import { useQuery } from '@tanstack/react-query';
import { Archive, Banknote, CalendarDays, CircleDollarSign, HandCoins, Package, TrendingUp, Wallet } from 'lucide-react';
import { Link } from 'react-router';
import { businessDefaults } from '@tint/shared-types';
import { useFinancialReport } from './finance/finance-api.js';
import { currentReportRange, SalesChart } from './finance/report-chart.js';
import { getInventorySummary, summaryKey } from './inventory/inventory-api.js';
import { formatStockQuantity } from './inventory/inventory-controls.js';
import { formatPesos } from './materials/format.js';

export function Dashboard() {
  const report = useFinancialReport(currentReportRange());
  const data = report.data;
  const services = data?.profitability.services.toSorted((a, b) => b.profitCentavos - a.profitCentavos).slice(0, 5) ?? [];
  const metrics = [
    { name: 'Net sales', icon: CircleDollarSign, value: data?.operating.salesCentavos },
    { name: 'Material costs', icon: Package, value: data?.operating.materialCentavos },
    { name: 'Net operating profit', icon: TrendingUp, value: data?.operating.netCentavos },
    { name: 'Net cash movement', icon: Banknote, value: data?.cash.netCentavos },
    { name: 'Receivables', icon: HandCoins, value: data?.receivables.reduce((sum, row) => sum + row.dueCentavos, 0) },
    { name: 'Inventory value', icon: Wallet, value: data?.inventory.reduce((sum, row) => sum + row.valueCentavos, 0) },
  ];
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
        {metrics.map(({ name, icon: Icon, value }) => (
          <div className="card metric" key={name}>
            <span className="icon-tile"><Icon size={19} aria-hidden="true" /></span>
            <dt>{name}</dt>
            <dd>{value !== undefined ? formatPesos(value)
              : <><span aria-hidden="true">—</span><span className="sr-only">No data available</span></>}</dd>
          </div>
        ))}
      </dl>
      <div className="overview-grid">
        <section className="card panel" aria-labelledby="revenue-title">
          <div className="panel-heading">
            <h2 id="revenue-title">Revenue vs. direct costs</h2>
            <p>Month to date</p>
          </div>
          {report.isPending && <p className="report-chart-empty" role="status">Loading financial activity…</p>}
          {report.isError && <div className="report-chart-empty">
            <p role="alert">Financial data is unavailable.</p>
            <button className="button-secondary mt-3" onClick={() => void report.refetch()}>Try again</button>
          </div>}
          {data && <SalesChart sales={data.sales} period={data.range.period} />}
          <Link className="dashboard-inventory-link" to="/reports">View financial reports</Link>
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
      {services.length > 0 && <section className="card panel dashboard-service-panel" aria-labelledby="service-profit-title">
        <div className="panel-heading"><h2 id="service-profit-title">Service profitability</h2><p>Top services by job profit this month</p></div>
        <ul className="dashboard-alerts">{services.map((service) => <li key={service.key}>
          <strong>{service.label}</strong><span className="catalog-number">{formatPesos(service.profitCentavos)}</span>
        </li>)}</ul>
      </section>}
    </>
  );
}
