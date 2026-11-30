import { decimalUnitInput, parseDecimalUnits } from '@tint/calculation-engine';
import { pricingMethods } from '@tint/shared-types';
import type { PricingMethod, PricingRule, ServiceOptions } from '@tint/shared-types';
import { Field } from '../calculator/calculator-inputs.js';

export interface RuleDraft { method: PricingMethod; value: string }

export function ruleDraft(rule?: PricingRule | null): RuleDraft {
  return { method: rule?.method ?? 'markup', value: decimalUnitInput(rule?.value ?? 0, 2) };
}

export function parseRule(draft: RuleDraft) {
  return { method: draft.method, value: parseDecimalUnits(draft.value, 2) };
}

const ruleLabels: Record<PricingMethod, string> = {
  markup: 'Markup (%)', margin: 'Target margin (%)', fixedProfit: 'Fixed profit (₱)', manual: 'Selling price (₱)',
};

export function Amount({ label, value, change }: { label: string; value: string; change: (value: string) => void }) {
  return <Field label={label}><input required inputMode="decimal" maxLength={16} value={value}
    onChange={(event) => change(event.target.value)} /></Field>;
}

export function PriceRuleFields({ draft, change }: { draft: RuleDraft; change: (rule: RuleDraft) => void }) {
  return (
    <>
      <Field label="Pricing method">
        <select value={draft.method} onChange={(event) => change({ method: event.target.value as PricingMethod, value: '0' })}>
          {Object.entries(pricingMethods).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </Field>
      <Amount label={ruleLabels[draft.method]} value={draft.value} change={(value) => change({ ...draft, value })} />
    </>
  );
}

export function vehicleLabel(vehicle: ServiceOptions['vehicles'][number]) {
  const years = vehicle.yearFrom === vehicle.yearTo ? vehicle.yearFrom : vehicle.yearFrom + '–' + vehicle.yearTo;
  return [vehicle.makeName, vehicle.modelName, vehicle.name, years].filter(Boolean).join(' ');
}

export function VehicleSelect({ label, options, value, change, required, wide }: {
  label: string; options: ServiceOptions['vehicles']; value: string; change: (value: string) => void; required?: boolean; wide?: boolean;
}) {
  return (
    <Field label={label} wide={wide}>
      <select value={value} required={required} onChange={(event) => change(event.target.value)}>
        <option value="">Choose a vehicle</option>
        {options.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{vehicleLabel(vehicle)}</option>)}
      </select>
    </Field>
  );
}
