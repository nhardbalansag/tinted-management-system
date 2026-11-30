import { useState } from 'react';
import { Link } from 'react-router';
import { calculateForecast, parseDecimalUnits } from '@tint/calculation-engine';
import { businessDefaults, forecastLimits } from '@tint/shared-types';
import type { FinancialForecast, ForecastInput, ForecastTotals } from '@tint/shared-types';
import { forecastInputSchema } from '@tint/validation';
import { Field } from '../calculator/calculator-inputs.js';
import { CatalogRows } from '../materials/catalog-controls.js';
import { formatPesos } from '../materials/format.js';
import { ForecastChart } from './forecast-chart.js';

type Draft = Record<keyof ForecastInput, string>;

const blank: Draft = {
  fixedExpensesCentavos: '', sellingPriceCentavos: '', variableCostCentavos: '', targetProfitCentavos: '',
  vehicles: '', growthBasisPoints: '0',
};

const example: Draft = {
  fixedExpensesCentavos: '15,000', sellingPriceCentavos: '3,500', variableCostCentavos: '2,000',
  targetProfitCentavos: '50,000', vehicles: '30', growthBasisPoints: '0',
};

const currencyHint = 'Enter up to ' + formatPesos(forecastLimits.amountCentavos) + ' with at most two decimal places.';
const whole = new Intl.NumberFormat('en-PH');
const fields = [
  { key: 'fixedExpensesCentavos', label: 'Fixed expenses per month (₱)', places: 2, error: currencyHint },
  { key: 'sellingPriceCentavos', label: 'Average selling price per vehicle (₱)', places: 2, error: currencyHint },
  { key: 'variableCostCentavos', label: 'Average variable cost per vehicle (₱)', places: 2, error: currencyHint,
    hint: 'Include materials, labor and other costs that vary by job.' },
  { key: 'targetProfitCentavos', label: 'Target monthly operating profit (₱)', places: 2, error: currencyHint },
  { key: 'vehicles', label: 'Vehicles in the first month', places: 0,
    error: 'Enter a whole number from 0 to ' + whole.format(forecastLimits.firstMonthVehicles) + '.' },
  { key: 'growthBasisPoints', label: 'Monthly change in vehicle volume (%)', places: 2,
    error: 'Enter a percent from ' + forecastLimits.minimumGrowthBasisPoints / 100 + ' to ' + forecastLimits.maximumGrowthBasisPoints / 100 + ' with at most two decimal places.',
    hint: 'Use 0 for steady volume or a negative rate for a decline.' },
] as const;

function readNumber(value: string, places: 0 | 2, growth: boolean) {
  const raw = value.trim();
  if (!raw && growth) return 0;
  const magnitude = growth ? raw.replace(/^[+-]/, '') : raw;
  const normalized = /^\d{1,3}(,\d{3})+(\.\d*)?$/.test(magnitude) ? magnitude.replaceAll(',', '') : magnitude;
  const parsed = parseDecimalUnits(normalized, places);
  return parsed && growth && raw.startsWith('-') ? -parsed : parsed;
}

function formatVehicles(value: number | null) {
  return value === null ? 'Unreachable' : whole.format(value);
}

function ProfitSummary({ title, totals }: { title: string; totals: ForecastTotals }) {
  return <section className="card forecast-summary">
    <h2>{title}</h2>
    <dl>
      <div><dt>Vehicles</dt><dd>{whole.format(totals.vehicles)}</dd></div>
      <div><dt>Revenue</dt><dd>{formatPesos(totals.revenueCentavos)}</dd></div>
      <div className="forecast-profit"><dt>Operating profit</dt>
        <dd className={totals.operatingProfitCentavos < 0 ? 'forecast-loss' : undefined}>{formatPesos(totals.operatingProfitCentavos)}</dd>
      </div>
    </dl>
  </section>;
}

function ProjectionCells({ totals }: { totals: ForecastTotals }) {
  return <>
    <td className="catalog-number">{whole.format(totals.vehicles)}</td>
    <td className="catalog-number">{formatPesos(totals.revenueCentavos)}</td>
    <td className="catalog-number">{formatPesos(totals.variableCostsCentavos)}</td>
    <td className="catalog-number">{formatPesos(totals.fixedExpensesCentavos)}</td>
    <td className="catalog-number">{formatPesos(totals.operatingProfitCentavos)}</td>
  </>;
}

function ForecastResults({ data }: { data: FinancialForecast }) {
  return <div className="forecast-results">
    <div className="forecast-summaries">
      <ProfitSummary title="First month" totals={data.months[0]!} />
      <ProfitSummary title="First 12 months" totals={data.annual} />
    </div>
    <section className="card catalog-card" aria-labelledby="forecast-thresholds">
      <div className="catalog-toolbar"><div><h2 id="forecast-thresholds">Break-even and profit target</h2></div></div>
      <div className="report-panel-body">
        <dl className="finance-metrics" aria-label="Contribution and monthly vehicle targets">
          <div className="card finance-metric"><dt>Contribution per vehicle</dt><dd>{formatPesos(data.contributionCentavos)}</dd></div>
          <div className="card finance-metric"><dt>Vehicles per month to break even</dt><dd>{formatVehicles(data.breakEvenVehicles)}</dd></div>
          <div className="card finance-metric"><dt>Vehicles per month to reach target</dt><dd>{formatVehicles(data.targetVehicles)}</dd></div>
        </dl>
        {data.contributionCentavos <= 0 && <p className="forecast-caveat" role="status">
          {data.contributionCentavos === 0
            ? 'Each vehicle brings in exactly its variable cost. Higher volume leaves operating profit unchanged.'
            : 'The variable cost is higher than the selling price. Each additional vehicle increases the operating loss.'}
        </p>}
      </div>
    </section>
    <section className="card catalog-card" aria-labelledby="forecast-projection">
      <div className="catalog-toolbar"><div>
        <h2 id="forecast-projection">12-month projection</h2>
        <p>Prices, variable cost per vehicle and fixed expenses stay constant. Volume changes compound monthly. Projections exclude tax and any costs you leave out.</p>
      </div></div>
      <div className="report-panel-body"><ForecastChart months={data.months} /></div>
      <CatalogRows label="Monthly forecast in Philippine pesos">
        <thead><tr>
          {['Month', 'Vehicles', 'Revenue', 'Variable costs', 'Fixed expenses', 'Operating profit'].map((label) => <th key={label} scope="col">{label}</th>)}
        </tr></thead>
        <tbody>{data.months.map((totals) => <tr key={totals.month}>
          <th scope="row">Month {totals.month}</th><ProjectionCells totals={totals} />
        </tr>)}</tbody>
        <tfoot><tr><th scope="row">Total</th><ProjectionCells totals={data.annual} /></tr></tfoot>
      </CatalogRows>
    </section>
  </div>;
}

export function ForecastPage() {
  const [draft, setDraft] = useState<Draft>(blank);
  const [startedFromExample, setStartedFromExample] = useState(false);
  const parsed = forecastInputSchema.safeParse(Object.fromEntries(fields.map(({ key, places }) => [
    key, readNumber(draft[key], places, key === 'growthBasisPoints'),
  ])));
  const forecast = parsed.success ? calculateForecast(parsed.data) : null;

  return <div className="catalog-workspace">
    <div className="page-heading"><div>
      <h1>Financial forecast</h1>
      <p>Estimate how many vehicles you need to service and what you could earn.</p>
    </div><Link className="button-secondary" to="/reports">Financial reports</Link></div>
    <div className="forecast-layout">
      <section className="card catalog-card forecast-inputs" aria-labelledby="forecast-assumptions">
        <div className="catalog-toolbar"><div><h2 id="forecast-assumptions">Monthly assumptions</h2><p>Amounts in {businessDefaults.currency}</p></div></div>
        <div className="forecast-fields">
          {fields.map((field) => {
            const { key, label, places, error } = field;
            const hint = 'hint' in field ? field.hint : null;
            const invalid = Boolean(draft[key].trim()) && !parsed.success && parsed.error.issues.some((issue) => issue.path[0] === key);
            const help = [hint ? key + '-hint' : '', invalid ? key + '-error' : ''].filter(Boolean).join(' ');
            return <div key={key}>
              <Field label={label}>
                <input autoComplete="off" inputMode={key === 'growthBasisPoints' ? 'text' : places === 0 ? 'numeric' : 'decimal'} maxLength={22}
                  required={key !== 'growthBasisPoints'} value={draft[key]} aria-invalid={invalid || undefined}
                  aria-describedby={help || undefined} onChange={(event) => setDraft({ ...draft, [key]: event.target.value })} />
              </Field>
              {hint && <p className="finance-form-hint" id={key + '-hint'}>{hint}</p>}
              {invalid && <p className="form-error" id={key + '-error'}>{error}</p>}
            </div>;
          })}
          <div className="finance-actions">
            <button className="button-secondary" onClick={() => { setDraft(example); setStartedFromExample(true); }}>Load example</button>
            {fields.some(({ key }) => draft[key] !== blank[key]) &&
              <button className="button-secondary" onClick={() => { setDraft(blank); setStartedFromExample(false); }}>Clear inputs</button>}
          </div>
          {startedFromExample && <p className="finance-form-hint">Started from example values.</p>}
        </div>
      </section>
      {forecast ? <ForecastResults data={forecast} /> : <section className="card forecast-empty" aria-labelledby="forecast-empty">
        <h2 id="forecast-empty">Profit projection</h2>
        <p>Enter valid monthly assumptions or load the example to calculate break-even and projected profit.</p>
      </section>}
    </div>
  </div>;
}
