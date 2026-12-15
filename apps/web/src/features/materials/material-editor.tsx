import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { calculateMaterialCosting, decimalUnitInput, parseDecimalUnits } from '@tint/calculation-engine';
import {
  filmTypes, materialKinds, materialLimits, purchaseQuantityUnit, purchaseUnitsFor, stockDisplayUnits, units,
} from '@tint/shared-types';
import type { FilmType, Material, MaterialInput, MaterialKind, StockUnitCode, UnitCode } from '@tint/shared-types';
import { materialInputSchema } from '@tint/validation';
import { catalogKey, loadCatalogOptions, materialResource } from './catalog-api.js';
import { CatalogDialog, catalogError, CatalogLoadError, useCatalogSave } from './catalog-controls.js';
import { formatArea, formatPesos } from './format.js';
import type { TintPreset } from './tint-presets-data.js';

interface Draft {
  name: string;
  code: string;
  kind: MaterialKind;
  brand: string;
  categoryId: string;
  supplierId: string;
  stockUnit: StockUnitCode;
  purchaseUnit: UnitCode;
  cost: string;
  quantity: string;
  threshold: string;
  filmType: FilmType | '';
  width: string;
  vlt: string;
  warranty: string;
}

function initialDraft(material: Material | null, preset?: TintPreset): Draft {
  if (!material) {
    return {
      name: preset?.name ?? '', code: preset?.code ?? '', kind: preset?.kind ?? 'film', brand: '', categoryId: '', supplierId: '',
      stockUnit: 'mm', purchaseUnit: 'roll', cost: '', quantity: decimalUnitInput(preset?.roll?.lengthMm ?? null, 3), threshold: '',
      filmType: preset?.filmType ?? '', width: decimalUnitInput(preset?.roll?.widthMm ?? null, 3),
      vlt: preset?.vlt === undefined ? '' : String(preset.vlt), warranty: '',
    };
  }
  return {
    name: material.name,
    code: material.code,
    kind: material.kind,
    brand: material.brand,
    categoryId: String(material.categoryId),
    supplierId: material.supplierId === null ? '' : String(material.supplierId),
    stockUnit: material.stockUnit,
    purchaseUnit: material.purchaseUnit,
    cost: decimalUnitInput(material.purchaseCostCentavos, 2),
    quantity: decimalUnitInput(material.purchaseQuantityBase, purchaseQuantityUnit(material.stockUnit, material.purchaseUnit).decimalPlaces),
    threshold: decimalUnitInput(material.lowStockThresholdBase, units[stockDisplayUnits[material.stockUnit]].decimalPlaces),
    filmType: material.filmType ?? '',
    width: decimalUnitInput(material.rollWidthMm, 3),
    vlt: decimalUnitInput(material.vltBasisPoints, 2),
    warranty: decimalUnitInput(material.warrantyMonths, 0),
  };
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="catalog-field"><span>{label}</span>{children}</label>;
}

const numericFields: Partial<Record<keyof MaterialInput, string>> = {
  categoryId: 'Category',
  purchaseQuantityBase: 'Purchase quantity or roll length',
  purchaseCostCentavos: 'Purchase cost',
  lowStockThresholdBase: 'Low-stock threshold',
  rollWidthMm: 'Roll width',
  vltBasisPoints: 'VLT',
  warrantyMonths: 'Warranty',
};

export function MaterialEditor({ material, preset, close, saved }: {
  material: Material | null; preset?: TintPreset; close: () => void; saved: () => void;
}) {
  const options = useQuery({
    queryKey: [...catalogKey, 'options'],
    queryFn: ({ signal }) => loadCatalogOptions(signal),
    retry: false,
  });
  const [draft, setDraft] = useState(() => initialDraft(material, preset));
  const [error, setError] = useState('');
  const save = useCatalogSave(materialResource, material?.id, saved);

  const film = draft.kind === 'film';
  const itemUnit = purchaseQuantityUnit(draft.stockUnit, draft.purchaseUnit);
  const rateUnit = units[stockDisplayUnits[draft.stockUnit]];
  const cost = parseDecimalUnits(draft.cost, 2);
  const quantity = parseDecimalUnits(draft.quantity, itemUnit.decimalPlaces);
  const width = film ? parseDecimalUnits(draft.width, 3) : null;

  const costing = cost !== null && cost <= materialLimits.purchaseCostCentavos
    && quantity !== null && quantity > 0 && quantity <= (film ? materialLimits.rollLengthMm : materialLimits.quantityBase)
    && (!film || (width !== null && width > 0 && width <= materialLimits.rollWidthMm))
    ? calculateMaterialCosting({
      purchaseCostCentavos: cost, purchaseQuantityBase: quantity, stockUnit: draft.stockUnit, rollWidthMm: width,
    })
    : null;

  function change<Key extends keyof Draft>(key: Key, value: Draft[Key]) {
    setDraft((previous) => ({ ...previous, [key]: value }));
  }

  function changeStock(kind: MaterialKind, stockUnit: StockUnitCode) {
    const purchaseUnit = purchaseUnitsFor(kind, stockUnit)[0];
    if (!purchaseUnit) return;
    setDraft((previous) => ({
      ...previous, kind, stockUnit, purchaseUnit,
      quantity: '', threshold: '',
    }));
  }

  function changePurchaseUnit(purchaseUnit: UnitCode) {
    const nextUnit = purchaseQuantityUnit(draft.stockUnit, purchaseUnit);
    setDraft((previous) => ({
      ...previous, purchaseUnit, quantity: decimalUnitInput(quantity, nextUnit.decimalPlaces),
    }));
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    setError('');
    save.reset();
    const input = materialInputSchema.safeParse({
      name: draft.name,
      code: draft.code,
      kind: draft.kind,
      brand: draft.brand,
      categoryId: Number(draft.categoryId),
      supplierId: draft.supplierId ? Number(draft.supplierId) : null,
      stockUnit: draft.stockUnit,
      purchaseUnit: draft.purchaseUnit,
      purchaseQuantityBase: quantity ?? NaN,
      purchaseCostCentavos: cost ?? NaN,
      lowStockThresholdBase: draft.threshold.trim() ? (parseDecimalUnits(draft.threshold, rateUnit.decimalPlaces) ?? NaN) : null,
      filmType: film ? (draft.filmType || null) : null,
      rollWidthMm: width,
      vltBasisPoints: film ? parseDecimalUnits(draft.vlt, 2) : null,
      warrantyMonths: film && draft.warranty.trim() ? (parseDecimalUnits(draft.warranty, 0) ?? NaN) : null,
    });

    if (!input.success) {
      const issue = input.error.issues[0];
      const field = issue?.path[0] as keyof MaterialInput | undefined;
      setError((field && numericFields[field] ? numericFields[field] + ' — ' : '') + (issue?.message ?? 'Check the material details.'));
      return;
    }
    save.mutate(input.data);
  }

  return (
    <CatalogDialog title={material ? 'Edit material' : 'Add material'} close={close} busy={save.isPending}>
      {options.isPending && <p role="status">Loading categories and suppliers…</p>}
      {options.isError && <CatalogLoadError error={options.error} retry={() => void options.refetch()} />}
      {options.data && (
        <form onSubmit={submit}>
          {preset && (
            <p className="vehicle-detail-caption">
              {preset.source
                ? 'Confirm the roll specifications, fill in any missing fields and enter your purchase cost.'
                : 'Enter the purchased roll’s width, length and cost. Update the VLT from the product specification.'}
            </p>
          )}
          {preset?.note && <p className="vehicle-detail-caption">{preset.note}</p>}
          <div className="catalog-fields">
            <Field label="Material name">
              <input required maxLength={120} value={draft.name} onChange={(event) => change('name', event.target.value)} />
            </Field>
            <Field label="Material code">
              <input required maxLength={40} value={draft.code} onChange={(event) => change('code', event.target.value)} />
            </Field>
            <Field label="Material type">
              <select value={draft.kind} onChange={(event) => {
                const kind = event.target.value as MaterialKind;
                changeStock(kind, kind === 'film' ? 'mm' : 'piece');
              }}>
                {Object.entries(materialKinds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
            </Field>
            <Field label="Category">
              <select required value={draft.categoryId} onChange={(event) => change('categoryId', event.target.value)}>
                <option value="">Choose a category</option>
                {options.data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </Field>
            <Field label="Brand">
              <input maxLength={120} value={draft.brand} onChange={(event) => change('brand', event.target.value)} />
            </Field>
            <Field label="Supplier">
              <select value={draft.supplierId} onChange={(event) => change('supplierId', event.target.value)}>
                <option value="">No supplier assigned</option>
                {options.data.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
              </select>
            </Field>
            {film ? (
              <>
                <Field label="Film type">
                  <select required value={draft.filmType} onChange={(event) => change('filmType', event.target.value as Draft['filmType'])}>
                    <option value="">Choose a film type</option>
                    {Object.entries(filmTypes).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                </Field>
                <Field label="VLT (%)">
                  <input required inputMode="decimal" maxLength={8} value={draft.vlt} onChange={(event) => change('vlt', event.target.value)} />
                </Field>
                <Field label="Roll width (m)">
                  <input required inputMode="decimal" maxLength={10} value={draft.width} onChange={(event) => change('width', event.target.value)} />
                </Field>
                <Field label="Warranty (months)">
                  <input inputMode="numeric" maxLength={5} value={draft.warranty} onChange={(event) => change('warranty', event.target.value)} />
                </Field>
              </>
            ) : (
              <>
                {draft.kind === 'supply' && (
                  <Field label="Stock measured by">
                    <select value={draft.stockUnit} onChange={(event) => changeStock(draft.kind, event.target.value as StockUnitCode)}>
                      <option value="piece">Pieces</option>
                      <option value="mm">Length</option>
                      <option value="ml">Volume</option>
                    </select>
                  </Field>
                )}
                <Field label="Purchase unit">
                  <select value={draft.purchaseUnit} onChange={(event) => changePurchaseUnit(event.target.value as UnitCode)}>
                    {purchaseUnitsFor(draft.kind, draft.stockUnit).map((unit) => (
                      <option key={unit} value={unit}>{units[unit].label}</option>
                    ))}
                  </select>
                </Field>
              </>
            )}
            <Field label={film ? 'Roll length (m)' : 'Quantity at this price (' + itemUnit.symbol + ')'}>
              <input required inputMode="decimal" maxLength={16} value={draft.quantity}
                onChange={(event) => change('quantity', event.target.value)} />
            </Field>
            <Field label="Purchase cost (₱)">
              <input required inputMode="decimal" maxLength={16} value={draft.cost}
                onChange={(event) => change('cost', event.target.value)} />
            </Field>
            <Field label={'Low-stock threshold (' + rateUnit.symbol + ')'}>
              <input inputMode="decimal" maxLength={16} value={draft.threshold}
                onChange={(event) => change('threshold', event.target.value)} />
            </Field>
          </div>
          <section className="catalog-costing" aria-label="Cost preview">
            <h3>Cost preview</h3>
            {costing ? (
              <dl>
                {costing.areaMm2 !== null && <div><dt>Roll area</dt><dd>{formatArea(costing.areaMm2)}</dd></div>}
                <div><dt>Cost per {film ? 'linear meter' : rateUnit.label.toLowerCase()}</dt><dd>{formatPesos(costing.unitCostCentavos)}</dd></div>
                {costing.costPerSquareMeterCentavos !== null && (
                  <div><dt>Cost per square meter</dt><dd>{formatPesos(costing.costPerSquareMeterCentavos)}</dd></div>
                )}
              </dl>
            ) : <p>Enter the purchase cost and {film ? 'roll dimensions' : 'quantity'} to preview unit costs.</p>}
          </section>
          {(error || save.isError) && <p className="form-error" role="alert">{error || catalogError(save.error)}</p>}
          <div className="catalog-dialog-actions">
            <button type="button" className="button-secondary" disabled={save.isPending} onClick={close}>Cancel</button>
            <button className="button-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save material'}</button>
          </div>
        </form>
      )}
    </CatalogDialog>
  );
}
