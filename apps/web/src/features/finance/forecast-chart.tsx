import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { FinancialForecast } from '@tint/shared-types';
import { formatPesos } from '../materials/format.js';

const compactPesos = new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP', notation: 'compact', maximumFractionDigits: 1,
});

export function ForecastChart({ months }: { months: FinancialForecast['months'] }) {
  return <div className="report-chart">
    <ResponsiveContainer width="100%" height={226} minWidth={0}>
      <LineChart title="Projected monthly operating profit" data={months} margin={{ top: 10, right: 17, left: 2, bottom: 20 }}>
        <CartesianGrid vertical={false} stroke="#e3ebe8" />
        <XAxis dataKey="month" minTickGap={12} label={{ value: 'Month', position: 'insideBottom', offset: -11, fill: '#50635d', fontSize: 12 }}
          tick={{ fill: '#50635d', fontSize: 11 }} />
        <YAxis width={64} tickFormatter={(value: number) => compactPesos.format(value / 100)}
          domain={[(min: number) => Math.min(min, 0), (max: number) => Math.max(max, 1)]}
          tick={{ fill: '#50635d', fontSize: 11 }} />
        <ReferenceLine y={0} stroke="#849c93" strokeDasharray="4 4" />
        <Tooltip labelFormatter={(month) => 'Month ' + month} formatter={(value) => formatPesos(Number(value ?? 0))} />
        <Line type="linear" dataKey="operatingProfitCentavos" name="Operating profit" stroke="#086752"
          strokeWidth={2.5} dot={{ r: 2.5, fill: '#086752' }} activeDot={{ r: 5 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  </div>;
}
