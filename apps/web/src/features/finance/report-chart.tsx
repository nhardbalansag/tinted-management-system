import {
  Bar, BarChart, CartesianGrid, Legend, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { businessDefaults } from '@tint/shared-types';
import type { ReportPeriod, ReportRange, SalesPeriod } from '@tint/shared-types';
import { formatPesos } from '../materials/format.js';

const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: businessDefaults.timezone, dateStyle: 'short' });
const shortDate = new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', month: 'short', day: 'numeric' });
const shortMonth = new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', month: 'short', year: '2-digit' });
const shortMoney = new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP', notation: 'compact', maximumFractionDigits: 1 });

export function currentReportRange(): ReportRange {
  const to = businessDate.format();
  return { from: to.slice(0, 7) + '-01', to, period: 'day' };
}

function dateLabel(date: string, period: ReportPeriod) {
  if (period === 'year') return date.slice(0, 4);
  return (period === 'month' ? shortMonth : shortDate).format(new Date(date + 'T00:00:00Z'));
}

export function SalesChart({ sales, period }: { sales: SalesPeriod[]; period: ReportPeriod }) {
  if (!sales.length) return <p className="report-chart-empty">No completed jobs or reversals in this date range.</p>;

  return (
    <div className="report-chart">
      <ResponsiveContainer width="100%" height={255} minWidth={0}>
        <BarChart title="Net sales and direct costs" data={sales} margin={{ top: 8, right: 10, left: 2 }}>
          <CartesianGrid vertical={false} stroke="#e3ebe8" />
          <XAxis dataKey="date" minTickGap={12} tickFormatter={(date: string) => dateLabel(date, period)} tick={{ fontSize: 11, fill: '#50635d' }} />
          <YAxis width={58} tickFormatter={(value: number) => shortMoney.format(value / 100)} tick={{ fontSize: 11, fill: '#50635d' }} />
          <ReferenceLine y={0} stroke="#849c93" />
          <Tooltip formatter={(value) => formatPesos(Number(value ?? 0))} />
          <Legend />
          <Bar dataKey="salesCentavos" name="Net sales" fill="#086752" maxBarSize={34} isAnimationActive={false} />
          <Bar dataKey="directCostCentavos" name="Direct costs" fill="#956200" maxBarSize={34} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
