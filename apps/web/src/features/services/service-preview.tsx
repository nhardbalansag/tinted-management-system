import { decimalUnitInput } from '@tint/calculation-engine';
import { pricingMethods, pricingWarnings } from '@tint/shared-types';
import type { ServicePreview } from '@tint/shared-types';
import { formatArea, formatPesos } from '../materials/format.js';

const rate = (value: number | null) => value === null ? '—' : decimalUnitInput(value, 2) + '%';
const source = { default: 'Shop default', package: 'Package rule', vehicle: 'Vehicle override' } as const;

export function PreviewTotals({ preview }: { preview: ServicePreview }) {
  const { cost, price } = preview;
  const costs = [
    ['Tint film', cost.filmCentavos], ['Consumables', cost.supplyCentavos], ['Labor', cost.laborCentavos],
    ['Equipment', cost.equipmentCentavos], ['Additional costs', cost.additionalCentavos], ['Overhead', cost.overheadCentavos],
  ] as const;

  return (
    <div className="service-preview-totals">
      <p className="calc-help">{pricingMethods[price.rule.method]} · {source[preview.ruleSource]}</p>
      <dl className="service-cost-list">
        {costs.map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{formatPesos(amount)}</dd></div>)}
        <div className="service-total"><dt>Total service cost</dt><dd>{formatPesos(cost.totalCentavos)}</dd></div>
      </dl>
      <dl className="service-price-list">
        <div><dt>Rounded list price</dt><dd>{formatPesos(price.listCentavos)}</dd></div>
        <div><dt>Discount</dt><dd>{formatPesos(price.discountCentavos)}</dd></div>
        <div className="service-total"><dt>Final selling price</dt><dd>{formatPesos(price.sellingCentavos)}</dd></div>
        <div className="service-total"><dt>Estimated profit</dt><dd>{formatPesos(price.profitCentavos)}</dd></div>
        <div><dt>Actual markup</dt><dd>{rate(price.markupBasisPoints)}</dd></div>
        <div><dt>Actual margin</dt><dd>{rate(price.marginBasisPoints)}</dd></div>
      </dl>
      {price.warnings.length > 0 && (
        <ul className="service-price-warnings" aria-label="Pricing warnings">
          {price.warnings.map((warning) => <li key={warning}>{pricingWarnings[warning]}</li>)}
        </ul>
      )}
      {preview.windowPieces > 0 && <p className="calc-help">{preview.windowPieces} window pieces · {formatArea(preview.glassAreaMm2)} measured glass</p>}
      <p className="calc-help">
        {preview.stockMaterialCentavos === null ? 'Current stock coverage is incomplete.'
          : 'Current stock material cost ' + formatPesos(preview.stockMaterialCentavos) + '.'}
      </p>
      {preview.shortages.length > 0 && <ul className="service-stock-shortages">
        {preview.shortages.map((text, index) => <li key={index}>{text}</li>)}
      </ul>}
    </div>
  );
}
