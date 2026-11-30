import type { CSSProperties } from 'react';
import { decimalUnitInput } from '@tint/calculation-engine';
import type { CalculatorResult, CutRectangle, FilmEstimate, FilmStockPlan, SupplyEstimate } from '@tint/shared-types';
import { formatStockQuantity } from '../inventory/inventory-controls.js';
import { CatalogRows } from '../materials/catalog-controls.js';
import { formatArea, formatPesos } from '../materials/format.js';

const length = (mm: number) => decimalUnitInput(mm, 3) + ' m';
const dimensions = (width: number, height: number) => decimalUnitInput(width, 1) + ' × ' + decimalUnitInput(height, 1) + ' cm';
const sourceName = (type: 'roll' | 'remnant', id: number) => (type === 'roll' ? 'Roll #' : 'Remnant #') + id;

function CutSheet({ plan }: { plan: FilmStockPlan }) {
  function box(rect: CutRectangle): CSSProperties {
    return {
      left: rect.acrossMm / plan.stockWidthMm * 100 + '%',
      top: rect.alongMm / plan.drawLengthMm * 100 + '%',
      width: rect.widthMm / plan.stockWidthMm * 100 + '%',
      height: rect.lengthMm / plan.drawLengthMm * 100 + '%',
    };
  }

  return (
    <details className="calc-detail">
      <summary>{sourceName(plan.type, plan.id)} · {length(plan.drawLengthMm)} draw · {formatPesos(plan.costCentavos)}</summary>
      <p className="calc-help">
        {length(plan.stockWidthMm)} across × {length(plan.stockLengthMm)} available.
        {plan.type === 'roll'
          ? ' ' + length(plan.layoutLengthMm) + ' for cuts + ' + length(plan.bufferLengthMm) + ' buffer.'
          : ' The whole remnant is charged.'}
      </p>
      <div className="calc-cut-sheet" style={{ aspectRatio: plan.stockWidthMm / plan.drawLengthMm }} aria-hidden="true">
        {plan.pieces.map((piece, index) => <span key={index} className="calc-cut-piece" style={box(piece)} title={piece.name} />)}
        {plan.offcuts.map((piece, index) => <span key={index} className="calc-cut-offcut" style={box(piece)} />)}
      </div>
      <p className="calc-help">Teal marks cuts. Outlined areas mark reusable offcuts.</p>
      <CatalogRows label={'Cut positions for ' + sourceName(plan.type, plan.id)}>
        <thead><tr><th scope="col">Piece</th><th scope="col">Cut size</th><th scope="col">Across / along origin</th><th scope="col">Orientation</th></tr></thead>
        <tbody>{plan.pieces.map((piece, index) => (
          <tr key={index}><th scope="row">{piece.name}</th><td>{dimensions(piece.widthMm, piece.lengthMm)}</td>
            <td>{piece.acrossMm} / {piece.alongMm} mm</td><td>{piece.rotated ? 'Rotated 90°' : 'As measured'}</td></tr>
        ))}</tbody>
      </CatalogRows>
      {plan.offcuts.length > 0 && <p className="calc-help">
        Reusable offcuts · {plan.offcuts.map((piece) => dimensions(piece.widthMm, piece.lengthMm)).join(', ')}
      </p>}
    </details>
  );
}

function FilmDetails({ film }: { film: FilmEstimate }) {
  return (
    <article className="calc-film">
      <div className="vehicle-window-heading">
        <h3>{film.name}</h3>
        <span className="calc-help">{film.pieceCount} {film.pieceCount === 1 ? 'piece' : 'pieces'} · {formatArea(film.areaWithWasteMm2)}</span>
      </div>
      <p className="calc-help">Catalog area cost {formatPesos(film.catalogCostCentavos)}</p>
      {!film.plans.length && <p className="calc-help">No stock placements available.</p>}
      {film.plans.map((plan) => <CutSheet key={plan.type + ':' + plan.id} plan={plan} />)}
      {film.unplaced.length > 0 && (
        <details className="calc-detail calc-unplaced">
          <summary>{film.unplaced.length} {film.unplaced.length === 1 ? 'piece' : 'pieces'} unplaced</summary>
          <ul>{film.unplaced.map((piece, index) => <li key={index}>{piece.name} · {dimensions(piece.widthMm, piece.lengthMm)}</li>)}</ul>
        </details>
      )}
    </article>
  );
}

function SupplyResults({ supplies }: { supplies: SupplyEstimate[] }) {
  if (!supplies.length) return null;
  return (
    <div className="calc-result-block">
      <h3>Consumables</h3>
      <CatalogRows label="Consumable estimates">
        <thead><tr><th scope="col">Material</th><th scope="col">Required</th><th scope="col">Available</th><th scope="col">Catalog cost</th><th scope="col">Stock cost</th></tr></thead>
        <tbody>{supplies.map((item) => (
          <tr key={item.materialId}>
            <th scope="row">{item.name}{item.lots.length > 0 && <span className="catalog-cell-meta">
              {item.lots.map((lot) => 'Lot #' + lot.id + ' · ' + formatStockQuantity(lot.quantityBase, item.stockUnit)).join(', ')}
            </span>}</th>
            <td>{formatStockQuantity(item.quantityBase, item.stockUnit)}</td>
            <td>{formatStockQuantity(item.availableBase, item.stockUnit)}</td>
            <td>{formatPesos(item.catalogCostCentavos)}</td>
            <td>{item.stockCostCentavos === null ? <span className="stock-alert">Short stock</span> : formatPesos(item.stockCostCentavos)}</td>
          </tr>
        ))}</tbody>
      </CatalogRows>
    </div>
  );
}

export function CalculatorResults({ result, stale }: { result: CalculatorResult; stale: boolean }) {
  const total = result.stockCostCentavos === null ? 'Incomplete' : formatPesos(result.stockCostCentavos);
  const metrics = result.mode === 'actual'
    ? [{ label: 'Film drawn', value: formatArea(result.areaDrawnMm2) }, { label: 'Stock cost', value: total }]
    : [
      { label: 'Measured glass', value: formatArea(result.glassAreaMm2) },
      { label: 'Padded cuts + waste', value: formatArea(result.areaWithWasteMm2) },
      { label: 'Catalog estimate', value: formatPesos(result.catalogCostCentavos) },
      { label: 'Stock plan cost', value: total },
    ];
  return (
    <section className="card panel calc-results" aria-labelledby="calc-results-title">
      <div className="panel-heading"><h2 id="calc-results-title">{result.mode === 'actual' ? 'Actual usage costing' : 'Calculation results'}</h2></div>
      {stale && <p className="calc-help" role="status">Inputs changed. Run the calculation to update these results.</p>}
      <dl className="calc-metrics">
        {metrics.map(({ label, value }) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      {result.stockCostCentavos === null && <p className="calc-shortage" role="status">
        The available stock did not cover every requested item in this estimate.
      </p>}
      {result.mode === 'actual' ? (
        result.film.length > 0 && <CatalogRows label="Actual film usage">
          <thead><tr><th scope="col">Film</th><th scope="col">Stock source</th><th scope="col">Length drawn</th><th scope="col">Cost</th></tr></thead>
          <tbody>{result.film.map((item) => <tr key={item.type + ':' + item.id}>
            <th scope="row">{item.name}</th><td>{sourceName(item.type, item.id)}</td>
            <td>{length(item.lengthMm)}</td><td>{formatPesos(item.costCentavos)}</td>
          </tr>)}</tbody>
        </CatalogRows>
      ) : (
        <>
          <p className="calc-help">Padded cut area before waste {formatArea(result.cutAreaMm2)}. The stock layout uses rectangular shelf packing.</p>
          {result.films.map((film) => <FilmDetails key={film.id} film={film} />)}
        </>
      )}
      <SupplyResults supplies={result.supplies} />
    </section>
  );
}
