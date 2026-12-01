import { Layers3, Plus } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { decimalUnitInput } from '@tint/calculation-engine';
import { filmTypes, materialKinds, purchaseQuantityUnit, stockDisplayUnits, units } from '@tint/shared-types';
import type { Material, MaterialKind } from '@tint/shared-types';
import { materialResource } from './catalog-api.js';
import {
  CatalogDeleteDialog, CatalogLoadError, CatalogPager, CatalogRows, CatalogSearch, RowActions, useCatalogPage,
} from './catalog-controls.js';
import { formatArea, formatPesos } from './format.js';
import { MaterialEditor } from './material-editor.js';

export function MaterialList() {
  const [kind, setKind] = useState<MaterialKind | ''>('');
  const { search, changeSearch, page, setPage, query } = useCatalogPage(materialResource, kind || undefined);
  const [editor, setEditor] = useState<Material | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<Material>();
  const [message, setMessage] = useState('');
  const data = query.data;

  function openEditor(record: Material | null) {
    setMessage('');
    setEditor(record);
  }

  return (
    <section className="card catalog-card" aria-labelledby="material-list-title">
      <div className="catalog-toolbar">
        <div>
          <h2 id="material-list-title">Material catalog</h2>
          <p>Purchase costs, unit rates, and stock thresholds.</p>
        </div>
        <button className="button-primary catalog-add" onClick={() => openEditor(null)}>
          <Plus size={17} aria-hidden="true" /> Add material
        </button>
      </div>
      <div className="catalog-filters">
        <CatalogSearch label="Search code, name, or brand" value={search} onChange={changeSearch} />
        <label className="catalog-filter">
          <span className="sr-only">Filter by material type</span>
          <select value={kind} onChange={(event) => {
            setKind(event.target.value as MaterialKind | '');
            setPage(1);
          }}>
            <option value="">All material types</option>
            {Object.entries(materialKinds).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
          </select>
        </label>
      </div>
      {message && <p className="catalog-status" role="status">{message}</p>}
      {query.isPending && <p className="catalog-empty" role="status">Loading materials…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {data && (
        <>
          {data.items.length ? (
            <CatalogRows label="Material catalog records">
              <thead><tr>
                <th scope="col">Material</th>
                <th scope="col">Category</th>
                <th scope="col">Purchase cost</th>
                <th scope="col">Unit costs</th>
                <th scope="col">Supplier</th>
                <th scope="col">Actions</th>
              </tr></thead>
              <tbody>{data.items.map((item) => {
                const { costing } = item;
                const rateUnit = units[stockDisplayUnits[item.stockUnit]].symbol;
                const type = item.filmType ? filmTypes[item.filmType] : materialKinds[item.kind];
                const purchase = units[item.purchaseUnit];
                const measure = purchaseQuantityUnit(item.stockUnit, item.purchaseUnit);
                const quantity = decimalUnitInput(item.purchaseQuantityBase, measure.decimalPlaces) + ' ' + measure.symbol;
                const packaging = purchase.baseUnit ? quantity : purchase.label + ' · ' + quantity;
                return (
                  <tr key={item.id}>
                    <th scope="row">
                      {item.name}
                      <span className="catalog-cell-meta">{item.code}{item.brand ? ' · ' + item.brand : ''}</span>
                    </th>
                    <td>{item.categoryName}<span className="catalog-cell-meta">{type}
                      {item.vltBasisPoints !== null && ' · ' + decimalUnitInput(item.vltBasisPoints, 2) + '% VLT'}
                    </span></td>
                    <td className="catalog-number">
                      {formatPesos(item.purchaseCostCentavos)}
                      <span className="catalog-cell-meta">
                        {costing.areaMm2 === null ? packaging : formatArea(costing.areaMm2) + ' per roll'}
                      </span>
                    </td>
                    <td className="catalog-number">
                      {formatPesos(costing.unitCostCentavos)} / {rateUnit}
                      {costing.costPerSquareMeterCentavos !== null && (
                        <span className="catalog-cell-meta">{formatPesos(costing.costPerSquareMeterCentavos)} / m²</span>
                      )}
                    </td>
                    <td>{item.supplierName ?? '—'}</td>
                    <td><RowActions name={item.name} onEdit={() => openEditor(item)} onDelete={() => {
                      setMessage('');
                      setDeleting(item);
                    }} /></td>
                  </tr>
                );
              })}</tbody>
            </CatalogRows>
          ) : (
            <div className="catalog-empty">
              <span className="icon-tile"><Layers3 size={19} aria-hidden="true" /></span>
              <strong>{search.trim() || kind ? 'No matching materials' : 'No materials yet'}</strong>
              <p>{search.trim() || kind ? 'Adjust your search or material type.' : <>Browse <Link to="/materials/tint-presets" className="underline">tint presets</Link> or add a material.</>}</p>
            </div>
          )}
          <CatalogPager data={data} onChange={setPage} />
        </>
      )}
      {editor !== undefined && (
        <MaterialEditor material={editor} close={() => setEditor(undefined)} saved={() => {
          setEditor(undefined);
          setMessage('Material saved.');
        }} />
      )}
      {deleting && (
        <CatalogDeleteDialog resource={materialResource} entity="Material" record={deleting}
          close={() => setDeleting(undefined)} removed={() => {
            if (page > 1 && data?.items.length === 1) setPage(page - 1);
            setDeleting(undefined);
            setMessage('Material deleted.');
          }} />
      )}
    </section>
  );
}
