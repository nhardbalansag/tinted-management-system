import type { QuotationSnapshot } from '@tint/shared-types';
import { pricingWarnings } from '@tint/shared-types';
import { formatPesos } from '../materials/format.js';

const ratio = new Intl.NumberFormat('en-PH', { style: 'percent', maximumFractionDigits: 2 });

export function QuotationAmounts({ snapshot }: { snapshot: QuotationSnapshot }) {
  const { lines, totals } = snapshot;
  return (
    <>
      <dl className="quote-lines">
        {lines.map(({ service, coverage, estimate }) => (
          <div key={service.id}>
            <dt>{service.name}<small>{coverage}</small></dt>
            <dd>{formatPesos(estimate.price.sellingCentavos)}</dd>
          </div>
        ))}
      </dl>
      <dl className="quote-amounts">
        <div><dt>Package subtotal</dt><dd>{formatPesos(totals.listCentavos)}</dd></div>
        <div><dt>Discount</dt><dd>{formatPesos(totals.discountCentavos)}</dd></div>
        <div className="quote-total"><dt>Total payable</dt><dd>{formatPesos(totals.sellingCentavos)}</dd></div>
      </dl>
      <dl className="quote-amounts">
        <div><dt>Estimated cost</dt><dd>{formatPesos(totals.costCentavos)}</dd></div>
        <div><dt>Estimated profit</dt><dd>{formatPesos(totals.profitCentavos)}</dd></div>
        <div><dt>Profit margin</dt><dd>{totals.marginBasisPoints === null ? '—' : ratio.format(totals.marginBasisPoints / 10_000)}</dd></div>
        <div><dt>Stock material cost</dt><dd>
          {totals.stockMaterialCentavos === null ? 'Incomplete coverage' : formatPesos(totals.stockMaterialCentavos)}
        </dd></div>
      </dl>
      {lines.some(({ estimate }) => estimate.price.warnings.length || estimate.shortages.length) && (
        <ul className="service-price-warnings">
          {lines.flatMap(({ service, estimate }) => [
            ...estimate.price.warnings.map((warning) => <li key={service.id + warning}>{service.name} · {pricingWarnings[warning]}</li>),
            ...estimate.shortages.map((shortage, index) => <li key={service.id + 'stock' + index}>{service.name} · {shortage}</li>),
          ])}
        </ul>
      )}
    </>
  );
}
