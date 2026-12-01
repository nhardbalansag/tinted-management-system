import { and, asc, count, eq, inArray, or, sql } from 'drizzle-orm';
import { calculateFilmPlan, calculateServiceCosts, calculateServicePrice } from '@tint/calculation-engine';
import type { CalculatorStock, EstimateWindow, PricingDefaults, PricingRule, ServiceInput, ServiceOptions, ServicePackage, ServicePreview, ServicePreviewInput } from '@tint/shared-types';
import { getCalculatorStock } from '../calculator/stock.js';
import { offset, search } from '../catalog-query.js';
import type { DatabaseConnection } from '../database/connection.js';
import { materials } from '../database/materials-schema.js';
import {
  laborRates, pricingDefaults, serviceMaterials, servicePackages, serviceVehiclePrices, serviceWindows,
} from '../database/services-schema.js';
import { vehicleMakes, vehicleModels, vehicleVariants } from '../database/vehicles-schema.js';
import { getVariant } from '../vehicles/service.js';

type Db = DatabaseConnection['db'];

export class ServiceError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) { super(message); }
}

const unpackRule = (method: PricingRule['method'] | null, value: number | null): PricingRule | null =>
  method === null || value === null ? null : { method, value };

export function readPricingDefaults(db: Db): PricingDefaults {
  const row = db.select().from(pricingDefaults).where(eq(pricingDefaults.id, 1)).get();
  if (!row) throw new Error('Pricing defaults are missing.');
  const { method, value, minimumProfitCentavos, maxDiscountBasisPoints, roundingCentavos } = row;
  return { rule: { method, value }, minimumProfitCentavos, maxDiscountBasisPoints, roundingCentavos };
}

export function listServicePackages(db: Db, query: { q: string; page: number; pageSize: number }) {
  const where = search(query.q, servicePackages.name, servicePackages.description);
  const rows = db.select({
    id: servicePackages.id, name: servicePackages.name, description: servicePackages.description, coverage: servicePackages.coverage,
    laborMinutes: servicePackages.laborMinutes, priceMethod: servicePackages.priceMethod, priceValue: servicePackages.priceValue,
  }).from(servicePackages).where(where).orderBy(sql`lower(${servicePackages.name})`, asc(servicePackages.id))
    .limit(query.pageSize).offset(offset(query)).all();
  const items = rows.map(({ priceMethod, priceValue, ...row }) => ({ ...row, rule: unpackRule(priceMethod, priceValue) }));
  const total = db.select({ total: count() }).from(servicePackages).where(where).get()?.total ?? 0;
  return { items, total, page: query.page, pageSize: query.pageSize };
}

export function getServicePackage(db: Db, id: number): ServicePackage {
  return db.transaction((tx) => {
    const row = tx.select().from(servicePackages).where(eq(servicePackages.id, id)).get();
    if (!row) throw new ServiceError(404, 'The service package was not found.');
    const { priceMethod, priceValue, overheadType, overheadValue, ...data } = row;
    const positions = tx.select({ position: serviceWindows.position }).from(serviceWindows).where(eq(serviceWindows.packageId, id))
      .orderBy(asc(serviceWindows.position)).all().map(({ position }) => position);
    const consumables = tx.select({ materialId: serviceMaterials.materialId, quantityBase: serviceMaterials.quantityBase })
      .from(serviceMaterials).where(eq(serviceMaterials.packageId, id)).orderBy(asc(serviceMaterials.materialId)).all();
    const vehicleRates = tx.select({ vehicleId: serviceVehiclePrices.vehicleId, method: serviceVehiclePrices.method, value: serviceVehiclePrices.value })
      .from(serviceVehiclePrices).where(eq(serviceVehiclePrices.packageId, id)).orderBy(asc(serviceVehiclePrices.vehicleId)).all()
      .map(({ vehicleId, method, value }) => ({ vehicleId, rule: { method, value } }));

    return { ...data, positions, consumables, vehicleRates, rule: unpackRule(priceMethod, priceValue),
      overhead: { type: overheadType, value: overheadValue } };
  });
}

export function saveServicePackage(db: Db, input: ServiceInput, previous?: { id: number; revision: number }) {
  const { positions, consumables, vehicleRates, rule, overhead, ...data } = input;
  return db.transaction((tx) => {
    if (input.filmId !== null && !tx.select({ id: materials.id }).from(materials)
      .where(and(eq(materials.id, input.filmId), eq(materials.kind, 'film'))).get()) {
      throw new ServiceError(400, 'Choose a tint film from Materials.');
    }
    const supplyIds = consumables.map(({ materialId }) => materialId);
    if (supplyIds.length && tx.select({ id: materials.id }).from(materials)
      .where(and(inArray(materials.id, supplyIds), eq(materials.kind, 'supply'))).all().length !== supplyIds.length) {
      throw new ServiceError(400, 'Choose consumable materials from Materials.');
    }

    const metadata = { ...data, priceMethod: rule?.method ?? null, priceValue: rule?.value ?? null,
      overheadType: overhead.type, overheadValue: overhead.value };
    let id: number;
    if (previous) {
      id = previous.id;
      const row = tx.select({ revision: servicePackages.revision }).from(servicePackages).where(eq(servicePackages.id, id)).get();
      if (!row) throw new ServiceError(404, 'The service package was not found.');
      if (row.revision !== previous.revision) throw new ServiceError(409, 'This package changed in another session. Reopen it to load the latest version.');
      tx.update(servicePackages).set({ ...metadata, revision: row.revision + 1 }).where(eq(servicePackages.id, id)).run();
      tx.delete(serviceWindows).where(eq(serviceWindows.packageId, id)).run();
      tx.delete(serviceMaterials).where(eq(serviceMaterials.packageId, id)).run();
      tx.delete(serviceVehiclePrices).where(eq(serviceVehiclePrices.packageId, id)).run();
    } else {
      id = tx.insert(servicePackages).values(metadata).returning({ id: servicePackages.id }).get().id;
    }
    if (positions.length) tx.insert(serviceWindows).values(positions.map((position) => ({ packageId: id, position }))).run();
    if (consumables.length) tx.insert(serviceMaterials).values(consumables.map((line) => ({ packageId: id, ...line }))).run();
    if (vehicleRates.length) tx.insert(serviceVehiclePrices).values(vehicleRates.map(({ vehicleId, rule }) => ({ packageId: id, vehicleId, ...rule }))).run();
    return { id };
  }, { behavior: 'immediate' });
}

export function getServiceOptions(db: Db): ServiceOptions {
  const materialRows = db.select({ id: materials.id, code: materials.code, name: materials.name, kind: materials.kind, stockUnit: materials.stockUnit })
    .from(materials).where(or(eq(materials.kind, 'film'), eq(materials.kind, 'supply')))
    .orderBy(sql`lower(${materials.name})`, asc(materials.id)).all();
  const vehicles = db.select({
    id: vehicleVariants.id, name: vehicleVariants.name, yearFrom: vehicleVariants.yearFrom, yearTo: vehicleVariants.yearTo,
    body: vehicleVariants.body, makeName: vehicleMakes.name, modelName: vehicleModels.name,
  }).from(vehicleVariants).innerJoin(vehicleModels, eq(vehicleModels.id, vehicleVariants.modelId))
    .innerJoin(vehicleMakes, eq(vehicleMakes.id, vehicleModels.makeId)).orderBy(
      sql`lower(${vehicleMakes.name})`, sql`lower(${vehicleModels.name})`, asc(vehicleVariants.yearFrom), asc(vehicleVariants.id),
    ).all();
  return {
    films: materialRows.flatMap(({ id, name, code, kind }) => kind === 'film' ? [{ id, code, name }] : []),
    supplies: materialRows.flatMap(({ id, name, code, kind, stockUnit }) => kind === 'supply' ? [{ id, code, name, stockUnit }] : []),
    laborRates: db.select().from(laborRates).orderBy(sql`lower(${laborRates.name})`, asc(laborRates.id)).all(),
    vehicles,
  };
}

function serviceWindowsFor(db: Db, draft: ServiceInput, vehicleId: number | null): EstimateWindow[] {
  const vehicle = vehicleId === null ? undefined : getVariant(db, vehicleId);
  if (draft.coverage === 'none') return [];
  if (!vehicle) throw new ServiceError(400, 'Choose a vehicle template to estimate window coverage.');
  const windows = vehicle.windows.filter((window) => (draft.includeOptional || !window.optional)
    && (draft.coverage === 'all' || draft.positions.includes(window.position)));
  if (!windows.length) throw new ServiceError(400, 'The selected vehicle has no measurements for this window coverage.');
  return windows.map((window) => {
    const filmId = draft.filmId ?? window.filmId;
    if (filmId === null) throw new ServiceError(400, 'Choose a package film or assign a film to ' + window.name + ' in Vehicles.');
    const { name, widthMm, heightMm, quantity, allowanceMm } = window;
    return { name, widthMm, heightMm, quantity, allowanceMm, filmId, allowRotation: draft.allowRotation,
      windowId: window.id, position: window.position };
  });
}

export function evaluateService(db: Db, { draft, vehicleId, discount }: ServicePreviewInput, context?: {
  defaults: PricingDefaults; stock: CalculatorStock;
}) {
  const defaults = context?.defaults ?? readPricingDefaults(db);
  const windows = serviceWindowsFor(db, draft, vehicleId);
  const calculator = calculateFilmPlan({
    mode: 'template', windows, supplies: draft.consumables, wasteBasisPoints: draft.wasteBasisPoints,
    minOffcutEdgeMm: 100, useRemnants: true,
  }, context?.stock ?? getCalculatorStock(db));
  const labor = draft.laborRateId === null ? undefined : db.select().from(laborRates).where(eq(laborRates.id, draft.laborRateId)).get();
  if (draft.laborRateId !== null && !labor) throw new ServiceError(400, 'Choose an existing labor rate.');

  const supplyCentavos = calculator.supplies.reduce((sum, item) => sum + item.catalogCostCentavos, 0);
  const cost = calculateServiceCosts({
    filmCentavos: calculator.catalogCostCentavos - supplyCentavos,
    supplyCentavos,
    hourlyCentavos: labor?.hourlyCentavos ?? 0,
    laborMinutes: draft.laborMinutes,
    equipmentCentavos: draft.equipmentCentavos,
    additionalCentavos: draft.additionalCentavos,
    overhead: draft.overhead,
  });
  const vehicleRule = draft.vehicleRates.find((rate) => rate.vehicleId === vehicleId)?.rule;
  const preview: ServicePreview = {
    cost, price: calculateServicePrice(cost.totalCentavos, vehicleRule ?? draft.rule ?? defaults.rule, defaults, discount),
    ruleSource: vehicleRule ? 'vehicle' : draft.rule ? 'package' : 'default',
    windowPieces: windows.reduce((sum, window) => sum + window.quantity, 0),
    glassAreaMm2: calculator.glassAreaMm2,
    stockMaterialCentavos: calculator.stockCostCentavos,
    shortages: [
      ...calculator.films.filter(({ unplaced }) => unplaced.length).map(({ name, unplaced }) => name + ' · ' + unplaced.length + ' unplaced'),
      ...calculator.supplies.filter(({ stockCostCentavos }) => stockCostCentavos === null).map(({ name }) => name + ' · short stock'),
    ],
  };
  return { preview, windows, calculator, labor: labor ?? null };
}

export function previewService(db: Db, input: ServicePreviewInput): ServicePreview {
  return evaluateService(db, input).preview;
}
