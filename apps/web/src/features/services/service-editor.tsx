import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { decimalUnitInput, parseDecimalUnits } from '@tint/calculation-engine';
import { serviceCoverage, stockDisplayUnits, units, windowPositions } from '@tint/shared-types';
import type { ServiceCoverage, ServiceOptions, ServicePackage, WindowPosition } from '@tint/shared-types';
import { serviceInputSchema, servicePreviewSchema } from '@tint/validation';
import { Check, Field, newSupply, Supplies } from '../calculator/calculator-inputs.js';
import type { SupplyDraft } from '../calculator/calculator-inputs.js';
import { catalogError, CatalogLoadError, useCatalogSave } from '../materials/catalog-controls.js';
import { Amount, parseRule, PriceRuleFields, ruleDraft, VehicleSelect } from './pricing-fields.js';
import type { RuleDraft } from './pricing-fields.js';
import { serviceResource, useServiceOptions, useServicePackage, useServicePreview } from './service-api.js';
import { PreviewTotals } from './service-preview.js';

interface VehicleRateDraft { key: string; vehicleId: string; rule: RuleDraft }

function useDebouncedPayload(payload: string | null) {
  const [debounced, setDebounced] = useState(payload);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(payload), 240);
    return () => window.clearTimeout(timer);
  }, [payload]);
  return debounced;
}

function initialFields(service?: ServicePackage) {
  return {
    name: service?.name ?? '',
    description: service?.description ?? '',
    coverage: service?.coverage ?? 'all',
    includeOptional: service?.includeOptional ?? false,
    filmId: String(service?.filmId ?? ''),
    waste: decimalUnitInput(service?.wasteBasisPoints ?? 1000, 2),
    allowRotation: service?.allowRotation ?? false,
    laborRateId: String(service?.laborRateId ?? ''),
    laborMinutes: String(service?.laborMinutes ?? 0),
    equipment: decimalUnitInput(service?.equipmentCentavos ?? 0, 2),
    additional: decimalUnitInput(service?.additionalCentavos ?? 0, 2),
    overheadType: service?.overhead.type ?? 'fixed',
    overheadValue: decimalUnitInput(service?.overhead.value ?? 0, 2),
  };
}

function quantityPrecision(options: ServiceOptions, materialId: string) {
  const material = options.supplies.find(({ id }) => id === Number(materialId));
  return material ? units[stockDisplayUnits[material.stockUnit]].decimalPlaces : 0;
}

function PackageEditor({ source, options }: { source?: ServicePackage; options: ServiceOptions }) {
  const navigate = useNavigate();
  const [original] = useState(() => source);
  const [fields, setFields] = useState(() => initialFields(original));
  const [positions, setPositions] = useState<WindowPosition[]>(() => original?.positions ?? []);
  const [consumables, setConsumables] = useState<SupplyDraft[]>(() => (original?.consumables ?? []).map((row) => ({
    key: crypto.randomUUID(), materialId: String(row.materialId),
    quantity: decimalUnitInput(row.quantityBase, quantityPrecision(options, String(row.materialId))),
  })));
  const [pricing, setPricing] = useState<RuleDraft | null>(() => original?.rule ? ruleDraft(original.rule) : null);
  const [vehicleRates, setVehicleRates] = useState<VehicleRateDraft[]>(() => (original?.vehicleRates ?? []).map((item) => ({
    key: crypto.randomUUID(), vehicleId: String(item.vehicleId), rule: ruleDraft(item.rule),
  })));
  const [vehicle, setVehicle] = useState('');
  const [discountType, setDiscountType] = useState<'percent' | 'fixed'>('percent');
  const [discount, setDiscount] = useState('0');
  const [error, setError] = useState('');
  const save = useCatalogSave(serviceResource, original?.id, () => void navigate('/services'));
  const coversGlass = fields.coverage !== 'none';

  const data = serviceInputSchema.safeParse({
    name: fields.name, description: fields.description, coverage: fields.coverage,
    positions: fields.coverage === 'positions' ? positions : [],
    includeOptional: coversGlass && fields.includeOptional,
    filmId: coversGlass && fields.filmId ? Number(fields.filmId) : null,
    wasteBasisPoints: coversGlass ? parseDecimalUnits(fields.waste, 2) : 0,
    allowRotation: coversGlass && fields.allowRotation,
    consumables: consumables.map((row) => ({
      materialId: Number(row.materialId), quantityBase: parseDecimalUnits(row.quantity, quantityPrecision(options, row.materialId)),
    })),
    laborRateId: fields.laborRateId ? Number(fields.laborRateId) : null,
    laborMinutes: parseDecimalUnits(fields.laborMinutes, 0),
    equipmentCentavos: parseDecimalUnits(fields.equipment, 2),
    additionalCentavos: parseDecimalUnits(fields.additional, 2),
    overhead: { type: fields.overheadType, value: parseDecimalUnits(fields.overheadValue, 2) },
    rule: pricing ? parseRule(pricing) : null,
    vehicleRates: vehicleRates.map((item) => ({ vehicleId: Number(item.vehicleId), rule: parseRule(item.rule) })),
  });
  const previewInput = servicePreviewSchema.safeParse({
    draft: data.success ? data.data : null, vehicleId: vehicle ? Number(vehicle) : null,
    discount: { type: discountType, value: parseDecimalUnits(discount, 2) },
  });
  const canEstimate = !coversGlass || !!vehicle;
  const payload = previewInput.success && canEstimate ? JSON.stringify(previewInput.data) : null;
  const debounced = useDebouncedPayload(payload);
  const preview = useServicePreview(payload === debounced ? debounced : null);

  function change<K extends keyof typeof fields>(key: K, value: typeof fields[K]) {
    setFields((previous) => ({ ...previous, [key]: value }));
    if (error) setError('');
  }

  function saveDraft(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    if (!data.success) {
      setError(data.error.issues[0]?.message ?? 'Check the package details.');
      return;
    }
    setError('');
    save.mutate(original ? { ...data.data, revision: original.revision } : data.data);
  }

  function editVehicleRule(key: string, values: Partial<VehicleRateDraft>) {
    setVehicleRates((items) => items.map((item) => item.key === key ? { ...item, ...values } : item));
  }

  return (
    <>
      <div className="service-editor-heading">
        <h2>{original ? 'Edit service package' : 'Add service package'}</h2>
        <div className="service-row-actions">
          <a href="#pricing-preview" className="button-secondary service-preview-jump">View preview</a>
          <Link to="/services" className="button-secondary">Back to packages</Link>
        </div>
      </div>
      <div className="service-workbench">
        <form className="service-editor" onSubmit={saveDraft}>
          <section className="card panel service-section" aria-labelledby="service-details-heading">
            <div className="panel-heading"><h3 id="service-details-heading">Package and window coverage</h3></div>
            <div className="catalog-fields">
              <Field label="Package name" wide><input required maxLength={120} value={fields.name}
                onChange={(event) => change('name', event.target.value)} /></Field>
              <Field label="Description" wide><textarea rows={2} maxLength={1000} value={fields.description}
                onChange={(event) => change('description', event.target.value)} /></Field>
              <Field label="Window coverage" wide>
                <select value={fields.coverage} onChange={(event) => change('coverage', event.target.value as ServiceCoverage)}>
                  {Object.entries(serviceCoverage).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </Field>
              {fields.coverage === 'positions' && (
                <fieldset className="catalog-field-wide service-position-list">
                  <legend>Window positions</legend>
                  {(Object.entries(windowPositions) as [WindowPosition, string][]).map(([id, label]) => (
                    <Check key={id} label={label} value={positions.includes(id)}
                      change={(included) => setPositions((items) => included ? [...items, id] : items.filter((item) => item !== id))} />
                  ))}
                </fieldset>
              )}
              {coversGlass && (
                <>
                  <Field label="Package tint film">
                    <select value={fields.filmId} onChange={(event) => change('filmId', event.target.value)}>
                      <option value="">Use saved window films</option>
                      {options.films.map((film) => <option key={film.id} value={film.id}>{film.code} · {film.name}</option>)}
                    </select>
                  </Field>
                  <Amount label="Film waste (%)" value={fields.waste} change={(value) => change('waste', value)} />
                  <Check label="Include optional windows" value={fields.includeOptional} change={(value) => change('includeOptional', value)} />
                  <Check label="Allow 90° rotation" value={fields.allowRotation} change={(value) => change('allowRotation', value)} />
                </>
              )}
            </div>
          </section>
          <section className="card panel service-section" aria-labelledby="service-consumables-heading">
            <div className="panel-heading"><h3 id="service-consumables-heading">Consumables</h3></div>
            <Supplies rows={consumables} supplies={options.supplies}
              add={() => setConsumables((rows) => [...rows, newSupply()])}
              edit={(key, values) => setConsumables((rows) => rows.map((row) => row.key === key ? { ...row, ...values } : row))}
              remove={(key) => setConsumables((rows) => rows.filter((row) => row.key !== key))} />
          </section>
          <section className="card panel service-section" aria-labelledby="service-labor-heading">
            <div className="panel-heading"><h3 id="service-labor-heading">Labor and overhead</h3></div>
            <div className="catalog-fields">
              <Field label="Labor rate">
                <select value={fields.laborRateId} onChange={(event) => change('laborRateId', event.target.value)}>
                  <option value="">No labor rate</option>
                  {options.laborRates.map((rate) => <option key={rate.id} value={rate.id}>{rate.name}</option>)}
                </select>
              </Field>
              <Field label="Labor time (minutes)"><input type="number" required min={0} max={6000} value={fields.laborMinutes}
                onChange={(event) => change('laborMinutes', event.target.value)} /></Field>
              <Amount label="Equipment allocation (₱)" value={fields.equipment} change={(value) => change('equipment', value)} />
              <Amount label="Additional costs (₱)" value={fields.additional} change={(value) => change('additional', value)} />
              <Field label="Overhead method"><select value={fields.overheadType} onChange={(event) => {
                setFields((previous) => ({ ...previous, overheadType: event.target.value as 'fixed' | 'percent', overheadValue: '0' }));
              }}>
                <option value="fixed">Fixed amount</option><option value="percent">Percentage of direct cost</option>
              </select></Field>
              <Amount label={fields.overheadType === 'fixed' ? 'Overhead (₱)' : 'Overhead (%)'}
                value={fields.overheadValue} change={(value) => change('overheadValue', value)} />
            </div>
          </section>
          <section className="card panel service-section" aria-labelledby="service-pricing-heading">
            <div className="panel-heading"><h3 id="service-pricing-heading">Package and vehicle pricing</h3></div>
            <Check label="Override the shop pricing rule" value={pricing !== null} change={(enabled) => setPricing(enabled ? ruleDraft() : null)} />
            {pricing && <div className="catalog-fields"><PriceRuleFields draft={pricing} change={setPricing} /></div>}
            <div className="service-override-list">
              {vehicleRates.map((item, index) => (
                <fieldset className="vehicle-window" key={item.key}>
                  <legend>Vehicle price {index + 1}</legend>
                  <div className="catalog-fields">
                    <VehicleSelect label="Pricing vehicle" options={options.vehicles} value={item.vehicleId} required wide
                      change={(vehicleId) => editVehicleRule(item.key, { vehicleId })} />
                    <PriceRuleFields draft={item.rule} change={(rule) => editVehicleRule(item.key, { rule })} />
                  </div>
                  <button type="button" className="button-secondary mt-3" onClick={() =>
                    setVehicleRates((items) => items.filter(({ key }) => key !== item.key))}>Remove vehicle price</button>
                </fieldset>
              ))}
              {options.vehicles.length > 0 && <button type="button" className="button-secondary mt-3" disabled={vehicleRates.length >= 30}
                onClick={() => {
                  const row = { key: crypto.randomUUID(), vehicleId: '', rule: ruleDraft() };
                  setVehicleRates((items) => [...items, row]);
                }}>Add vehicle price</button>}
            </div>
          </section>
          {(error || save.isError) && <p className="form-error" role="alert">{error || catalogError(save.error)}</p>}
          <div className="service-save-actions">
            <button className="button-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save package'}</button>
          </div>
        </form>
        <section className="card panel service-preview" id="pricing-preview" aria-labelledby="pricing-preview-heading">
          <div className="panel-heading"><h3 id="pricing-preview-heading">Live pricing preview</h3></div>
          <div className="service-preview-fields">
            {options.vehicles.length > 0 && <VehicleSelect label="Preview vehicle" options={options.vehicles} value={vehicle} change={setVehicle} />}
            <div className="catalog-fields">
              <Field label="Discount type">
                <select value={discountType} onChange={(event) => { setDiscountType(event.target.value as typeof discountType); setDiscount('0'); }}>
                  <option value="percent">Percentage</option><option value="fixed">Fixed amount</option>
                </select>
              </Field>
              <Amount label={discountType === 'percent' ? 'Discount (%)' : 'Discount (₱)'} value={discount} change={setDiscount} />
            </div>
          </div>
          {!canEstimate && <p className="calc-help">Choose a vehicle template to estimate the selected coverage.</p>}
          {canEstimate && !previewInput.success && <p className="calc-help">{data.success ? 'Enter a valid discount.' : 'Complete the package fields to see a price.'}</p>}
          {payload && (payload !== debounced || preview.isFetching) && <p className="calc-help" role="status">Updating estimate…</p>}
          {preview.isError && <p className="form-error" role="alert">{catalogError(preview.error)}</p>}
          {preview.data && <PreviewTotals preview={preview.data} />}
          <p className="calc-help">Service pricing uses current catalog material costs before taxes.</p>
        </section>
      </div>
    </>
  );
}

export function ServiceEditor() {
  const { id: raw } = useParams();
  const id = raw && /^\d+$/.test(raw) ? Number(raw) : undefined;
  const options = useServiceOptions();
  const existing = useServicePackage(id);
  if (raw && !id) return <p className="form-error" role="alert">The service package was not found.</p>;
  if (options.isError) return <CatalogLoadError error={options.error} retry={() => void options.refetch()} />;
  if (existing.isError) return <CatalogLoadError error={existing.error} retry={() => void existing.refetch()} />;
  if (!options.data || (id && !existing.data)) return <p className="catalog-empty" role="status">Loading service details…</p>;
  return <PackageEditor key={id ?? 'new'} source={existing.data} options={options.data} />;
}
