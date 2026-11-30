import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { Link } from 'react-router';
import { reportPeriods } from '@tint/shared-types';
import type { FinancialReport, ProfitabilityRow, ReportPeriod, ReportRange } from '@tint/shared-types';
import { reportQuerySchema } from '@tint/validation';
import { Field } from '../calculator/calculator-inputs.js';
import { formatStockQuantity } from '../inventory/inventory-controls.js';
import { CatalogLoadError, CatalogRows } from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { useFinancialReport } from './finance-api.js';
import { FinanceMetrics, formatCashDate, formValue } from './finance-controls.js';
import { currentReportRange, SalesChart } from './report-chart.js';

const periodLabels: Record<ReportPeriod, string> = { day: 'Daily', week: 'Weekly', month: 'Monthly', year: 'Annual' };
const sections = ['Overview', 'Profitability', 'Inventory', 'Expenses', 'Receivables', 'Quotations'] as const;
const approvalRate = new Intl.NumberFormat('en-PH', { style: 'percent', maximumFractionDigits: 2 });

type Section = typeof sections[number];
type Column<T> = { label: string; view: (row: T) => ReactNode };

function MoneyRow({ title, description, entries }: {
  title: string; description: string; entries: { label: string; value: number }[];
}) {
  return <section className="card catalog-card report-panel" aria-label={title}>
    <div className="catalog-toolbar"><div><h2>{title}</h2><p>{description}</p></div></div>
    <div className="report-panel-body"><FinanceMetrics label={title + ' totals'} entries={entries} /></div>
  </section>;
}

function ReportRows<T>({ title, description, rows, identify, columns, empty }: {
  title: string; description?: string; rows: T[]; identify: (row: T) => string | number; columns: Column<T>[]; empty: string;
}) {
  return <section className="card catalog-card report-panel" aria-label={title}>
    <div className="catalog-toolbar"><div><h2>{title}</h2>{description && <p>{description}</p>}</div></div>
    {rows.length ? <CatalogRows label={title}>
      <thead><tr>{columns.map(({ label }) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody>{rows.map((row) => <tr key={identify(row)}>
        {columns.map(({ label, view }, index) => index === 0
          ? <th scope="row" key={label}>{view(row)}</th> : <td key={label}>{view(row)}</td>)}
      </tr>)}</tbody>
    </CatalogRows> : <p className="catalog-empty">{empty}</p>}
  </section>;
}

function Overview({ data }: { data: FinancialReport }) {
  const { operating, cash, sales, range } = data;
  return <>
    <MoneyRow title="Profit and loss" description="Sales and direct costs post at job completion. Paid operating expenses use their payment dates. Damage and wastage post with stock movements." entries={[
      { label: 'Net sales', value: operating.salesCentavos },
      { label: 'Materials used on jobs', value: operating.materialCentavos },
      { label: 'Direct labor', value: operating.laborCentavos },
      { label: 'Gross profit', value: operating.grossCentavos },
      { label: 'Net operating expenses', value: operating.expensesCentavos },
      { label: 'Inventory losses', value: operating.lossesCentavos },
      { label: 'Net operating profit', value: operating.netCentavos },
    ]} />
    <section className="card catalog-card report-panel" aria-label="Sales chart">
      <div className="catalog-toolbar"><div><h2>Sales and direct costs</h2><p>Job reversals reduce totals on the day they post.</p></div></div>
      <div className="report-panel-body"><SalesChart period={range.period} sales={sales} /></div>
    </section>
    <ReportRows title={periodLabels[range.period] + ' sales'} empty="No sales activity in this date range." rows={sales} identify={(row) => row.date} columns={[
      { label: range.period === 'day' ? 'Date' : 'Period starting', view: (row) => formatCashDate(row.date) },
      { label: 'Completed jobs', view: (row) => row.completed },
      { label: 'Reversed jobs', view: (row) => row.reversed },
      { label: 'Net sales', view: (row) => formatPesos(row.salesCentavos) },
      { label: 'Direct costs', view: (row) => formatPesos(row.directCostCentavos) },
    ]} />
    <MoneyRow title="Recorded cash flow" description="Cash flow follows the transaction dates entered in Finances and Supplier payments." entries={[
      { label: 'Customer receipts', value: cash.receivedCentavos }, { label: 'Customer refunds', value: cash.refundedCentavos },
      { label: 'Supplier payments', value: cash.supplierPaidCentavos }, { label: 'Supplier refunds', value: cash.supplierRefundedCentavos },
      { label: 'Operating expenses', value: cash.expenseCentavos }, { label: 'Expense reversals', value: cash.reversedExpenseCentavos },
      { label: 'Net cash movement', value: cash.netCentavos },
    ]} />
  </>;
}

const profitabilityColumns: Column<ProfitabilityRow>[] = [
  { label: 'Group', view: (row) => row.label },
  { label: 'Net sales', view: (row) => formatPesos(row.salesCentavos) },
  { label: 'Job costs', view: (row) => formatPesos(row.costCentavos) },
  { label: 'Job profit', view: (row) => formatPesos(row.profitCentavos) },
];

function Profitability({ data }: { data: FinancialReport['profitability'] }) {
  const groups = [
    { title: 'Service packages', rows: data.services, description: 'Actual material cost is allocated using quoted material cost, then quoted price if needed. Job costs include quoted equipment, overhead and additional allocations.' },
    { title: 'Vehicle body categories', rows: data.vehicleBodies, description: 'Body categories come from the approved quotation. Older quotations without a saved body category appear as Unclassified.' },
    { title: 'Vehicle models', rows: data.vehicleModels },
    { title: 'Film materials', rows: data.films, description: 'Film costs use actual stock usage after saved offcuts. For jobs with multiple films, sales and other job costs are allocated in proportion to each film’s cost.' },
  ];
  return <>{groups.map(({ title, rows, description }) => <ReportRows key={title} title={title} description={description}
    rows={rows} identify={(row) => row.key} columns={profitabilityColumns} empty="No job activity in this date range." />)}</>;
}

function InventoryReport({ data }: { data: FinancialReport }) {
  const { inventory, range } = data;
  return <>
    <MoneyRow title="Inventory totals" description={'Valuation through ' + formatCashDate(range.to) + '. Purchase and usage values follow the date stock is posted.'} entries={[
      { label: 'Closing stock value', value: inventory.reduce((sum, row) => sum + row.valueCentavos, 0) },
      { label: 'Stock received from suppliers', value: inventory.reduce((sum, row) => sum + row.purchasedCentavos, 0) },
      { label: 'Net material usage', value: inventory.reduce((sum, row) => sum + row.usedCentavos, 0) },
      { label: 'Damage', value: inventory.reduce((sum, row) => sum + row.damagedCentavos, 0) },
      { label: 'Wastage', value: inventory.reduce((sum, row) => sum + row.wasteCentavos, 0) },
    ]} />
    <ReportRows title="Inventory by material" empty="No posted stock through this date." rows={inventory} identify={(row) => row.id} columns={[
      { label: 'Material', view: (row) => row.label },
      { label: 'Closing stock', view: (row) => formatStockQuantity(row.quantityBase, row.unit) },
      { label: 'Remnants', view: (row) => row.remnantCount },
      { label: 'Closing value', view: (row) => formatPesos(row.valueCentavos) },
      { label: 'Purchased', view: (row) => formatPesos(row.purchasedCentavos) },
      { label: 'Used', view: (row) => formatPesos(row.usedCentavos) },
      { label: 'Damaged', view: (row) => formatPesos(row.damagedCentavos) },
      { label: 'Wasted', view: (row) => formatPesos(row.wasteCentavos) },
    ]} />
  </>;
}

function ReportSection({ data, section }: { data: FinancialReport; section: Section }) {
  switch (section) {
    case 'Overview': return <Overview data={data} />;
    case 'Profitability': return <Profitability data={data.profitability} />;
    case 'Inventory': return <InventoryReport data={data} />;
    case 'Expenses': return <ReportRows title="Operating expenses by category" description="Payments and reversals follow their recorded transaction dates."
      rows={data.expenses} identify={(row) => row.id} empty="No operating expense activity in this date range." columns={[
        { label: 'Category', view: (row) => row.label }, { label: 'Paid', view: (row) => formatPesos(row.paidCentavos) },
        { label: 'Reversed', view: (row) => formatPesos(row.reversedCentavos) }, { label: 'Net expense', view: (row) => formatPesos(row.netCentavos) },
      ]} />;
    case 'Receivables': return <>
      <FinanceMetrics label="Receivables total" entries={[
        { label: 'Outstanding balance', value: data.receivables.reduce((sum, row) => sum + row.dueCentavos, 0) },
      ]} />
      <ReportRows title="Outstanding completed jobs" description={'Balances through ' + formatCashDate(data.range.to) + ', including earlier jobs.'}
        rows={data.receivables} identify={(row) => row.jobId} empty="No completed jobs with a balance through this date." columns={[
          { label: 'Job order', view: (row) => <Link className="customer-link" to={'/finances/jobs/' + row.jobId}>{row.number}</Link> },
          { label: 'Customer', view: (row) => row.customer }, { label: 'Completed', view: (row) => formatCashDate(row.completedOn) },
          { label: 'Sale', view: (row) => formatPesos(row.salesCentavos) }, { label: 'Net paid', view: (row) => formatPesos(row.paidCentavos) },
          { label: 'Balance due', view: (row) => formatPesos(row.dueCentavos) },
        ]} />
    </>;
    case 'Quotations': {
      const { issued, approved, declined, pending, approvalBasisPoints } = data.quotations;
      return <section className="card catalog-card report-panel" aria-label="Quotation conversion">
        <div className="catalog-toolbar"><div><h2>Quotation conversion</h2>
          <p>Counts each quotation first issued in this date range using its latest issued version and recorded decision through {formatCashDate(data.range.to)}.</p>
        </div></div>
        <div className="report-panel-body"><dl className="finance-metrics">
          {[
            { label: 'First issued', value: issued }, { label: 'Approved', value: approved },
            { label: 'Declined', value: declined }, { label: 'Awaiting decision', value: pending },
            { label: 'Approval rate', value: approvalBasisPoints === null ? '—' : approvalRate.format(approvalBasisPoints / 10000) },
          ].map(({ label, value }) => <div className="card finance-metric" key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl></div>
      </section>;
    }
  }
}

export function ReportsPage() {
  const [range, setRange] = useState<ReportRange>(currentReportRange);
  const [section, setSection] = useState<Section>('Overview');
  const [issue, setIssue] = useState('');
  const query = useFinancialReport(range);

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const result = reportQuerySchema.safeParse({
      from: formValue(form, 'from'), to: formValue(form, 'to'), period: formValue(form, 'period'),
    });
    if (!result.success || !result.data.from || !result.data.to) {
      setIssue('Enter a start date on or before the end date.');
      return;
    }
    setIssue('');
    setRange({ from: result.data.from, to: result.data.to, period: result.data.period });
  }

  return <div className="catalog-workspace report-workspace">
    <div className="page-heading">
      <div><h1>Financial reports</h1><p>Review shop performance by business date.</p></div>
      <Link to="/forecast" className="button-secondary">Financial forecast</Link>
    </div>
    <form className="card report-filter" onSubmit={apply}>
      <Field label="From date"><input name="from" type="date" required defaultValue={range.from} /></Field>
      <Field label="Through date"><input name="to" type="date" required defaultValue={range.to} /></Field>
      <Field label="Group sales by"><select name="period" defaultValue={range.period}>
        {reportPeriods.map((period) => <option key={period} value={period}>{periodLabels[period]}</option>)}
      </select></Field>
      <button className="button-primary" type="submit">Apply filters</button>
      {issue && <p className="form-error report-filter-error" role="alert">{issue}</p>}
    </form>
    <nav className="catalog-tabs report-tabs" aria-label="Report sections">
      {sections.map((label) => <button type="button" key={label} aria-pressed={section === label}
        onClick={() => setSection(label)}>{label}</button>)}
    </nav>
    {query.isPending && <p role="status" className="catalog-empty">Loading financial reports…</p>}
    {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
    {query.data && <div className="report-panels"><ReportSection section={section} data={query.data} /></div>}
  </div>;
}
