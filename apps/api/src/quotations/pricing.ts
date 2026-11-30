import { createHash } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import { roundCentavos } from '@tint/calculation-engine';
import { serviceCoverage, windowPositions } from '@tint/shared-types';
import type {
  CalculatorStock, PlannedCalculation, QuotationEstimate, QuotationInput, QuotationLineEstimate,
  QuotationMaterialSnapshot, QuotationSnapshot, QuotationTotals,
} from '@tint/shared-types';
import { getCalculatorStock } from '../calculator/stock.js';
import type { DatabaseConnection } from '../database/connection.js';
import { customers, customerVehicles } from '../database/customers-schema.js';
import { materials, suppliers } from '../database/materials-schema.js';
import { servicePackages } from '../database/services-schema.js';
import { vehicleVariants } from '../database/vehicles-schema.js';
import { evaluateService, getServicePackage, readPricingDefaults } from '../services/service.js';
import { getVariant } from '../vehicles/service.js';

type Db = DatabaseConnection['db'];

export class QuotationError extends Error {
  constructor(readonly status: 400 | 404 | 409, message: string) { super(message); }
}

export function quotationSubject(db: Db, input: QuotationInput) {
  const customer = db.select({ id: customers.id, name: customers.name }).from(customers).where(eq(customers.id, input.customerId)).get();
  if (!customer) throw new QuotationError(400, 'Choose an existing customer.');
  const vehicle = input.customerVehicleId === null ? undefined : db.select().from(customerVehicles).where(and(
    eq(customerVehicles.customerId, input.customerId), eq(customerVehicles.id, input.customerVehicleId),
  )).get();
  if (input.customerVehicleId !== null && !vehicle) throw new QuotationError(400, 'Choose a vehicle registered to this customer.');

  const templateId = input.templateId ?? vehicle?.variantId ?? null;
  if (templateId !== null) {
    const template = db.select({ yearFrom: vehicleVariants.yearFrom, yearTo: vehicleVariants.yearTo })
      .from(vehicleVariants).where(eq(vehicleVariants.id, templateId)).get();
    if (!template) throw new QuotationError(400, 'Choose an existing measurement template.');
    if (vehicle?.year != null && (vehicle.year < template.yearFrom || vehicle.year > template.yearTo)) {
      throw new QuotationError(400, 'The customer vehicle’s model year must fit the measurement template.');
    }
  }

  const ids = input.lines.map(({ packageId }) => packageId);
  const packages = db.select({ id: servicePackages.id }).from(servicePackages).where(inArray(servicePackages.id, ids)).all();
  if (packages.length !== ids.length) throw new QuotationError(400, 'Choose existing service packages.');
  return { customer, vehicle, templateId };
}

function afterEstimatedDraw(stock: CalculatorStock, plan: PlannedCalculation): CalculatorStock {
  const lengths = new Map<number, number>();
  const usedRemnants = new Set<number>();
  for (const { plans } of plan.films) {
    for (const piece of plans) {
      if (piece.type === 'roll') lengths.set(piece.id, piece.drawLengthMm);
      else usedRemnants.add(piece.id);
    }
  }
  const amounts = new Map<number, number>();
  for (const { lots } of plan.supplies) {
    for (const { id, quantityBase } of lots) amounts.set(id, (amounts.get(id) ?? 0) + quantityBase);
  }
  return {
    ...stock,
    rolls: stock.rolls.map((row) => ({ ...row, availableBase: row.availableBase - (lengths.get(row.id) ?? 0) }))
      .filter(({ availableBase }) => availableBase > 0),
    remnants: stock.remnants.filter(({ id }) => !usedRemnants.has(id)),
    supplyLots: stock.supplyLots.map((row) => ({ ...row, availableBase: row.availableBase - (amounts.get(row.id) ?? 0) }))
      .filter(({ availableBase }) => availableBase > 0),
  };
}

function materialSnapshots(db: Db, plan: PlannedCalculation): QuotationMaterialSnapshot[] {
  const ids = [...plan.films.map(({ id }) => id), ...plan.supplies.map(({ materialId }) => materialId)];
  if (!ids.length) return [];
  return db.select({
    id: materials.id, code: materials.code, name: materials.name, supplier: suppliers.name,
    purchaseCostCentavos: materials.purchaseCostCentavos, purchaseQuantityBase: materials.purchaseQuantityBase,
    stockUnit: materials.stockUnit, rollWidthMm: materials.rollWidthMm,
  }).from(materials).leftJoin(suppliers, eq(materials.supplierId, suppliers.id))
    .where(inArray(materials.id, ids)).orderBy(materials.id).all();
}

function sum(values: number[]) {
  return roundCentavos(values.reduce((total, amount) => total + BigInt(amount), 0n), 1n);
}

function totalsFor(lines: QuotationLineEstimate[]): QuotationTotals {
  const listCentavos = sum(lines.map(({ estimate }) => estimate.price.listCentavos));
  const discountCentavos = sum(lines.map(({ estimate }) => estimate.price.discountCentavos));
  const costCentavos = sum(lines.map(({ estimate }) => estimate.cost.totalCentavos));
  const sellingCentavos = listCentavos - discountCentavos;
  const profitCentavos = sellingCentavos - costCentavos;
  const estimates = lines.map(({ plan }) => plan.stockCostCentavos);
  return {
    listCentavos, discountCentavos, sellingCentavos, costCentavos, profitCentavos,
    markupBasisPoints: costCentavos ? roundCentavos(BigInt(profitCentavos) * 10_000n, BigInt(costCentavos)) : null,
    marginBasisPoints: sellingCentavos ? roundCentavos(BigInt(profitCentavos) * 10_000n, BigInt(sellingCentavos)) : null,
    stockMaterialCentavos: estimates.some((amount) => amount === null) ? null : sum(estimates.map((amount) => amount ?? 0)),
  };
}

export function estimateQuotation(db: Db, input: QuotationInput): QuotationEstimate {
  return db.transaction((tx) => {
    const subject = quotationSubject(tx, input);
    const pricingDefaults = readPricingDefaults(tx);
    const variant = subject.templateId === null ? null : getVariant(tx, subject.templateId);
    const registeredVehicle = subject.vehicle;
    const vehicle = registeredVehicle ? {
      label: [registeredVehicle.year, registeredVehicle.make, registeredVehicle.model].filter(Boolean).join(' '),
      plate: registeredVehicle.plate,
    } : variant ? {
      label: [variant.makeName, variant.modelName, variant.name,
        variant.yearFrom === variant.yearTo ? variant.yearFrom : variant.yearFrom + '-' + variant.yearTo].filter(Boolean).join(' '),
      plate: null,
    } : null;

    let stock = getCalculatorStock(tx);
    const lines = input.lines.map(({ packageId, discount }): QuotationLineEstimate => {
      const service = getServicePackage(tx, packageId);
      const { preview, windows, calculator, labor } = evaluateService(
        tx, { draft: service, vehicleId: subject.templateId, discount }, { defaults: pricingDefaults, stock },
      );
      stock = afterEstimatedDraw(stock, calculator);
      return {
        service, discount, coverage: service.positions.length
          ? service.positions.map((position) => windowPositions[position]).join(', ') : serviceCoverage[service.coverage],
        estimate: preview, labor, windows, plan: calculator, materials: materialSnapshots(tx, calculator),
      };
    });

    const { shopName, shopContact, validUntil, terms, warranty } = input;
    const snapshot: QuotationSnapshot = {
      schemaVersion: 1, customer: subject.customer, customerVehicleId: registeredVehicle?.id ?? null, vehicle, templateId: subject.templateId,
      offer: { shopName, shopContact, validUntil, terms, warranty }, pricingDefaults, lines, totals: totalsFor(lines),
    };
    const token = createHash('sha256').update(JSON.stringify({ input, snapshot })).digest('hex');
    return { snapshot, token };
  });
}
