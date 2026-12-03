import { decimalUnitInput } from '@tint/calculation-engine';

const unitLabels = {
  mm: 'Millimeters (mm)',
  cm: 'Centimeters (cm)',
  in: 'Inches (in)',
} as const;

export type GlassUnit = keyof typeof unitLabels;

function formatLength(mm: number, unit: GlassUnit) {
  if (unit === 'cm') return decimalUnitInput(mm, 1);
  if (unit === 'in') return (mm / 25.4).toFixed(2);
  return String(mm);
}

export function formatGlassSize({ widthMm, heightMm }: { widthMm: number; heightMm: number }, unit: GlassUnit) {
  return formatLength(widthMm, unit) + ' × ' + formatLength(heightMm, unit);
}

export function GlassUnitSelect({ unit, change }: { unit: GlassUnit; change: (unit: GlassUnit) => void }) {
  return (
    <label className="catalog-field">
      <span>Display units</span>
      <select value={unit} onChange={(event) => change(event.target.value as GlassUnit)}>
        {Object.entries(unitLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
  );
}
