import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, mkdtempDisposableSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Database from 'better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { businessDefaults, units as unitDefinitions } from '@tint/shared-types';
import type {
  ActualCalculation, AuditEntry, CalculatorOptions, CashEntry, CashTotals, CatalogPage, CustomerProfile, CustomerServiceEntry, CustomerSummary, CustomerVehicleInput,
  CutPlan, Expense, ExpenseInput, FinancialReport, JobAccount, PaymentInput, PaymentRefundInput, PurchaseAccount,
  InventoryLot, InventoryMovement, InventoryReceiptDetail, InventoryRemnant, InventoryReservation, InventorySummary, JobCompletionInput, JobDetail,
  Material, MaterialInput, PlannedCalculation, QuotationDetail, QuotationEstimate, QuotationInput, QuotationVersion,
  ReceiptInput, ServiceInput, ServicePackage, ServicePreview, StockMovementInput,
  SupplierInput, VehiclePatternFile, VehicleVariant, VehicleVariantInput, VehicleVariantSummary,
} from '@tint/shared-types';
import { cutPlanExportSchema, vehiclePatternFileSchema } from '@tint/validation';
import { createApp } from '../apps/api/src/app.js';
import { AuthenticationBusy, createOwner, resetOwnerPassword, signInOwner } from '../apps/api/src/auth.js';
import { restoreSnapshot, workspaceApplicationId } from '../apps/api/src/database/backups.js';
import { openDatabase } from '../apps/api/src/database/connection.js';
import type { DatabaseConnection } from '../apps/api/src/database/connection.js';
import { applyMigrations } from '../apps/api/src/database/migrations.js';
import {
  auditLogs, customers, customerServiceHistory, customerVehicles, expenseCategories, expenses, filmRemnants, inventoryLots, materialCategories, materials,
  paymentRefunds, payments, pricingDefaults, purchases,
  jobCompletions, jobCutPlans, jobOrders, jobReversals, laborRates, quotationVersions, quotations, servicePackages, sessions, settings, stockMovements,
  stockReservations, supplierPayments, supplierRefunds, suppliers,
  units, users, vehicleMakes, vehicleModels, vehicleWindows,
} from '../apps/api/src/database/schema.js';

import { recordPayment } from '../apps/api/src/finance/accounts.js';
import { recordOutgoing, recordReceipt, reverseMovement } from '../apps/api/src/inventory/service.js';
import { changeJob, convertQuotation } from '../apps/api/src/jobs/service.js';
import { completeJob, reverseJob } from '../apps/api/src/jobs/completion.js';
import { getCutPlan } from '../apps/api/src/jobs/cut-plan.js';
import { estimateQuotation } from '../apps/api/src/quotations/pricing.js';
import { decideQuotation, issueQuotation, reviseQuotation, saveQuotation } from '../apps/api/src/quotations/service.js';
import { saveServicePackage } from '../apps/api/src/services/service.js';
import { getVariant, saveVariant } from '../apps/api/src/vehicles/service.js';

const origin = 'http://127.0.0.1:5173';
const credentials = { email: 'owner@example.test', password: 'a test-only passphrase' };
let directory: ReturnType<typeof mkdtempDisposableSync>;
let databasePath: string;
let connection: DatabaseConnection;
let server: Server | undefined;

beforeEach(() => {
  directory = mkdtempDisposableSync(join(tmpdir(), 'tint-api-test-'));
  databasePath = join(directory.path, 'fixture.sqlite');
  connection = openDatabase(databasePath, { create: true });
  applyMigrations(connection);
});

async function stopApi() {
  if (!server) return;
  const activeServer = server;
  await new Promise<void>((resolve, reject) => activeServer.close((error) => error ? reject(error) : resolve()));
  server = undefined;
}

afterEach(async () => {
  await stopApi();
  if (connection.sqlite.open) connection.sqlite.close();
  directory.remove();
});

async function startApi(browserOrigin = origin) {
  server = createApp({ connection, origin: browserOrigin }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not start the test API.');
  const base = 'http://127.0.0.1:' + address.port;
  return (path: string, init?: RequestInit) => fetch(base + '/api' + path, init);
}

function loginRequest(input = credentials, requestOrigin = origin) {
  return {
    method: 'POST',
    headers: { origin: requestOrigin, 'content-type': 'application/json' },
    body: JSON.stringify(input),
  };
}

describe('SQLite and the Express API', () => {
  it('reapplies migrations across reopen and enforces WAL, defaults and foreign keys', async () => {
    expect(connection.sqlite.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(connection.sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(() => connection.db.insert(sessions).values({
      tokenDigest: 'orphan', userId: 123, expiresAt: 1,
    }).run()).toThrow(/FOREIGN KEY/);

    await createOwner(connection.db, credentials);
    connection.sqlite.close();
    connection = openDatabase(databasePath);
    applyMigrations(connection);
    expect(connection.db.select().from(settings).all()).toEqual([{ id: 1, ...businessDefaults }]);
    const owner = connection.db.select().from(users).get();
    expect(owner?.email).toBe(credentials.email);
    expect(owner?.passwordHash).toMatch(/^scrypt-v1:[a-f0-9]{32}:[a-f0-9]{128}$/);
    await expect(createOwner(connection.db, { ...credentials, email: 'second@example.test' }))
      .rejects.toThrow(/already exists/);
    expect(() => connection.sqlite.exec(
      "INSERT INTO users VALUES (2, 'third@example.test', 'test hash', 0)",
    )).toThrow(/CHECK/);
    const migrations = connection.sqlite.prepare('SELECT COUNT(*) AS count FROM __drizzle_migrations').get();
    expect(migrations).toEqual({ count: 12 });
  });

  it('reports readiness, denies anonymous access, and returns public JSON errors', async () => {
    const api = await startApi();
    const health = await api('/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok', database: 'ready' });
    expect(await api('/workspace/settings').then((response) => response.status)).toBe(401);
    expect(await api('/missing').then((response) => response.json())).toEqual({ error: 'API route not found.' });
    expect(await api('/auth/login', { ...loginRequest(), body: '{' }).then((response) => response.status))
      .toBe(400);
    expect(await api('/auth/login', { method: 'POST' }).then((response) => response.status)).toBe(403);

    connection.db.delete(settings).run();
    const unavailable = await api('/health');
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ status: 'unavailable', database: 'unavailable' });
  });

  it('authenticates, stores only a session digest and revokes the cookie at sign-out', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    const badLogin = await api('/auth/login', loginRequest({ ...credentials, password: 'incorrect' }));
    expect(badLogin.status).toBe(401);
    expect(badLogin.headers.has('set-cookie')).toBe(false);
    const unknown = await api('/auth/login', loginRequest({ ...credentials, email: 'unknown@example.test' }));
    expect(await unknown.json()).toEqual(await badLogin.json());
    expect(await api('/auth/login', loginRequest(credentials, 'http://localhost:5173')).then((r) => r.status))
      .toBe(403);

    const accepted = await api('/auth/login', loginRequest());
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toEqual({ id: 1, email: credentials.email });
    const setCookie = accepted.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^tint_session=[A-Za-z0-9_-]{43};/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Max-Age=28800');
    const cookie = setCookie.split(';')[0] ?? '';
    const row = connection.db.select().from(sessions).get();
    expect(row?.tokenDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(row?.tokenDigest).not.toBe(cookie.split('=')[1]);

    const authenticated = await api('/workspace/settings', { headers: { cookie } });
    expect(authenticated.headers.get('cache-control')).toBe('no-store');
    expect(await authenticated.json()).toEqual(businessDefaults);

    await stopApi();
    connection.sqlite.close();
    connection = openDatabase(databasePath);
    const restarted = await startApi();
    expect(await restarted('/auth/session', { headers: { cookie } }).then((r) => r.status)).toBe(200);

    const signedOut = await restarted('/auth/logout', { method: 'POST', headers: { cookie, origin } });
    expect(signedOut.status).toBe(204);
    expect(signedOut.headers.get('set-cookie')).toMatch(/^tint_session=;/);
    expect(connection.db.select().from(sessions).all()).toEqual([]);
    expect(await restarted('/auth/session', { headers: { cookie } }).then((r) => r.status)).toBe(401);
  });

  it('limits repeated sign-in failures', async () => {
    const api = await startApi();
    const malformed = loginRequest({ email: 'invalid', password: 'example' });
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(await api('/auth/login', malformed).then((r) => r.status)).toBe(400);
    }
    const limited = await api('/auth/login', malformed);
    expect(limited.status).toBe(429);
    expect(limited.headers.has('retry-after')).toBe(true);
  });

  it('rejects expired sessions and applies the secure cookie flags on HTTPS origins', async () => {
    await createOwner(connection.db, credentials);
    const httpsOrigin = 'https://tint.example';
    const api = await startApi(httpsOrigin);
    const login = await api('/auth/login', loginRequest(credentials, httpsOrigin));
    const setCookie = login.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^__Host-tint_session=/);
    expect(setCookie).toContain('; Secure');
    const cookie = setCookie.split(';')[0] ?? '';
    expect(await api('/auth/session', { headers: { cookie } }).then((r) => r.status)).toBe(200);
    connection.db.update(sessions).set({ expiresAt: Date.now() - 1 }).run();
    expect(await api('/auth/session', { headers: { cookie } }).then((r) => r.status)).toBe(401);
  });
});

describe('materials catalog', () => {
  it('upgrades a TM0 database and preserves its owner, sessions and settings on replay', () => {
    const baseline = join(directory.path, 'tm0-migrations');
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    copyFileSync(new URL('0000_foundation.sql', original), join(baseline, '0000_foundation.sql'));
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries: journal.entries.slice(0, 1) }));

    const upgrade = openDatabase(join(directory.path, 'upgrade.sqlite'), { create: true });
    try {
      migrate(upgrade.db, { migrationsFolder: baseline });
      upgrade.db.insert(users).values({
        id: 1, email: 'legacy@example.test', passwordHash: 'test fixture', createdAt: 100,
      }).run();
      upgrade.db.insert(sessions).values({ userId: 1, tokenDigest: 'existing-session', expiresAt: 1234 }).run();
      upgrade.db.update(settings).set({ timezone: 'Asia/Singapore' }).run();

      applyMigrations(upgrade);
      applyMigrations(upgrade);
      expect(upgrade.db.select().from(users).get()).toMatchObject({ email: 'legacy@example.test' });
      expect(upgrade.db.select().from(sessions).get()).toMatchObject({ tokenDigest: 'existing-session' });
      expect(upgrade.db.select().from(settings).get()).toMatchObject({ currency: 'PHP', timezone: 'Asia/Singapore' });
      expect(upgrade.db.select().from(materialCategories).all()).toHaveLength(3);
      expect(upgrade.db.select().from(units).all().map(({ code }) => code).sort()).toEqual(Object.keys(unitDefinitions).sort());
      expect(upgrade.db.select().from(materials).all()).toEqual([]);
    } finally {
      upgrade.sqlite.close();
    }
  });

  it('persists catalog CRUD with protected records, unit checks and authoritative costing', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    expect((await api('/materials')).status).toBe(401);
    expect((await api('/materials/options')).status).toBe(401);
    expect((await api('/materials/suppliers', { method: 'POST', headers: { origin } })).status).toBe(401);
    const login = await api('/auth/login', loginRequest());
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const call = (path: string, method = 'GET', body?: object) => api('/materials' + path, {
      method, headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });

    const category = await call('/categories', 'POST', { name: 'Premium films' });
    expect(category.status).toBe(201);
    const { id: categoryId } = await category.json();
    expect((await call('/categories', 'POST', { name: 'premium films' })).status).toBe(409);

    const supplierInput: SupplierInput = {
      name: 'Film Source', contactName: 'Test contact', email: 'orders@example.test', phone: '', notes: '',
    };
    const supplier = await call('/suppliers', 'POST', supplierInput);
    expect(supplier.status).toBe(201);
    const { id: supplierId } = await supplier.json();
    expect((await call('/suppliers/' + supplierId, 'PUT', { ...supplierInput, name: 'Film Direct' })).status).toBe(204);

    const film: MaterialInput = {
      name: 'Ceramic 20%', code: ' tf-0001 ', kind: 'film', brand: 'Test brand', categoryId, supplierId,
      stockUnit: 'mm', purchaseUnit: 'roll', purchaseQuantityBase: 30000, purchaseCostCentavos: 900000,
      lowStockThresholdBase: 5000, rollWidthMm: 1520, filmType: 'nanoCeramic', vltBasisPoints: 2000,
      warrantyMonths: 60,
    };
    expect((await call('/', 'POST', { ...film, stockUnit: 'ml' })).status).toBe(400);
    expect((await call('/', 'POST', { ...film, lowStockThresholdBase: -1 })).status).toBe(400);
    expect((await call('/', 'POST', { ...film, vltBasisPoints: 10001 })).status).toBe(400);
    expect((await call('/', 'POST', { ...film, categoryId: 9999 })).status).toBe(400);
    const created = await call('/', 'POST', film);
    expect(created.status).toBe(201);
    const { id } = await created.json();
    expect((await call('/', 'POST', film)).status).toBe(409);
    expect((await call('/categories/' + categoryId, 'DELETE')).status).toBe(409);
    expect((await call('/suppliers/' + supplierId, 'DELETE')).status).toBe(409);

    const supply: MaterialInput = {
      ...film, name: 'Application solution', code: 'SUP-1', kind: 'supply', stockUnit: 'ml', purchaseUnit: 'l',
      purchaseQuantityBase: 5000, purchaseCostCentavos: 40000, lowStockThresholdBase: null,
      rollWidthMm: null, filmType: null, vltBasisPoints: null, warrantyMonths: null,
    };
    expect((await call('/', 'POST', { ...supply, purchaseUnit: 'm' })).status).toBe(400);
    expect((await call('/', 'POST', supply)).status).toBe(201);
    const equipment: MaterialInput = {
      ...supply, name: 'Heat gun', code: 'EQ-1', kind: 'equipment', stockUnit: 'piece', purchaseUnit: 'piece',
      purchaseQuantityBase: 1, purchaseCostCentavos: 120000,
    };
    expect((await call('/', 'POST', equipment)).status).toBe(201);
    expect((await call('/', 'POST', { ...equipment, code: 'EQ-2', stockUnit: 'ml' })).status).toBe(400);

    const result: CatalogPage<Material> = await call('/?q=%25&kind=film&pageSize=1').then((response) => response.json());
    expect(result.total).toBe(1);
    expect(result.items[0]).toMatchObject({
      code: 'TF-0001',
      supplierName: 'Film Direct',
      costing: { unitCostCentavos: 30000, areaMm2: 45600000, costPerSquareMeterCentavos: 19737 },
    });
    const page: CatalogPage<Material> = await call('/?pageSize=1&page=2').then((response) => response.json());
    expect(page.total).toBe(3);
    expect(page.items[0]?.id).toBe(id);

    expect((await call('/' + id, 'PUT', { ...film, purchaseCostCentavos: 1200000 })).status).toBe(204);
    const recosted: CatalogPage<Material> = await call('/?kind=film').then((response) => response.json());
    expect(recosted.items[0]?.costing).toMatchObject({ unitCostCentavos: 40000, costPerSquareMeterCentavos: 26316 });
    expect((await call('/' + id, 'DELETE')).status).toBe(204);
    expect((await call('/' + id, 'DELETE')).status).toBe(404);
    expect((await call('/categories/' + categoryId, 'PUT', { name: 'Shop materials' })).status).toBe(204);
    expect((await call('/categories?q=Shop+materials').then((response) => response.json())).items)
      .toEqual([{ id: categoryId, name: 'Shop materials' }]);
    expect((await call('/categories/' + categoryId, 'DELETE')).status).toBe(409);

    for (const item of connection.db.select().from(materials).all()) {
      expect((await call('/' + item.id, 'DELETE')).status).toBe(204);
    }
    expect((await call('/categories/' + categoryId, 'DELETE')).status).toBe(204);
    expect((await call('/suppliers/' + supplierId, 'DELETE')).status).toBe(204);
    expect((await call('/suppliers?q=Film+Direct').then((response) => response.json())).total).toBe(0);
  });
});

describe('inventory ledger', () => {
  it('upgrades a stocked catalog from TM1 without inventing inventory', () => {
    const baseline = join(directory.path, 'tm1-migrations');
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    const entries = journal.entries.slice(0, 2) as { tag: string }[];
    for (const { tag } of entries) copyFileSync(new URL(tag + '.sql', original), join(baseline, tag + '.sql'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));

    const upgrade = openDatabase(join(directory.path, 'tm2-upgrade.sqlite'), { create: true });
    try {
      migrate(upgrade.db, { migrationsFolder: baseline });
      const id = upgrade.db.insert(materials).values({
        code: 'TM1-01', name: 'Legacy solution', categoryId: 2, brand: '', kind: 'supply', stockUnit: 'ml',
        purchaseUnit: 'l', purchaseQuantityBase: 1000, purchaseCostCentavos: 1100, lowStockThresholdBase: 500,
      }).returning({ id: materials.id }).get().id;
      applyMigrations(upgrade);
      applyMigrations(upgrade);
      expect(upgrade.db.select().from(materials).get()).toMatchObject({ id, lowStockThresholdBase: 500 });
      expect(upgrade.db.select().from(inventoryLots).all()).toEqual([]);
      expect(upgrade.db.select().from(stockMovements).all()).toEqual([]);
    } finally {
      upgrade.sqlite.close();
    }
  });

  it('posts atomic receipts, reconciles lot and remnant values, and reverses corrections', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    expect((await api('/inventory/summary')).status).toBe(401);
    const login = await api('/auth/login', loginRequest());
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const call = (path: string, method = 'GET', body?: object) => api(path, {
      method, headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const film: MaterialInput = {
      code: 'FILM-01', name: 'Ledger ceramic', kind: 'film', brand: '', categoryId: 1, supplierId: null,
      stockUnit: 'mm', purchaseUnit: 'roll', purchaseQuantityBase: 30000, purchaseCostCentavos: 900000,
      lowStockThresholdBase: 34000, filmType: 'ceramic', rollWidthMm: 1520, vltBasisPoints: 2000, warrantyMonths: null,
    };
    const supply: MaterialInput = {
      ...film, code: 'SUP-01', name: 'Ledger solution', kind: 'supply', stockUnit: 'ml', purchaseUnit: 'l',
      categoryId: 2, purchaseQuantityBase: 5000, purchaseCostCentavos: 40000, lowStockThresholdBase: null,
      filmType: null, rollWidthMm: null, vltBasisPoints: null,
    };
    const filmId = connection.db.insert(materials).values(film).returning({ id: materials.id }).get().id;
    const supplyId = connection.db.insert(materials).values(supply).returning({ id: materials.id }).get().id;
    const supplierId = (await (await call('/materials/suppliers', 'POST', {
      name: 'Receipt supplier', contactName: '', email: '', phone: '', notes: '',
    })).json()).id;
    const filmLine = { materialId: filmId, quantityBase: 30000, widthMm: 1520, rollCount: 2, costCentavos: 1800001 };
    const liquidLine = { materialId: supplyId, quantityBase: 5000, widthMm: null, rollCount: 1, costCentavos: 40000 };
    const receipt: ReceiptInput = {
      requestId: randomUUID(), source: 'purchase', supplierId, receivedOn: '2026-11-30',
      reference: 'Invoice 80', note: '', lines: [filmLine, liquidLine],
    };
    const postReceipt = (input: ReceiptInput) => call('/inventory/purchases', 'POST', input);
    const bad = await postReceipt({ ...receipt, lines: [filmLine, { ...liquidLine, rollCount: 2 }] });
    expect(bad.status).toBe(400);
    expect(connection.db.select().from(purchases).all()).toEqual([]);
    expect(connection.db.select().from(stockMovements).all()).toEqual([]);

    const posted = await postReceipt(receipt);
    expect(posted.status).toBe(201);
    const { id } = await posted.json();
    const replay = await postReceipt(receipt);
    expect(replay.status).toBe(200);
    expect(await replay.json()).toEqual({ id, replayed: true });
    expect((await postReceipt({ ...receipt, reference: 'Changed invoice' })).status).toBe(409);
    const recorded: InventoryReceiptDetail = await call('/inventory/purchases/' + id).then((r) => r.json());
    expect(recorded).toMatchObject({ supplierName: 'Receipt supplier', totalCentavos: 1840001, lineCount: 2 });
    expect(recorded.lines[0]).toMatchObject({ rollCount: 2, widthMm: 1520 });

    const lotPage: CatalogPage<InventoryLot> = await call('/inventory/lots?pageSize=3').then((r) => r.json());
    expect(lotPage.total).toBe(3);
    expect(lotPage.items.map((lot) => lot.originalCostCentavos)).toEqual([40000, 900000, 900001]);
    const roll = lotPage.items[1]!;
    const liquid = lotPage.items[0]!;
    const postMovement = (input: StockMovementInput) => call('/inventory/movements', 'POST', input);
    const reverse = (movementId: number) => call('/inventory/reversals', 'POST', {
      requestId: randomUUID(), movementId, note: 'Correction',
    });
    const summary = (): Promise<InventorySummary> => call('/inventory/summary').then((r) => r.json());
    const movement: StockMovementInput = {
      requestId: randomUUID(), lotId: roll.id, remnantId: null, quantityBase: 26000,
      reason: 'used', note: 'Window installation', remnant: { widthMm: 1000, lengthMm: 3000 },
    };

    expect((await postMovement({ ...movement, remnant: { widthMm: 1600, lengthMm: 3000 } })).status).toBe(400);
    expect((await summary()).valueCentavos).toBe(1840001);
    const cut = await postMovement(movement);
    expect(cut.status).toBe(201);
    const cutId = (await cut.json()).id;
    expect((await postMovement(movement)).status).toBe(200);
    expect((await postMovement({ ...movement, requestId: randomUUID(), remnant: null })).status).toBe(409);
    expect(await summary()).toMatchObject({
      valueCentavos: 1119212, activeRolls: 2, activeRemnants: 1, lowCount: 1,
      alerts: [{ id: filmId, quantityBase: 34000, remnantAreaMm2: 3000000 }],
    });
    const remnants: CatalogPage<InventoryRemnant> = await call('/inventory/remnants?filter=active').then((r) => r.json());
    const remnant = remnants.items[0]!;
    expect(remnant).toMatchObject({ widthMm: 1000, lengthMm: 3000, available: true, costCentavos: 59211 });
    const damaged = await postMovement({
      requestId: randomUUID(), lotId: null, remnantId: remnant.id, quantityBase: null,
      reason: 'damaged', note: 'Damaged on rack', remnant: null,
    });
    expect(damaged.status).toBe(201);
    expect((await summary()).activeRemnants).toBe(0);
    expect((await reverse(cutId)).status).toBe(409);
    expect((await reverse((await damaged.json()).id)).status).toBe(201);
    expect((await reverse(cutId)).status).toBe(201);
    expect((await reverse(cutId)).status).toBe(409);

    const returned: StockMovementInput = {
      requestId: randomUUID(), lotId: liquid.id, remnantId: null, quantityBase: 4000,
      reason: 'returned', note: 'Return unused liquid', remnant: null,
    };
    const competing = await Promise.all([postMovement(returned), postMovement({ ...returned, requestId: randomUUID() })]);
    expect(competing.map((response) => response.status).sort()).toEqual([201, 409]);
    expect((await summary()).valueCentavos).toBe(1808001);

    expect((await postReceipt({
      ...receipt, requestId: randomUUID(), source: 'countIncrease', supplierId: null, note: 'Found sealed solution',
      lines: [{ ...liquidLine, quantityBase: 1000, costCentavos: 8000 }],
    })).status).toBe(201);
    expect((await summary()).valueCentavos).toBe(1816001);
    expect((await call('/materials/' + filmId, 'DELETE')).status).toBe(409);
    expect((await call('/materials/' + supplyId, 'PUT', {
      ...supply, stockUnit: 'piece', purchaseUnit: 'piece',
    })).status).toBe(409);
    expect((await call('/materials/suppliers/' + supplierId, 'DELETE')).status).toBe(409);
    expect(() => connection.db.delete(stockMovements).run()).toThrow(/reversal/);

    const ledger: CatalogPage<InventoryMovement> = await call('/inventory/movements?pageSize=50').then((r) => r.json());
    expect(ledger.items.find((row) => row.id === cutId)).toMatchObject({ reversed: true });
    expect(ledger.items.filter(({ reversalOfId }) => reversalOfId === cutId)).toHaveLength(1);
    expect(ledger.items.reduce((sum, { valueDeltaCentavos }) => sum + valueDeltaCentavos, 0)).toBe(1816001);
  }, 15000);
});

describe('vehicle measurement catalog', () => {
  it('upgrades a TM2 database while preserving received inventory and catalog records', () => {
    const baseline = join(directory.path, 'tm2-migrations');
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    const entries = journal.entries.slice(0, 3) as { tag: string }[];
    for (const { tag } of entries) copyFileSync(new URL(tag + '.sql', original), join(baseline, tag + '.sql'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));

    const upgrade = openDatabase(join(directory.path, 'tm3-upgrade.sqlite'), { create: true });
    try {
      migrate(upgrade.db, { migrationsFolder: baseline });
      const material = upgrade.db.insert(materials).values({
        code: 'TM3-LEGACY', name: 'Existing film', categoryId: 1, brand: '', kind: 'film', stockUnit: 'mm',
        purchaseUnit: 'roll', purchaseQuantityBase: 30000, purchaseCostCentavos: 900000,
        filmType: 'ceramic', rollWidthMm: 1520, vltBasisPoints: 2000,
      }).returning({ id: materials.id }).get();
      const receipt = upgrade.db.insert(purchases).values({
        source: 'purchase', receivedOn: '2026-11-30', createdAt: 100, reference: 'Existing invoice', note: '',
      }).returning({ id: purchases.id }).get();
      upgrade.sqlite.prepare(
        'INSERT INTO purchase_items (receipt_id, material_id, quantity_base, roll_count, width_mm, cost_centavos) VALUES (?, ?, 30000, 1, 1520, 900000)',
      ).run(receipt.id, material.id);
      upgrade.sqlite.exec('INSERT INTO inventory_lots (purchase_item_id, quantity_base, original_quantity_base, original_cost_centavos) VALUES (1, 30000, 30000, 900000)');
      applyMigrations(upgrade);
      applyMigrations(upgrade);
      expect(upgrade.db.select().from(materials).get()).toMatchObject({ id: material.id, code: 'TM3-LEGACY' });
      expect(upgrade.db.select().from(purchases).get()).toMatchObject({ id: receipt.id, reference: 'Existing invoice' });
      expect(upgrade.db.select().from(inventoryLots).get()).toMatchObject({ quantityBase: 30000, originalCostCentavos: 900000 });
      expect(upgrade.db.select().from(vehicleWindows).all()).toEqual([]);
    } finally {
      upgrade.sqlite.close();
    }
  });

  it('saves and retrieves measured variants and protects their relationships and revision', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    expect((await api('/vehicles/options')).status).toBe(401);
    expect((await api('/vehicles/templates')).status).toBe(401);
    const login = await api('/auth/login', loginRequest());
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const call = (path: string, method = 'GET', body?: object) => api(path, {
      method, headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });

    const make = await call('/vehicles/makes', 'POST', { name: 'Test Motors' });
    expect(make.status).toBe(201);
    const { id: makeId } = await make.json();
    expect((await call('/vehicles/makes', 'POST', { name: 'test motors' })).status).toBe(409);
    expect((await call('/vehicles/models', 'POST', { makeId: 999, name: 'Touring' })).status).toBe(400);
    const model = await call('/vehicles/models', 'POST', { makeId, name: 'Touring' });
    expect(model.status).toBe(201);
    const { id: modelId } = await model.json();
    expect((await call('/vehicles/models', 'POST', { makeId, name: 'touring' })).status).toBe(409);
    expect((await call('/vehicles/makes/' + makeId, 'DELETE')).status).toBe(409);

    const film = connection.db.insert(materials).values({
      code: 'TEST-FILM-TM3', name: 'Test ceramic', kind: 'film', categoryId: 1, brand: '',
      stockUnit: 'mm', purchaseUnit: 'roll', purchaseQuantityBase: 30000, purchaseCostCentavos: 900000,
      filmType: 'ceramic', rollWidthMm: 1520, vltBasisPoints: 2000,
    }).returning({ id: materials.id }).get();
    const supply = connection.db.insert(materials).values({
      code: 'TEST-SUPPLY-TM3', name: 'Test solution', kind: 'supply', categoryId: 2, brand: '',
      stockUnit: 'ml', purchaseUnit: 'l', purchaseQuantityBase: 5000, purchaseCostCentavos: 40000,
    }).returning({ id: materials.id }).get();
    const options = await call('/vehicles/options').then((response) => response.json());
    expect(options.models).toEqual([{ id: modelId, name: 'Touring', makeId, makeName: 'Test Motors' }]);
    expect(options.films.map(({ id }: { id: number }) => id)).toEqual([film.id]);

    const input: VehicleVariantInput = {
      modelId, name: 'Limited', generation: 'Second generation', yearFrom: 2023, yearTo: 2026, body: 'sedan',
      imageUrl: 'https://example.test/touring.png', notes: 'Measure again before cutting.',
      windows: [
        { id: null, name: 'Front glass', position: 'windshield', widthMm: 1450, heightMm: 850, quantity: 1,
          allowanceMm: 15, optional: false, filmId: film.id, vltBasisPoints: 2250 },
        { id: null, name: 'Rear quarter', position: 'quarter', widthMm: 350, heightMm: 300, quantity: 2,
          allowanceMm: 5, optional: true, filmId: null, vltBasisPoints: null },
      ],
    };
    const firstWindow = input.windows[0]!;
    const secondWindow = input.windows[1]!;
    const post = (body: object) => call('/vehicles/templates', 'POST', body);
    expect((await post({ ...input, yearTo: 2022 })).status).toBe(400);
    expect((await post({ ...input, imageUrl: 'javascript:alert(1)' })).status).toBe(400);
    expect((await post({ ...input, imageUrl: 'https://owner:secret@example.test/image.png' })).status).toBe(400);
    expect((await post({ ...input, windows: [firstWindow, { ...secondWindow, widthMm: 350.5 }] })).status).toBe(400);
    expect((await post({ ...input, windows: [{ ...firstWindow, filmId: supply.id }] })).status).toBe(400);

    const created = await post(input);
    expect(created.status).toBe(201);
    const { id } = await created.json();
    expect((await post(input)).status).toBe(409);
    const list: CatalogPage<VehicleVariantSummary> = await call('/vehicles/templates?q=Test+Motors+Touring&body=sedan&year=2025&pageSize=1')
      .then((response) => response.json());
    expect(list.items).toEqual([expect.objectContaining({ id, windowCount: 2, optionalCount: 1 })]);
    expect((await call('/vehicles/templates?year=2022').then((response) => response.json())).total).toBe(0);
    expect((await call('/vehicles/templates?body=truck').then((response) => response.json())).total).toBe(0);

    const endpoint = '/vehicles/templates/' + id;
    const detail: VehicleVariant = await call(endpoint).then((response) => response.json());
    expect(detail).toMatchObject({ revision: 1, notes: input.notes, imageUrl: input.imageUrl });
    const saved = detail.windows[0]!;
    expect(saved).toMatchObject({ filmName: 'Test ceramic', vltBasisPoints: 2250, allowanceMm: 15, widthMm: 1450 });
    expect(detail.windows[1]).toMatchObject({ optional: true, quantity: 2 });
    expect((await call('/materials/' + film.id, 'DELETE')).status).toBe(409);
    expect(() => connection.sqlite.prepare("UPDATE vehicle_windows SET film_id = ? WHERE id = ?").run(supply.id, saved.id))
      .toThrow(/tint film only/);
    expect(() => connection.sqlite.prepare("UPDATE materials SET kind = 'supply' WHERE id = ?").run(film.id))
      .toThrow(/assigned to a vehicle window/);
    expect((await call('/vehicles/models/' + modelId, 'DELETE')).status).toBe(409);

    const update = {
      ...input, notes: 'Rechecked on site.', revision: detail.revision,
      windows: [{ ...firstWindow, id: saved.id, widthMm: 1451 }, { ...secondWindow, name: 'Custom vent', position: 'custom' }],
    };
    expect((await call(endpoint, 'PUT', { ...update, windows: [{ ...firstWindow, id: 999 }] })).status).toBe(400);
    expect((await call(endpoint, 'PUT', update)).status).toBe(200);
    expect((await call(endpoint, 'PUT', { ...update, notes: 'Stale notes' })).status).toBe(409);
    const edited: VehicleVariant = await call(endpoint).then((response) => response.json());
    expect(edited).toMatchObject({ revision: 2, notes: 'Rechecked on site.' });
    expect(edited.windows[0]).toMatchObject({ id: saved.id, widthMm: 1451 });
    expect(edited.windows[1]).toMatchObject({ position: 'custom', name: 'Custom vent', optional: true });
    expect(edited.windows[1]?.id).not.toBe(detail.windows[1]?.id);

    expect((await call('/vehicles/models/' + modelId, 'PUT', { makeId, name: 'Touring XL' })).status).toBe(204);
    expect((await call(endpoint).then((response) => response.json())).modelName).toBe('Touring XL');
    expect((await call(endpoint, 'DELETE')).status).toBe(204);
    expect(connection.db.select().from(vehicleWindows).all()).toEqual([]);
    expect((await call('/vehicles/models/' + modelId, 'DELETE')).status).toBe(204);
    expect((await call('/vehicles/makes/' + makeId, 'DELETE')).status).toBe(204);
  }, 15000);
});

describe('material calculator API', () => {
  it('estimates saved and custom windows and prices actual usage without writing inventory', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    expect((await api('/calculator/options')).status).toBe(401);
    const login = await api('/auth/login', loginRequest());
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const headers = { cookie, origin, 'content-type': 'application/json' };
    const estimate = (body: object) => api('/calculator/estimate', { method: 'POST', headers, body: JSON.stringify(body) });
    const film = connection.db.insert(materials).values({
      code: 'CALC-01', name: 'Calculator film', categoryId: 1, brand: '', kind: 'film', stockUnit: 'mm',
      purchaseUnit: 'roll', purchaseQuantityBase: 30000, purchaseCostCentavos: 900000,
      filmType: 'ceramic', rollWidthMm: 1520, vltBasisPoints: 2000,
    }).returning({ id: materials.id }).get();
    const solution = connection.db.insert(materials).values({
      code: 'CALC-02', name: 'Calculator solution', categoryId: 2, brand: '', kind: 'supply', stockUnit: 'ml',
      purchaseUnit: 'l', purchaseQuantityBase: 5000, purchaseCostCentavos: 40000,
    }).returning({ id: materials.id }).get();
    recordReceipt(connection.db, {
      requestId: randomUUID(), source: 'opening', supplierId: null, reference: '', note: 'Calculator stock fixture', receivedOn: '2026-11-30',
      lines: [
        { materialId: film.id, widthMm: 1520, quantityBase: 30000, rollCount: 1, costCentavos: 900000 },
        { materialId: solution.id, widthMm: null, quantityBase: 5000, rollCount: 1, costCentavos: 40000 },
      ],
    });
    const make = connection.db.insert(vehicleMakes).values({ name: 'Test Make' }).returning({ id: vehicleMakes.id }).get();
    const model = connection.db.insert(vehicleModels).values({ name: 'Test Model', makeId: make.id }).returning({ id: vehicleModels.id }).get();
    const glass = { name: 'Front sides', widthMm: 700, heightMm: 500, quantity: 2, allowanceMm: 10, filmId: film.id };
    const saved = saveVariant(connection.db, {
      modelId: model.id, name: '', generation: '', yearFrom: 2025, yearTo: 2026, body: 'sedan', imageUrl: '', notes: '',
      windows: [
        { ...glass, id: null, position: 'frontSide', optional: false, vltBasisPoints: 2000 },
        { ...glass, id: null, name: 'Optional glass', position: 'custom', optional: true, vltBasisPoints: 2000 },
      ],
    });
    const variant = getVariant(connection.db, saved.id);
    const options: CalculatorOptions = await api('/calculator/options', { headers }).then((response) => response.json());
    const roll = options.rolls[0]!;
    expect(roll).toMatchObject({ materialId: film.id, widthMm: 1520, availableBase: 30000 });
    expect(options.supplies[0]).toMatchObject({ id: solution.id, stockUnit: 'ml' });

    const policy = { supplies: [{ materialId: solution.id, quantityBase: 200 }], wasteBasisPoints: 1000, useRemnants: true, minOffcutEdgeMm: 50 };
    const selection = { windowId: variant.windows[0]!.id, filmId: film.id, allowRotation: false };
    const response = await estimate({ mode: 'template', ...policy, templateId: saved.id, windows: [selection] });
    expect(response.status).toBe(200);
    const planned: PlannedCalculation = await response.json();
    expect(planned).toMatchObject({ mode: 'template', stockCostCentavos: 18760, areaWithWasteMm2: 823680 });
    expect(planned.films[0]?.plans[0]).toMatchObject({ id: roll.id, drawLengthMm: 572, pieces: [{ name: glass.name }, { name: glass.name }] });
    expect((await estimate({ mode: 'template', ...policy, templateId: saved.id, windows: [{ ...selection, windowId: 9999 }] })).status).toBe(400);

    const custom: PlannedCalculation = await estimate({
      mode: 'custom', ...policy, windows: [{ ...glass, allowRotation: false, widthMm: 1800 }],
    }).then((reply) => reply.json());
    expect(custom).toMatchObject({ mode: 'custom', stockCostCentavos: null });
    expect(custom.films[0]?.unplaced).toHaveLength(2);
    expect(custom.catalogCostCentavos).toBeGreaterThan(0);

    const usage = { type: 'roll', id: roll.id, lengthMm: 1234 };
    const actual: ActualCalculation = await estimate({ mode: 'actual', film: [usage], supplies: policy.supplies })
      .then((reply) => reply.json());
    expect(actual).toMatchObject({ mode: 'actual', stockCostCentavos: 38620, film: [{ costCentavos: 37020 }] });
    expect((await estimate({ mode: 'actual', film: [usage, usage], supplies: [] })).status).toBe(400);
    expect(connection.db.select().from(stockMovements).all()).toHaveLength(2);
    expect(connection.db.select().from(inventoryLots).all().map(({ quantityBase }) => quantityBase)).toEqual([30000, 5000]);
  }, 15000);
});

describe('service packages and live pricing', () => {
  it('adds service tables and pricing defaults to an existing TM4 workspace', () => {
    const baseline = join(directory.path, 'tm4-migrations');
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    const entries = journal.entries.slice(0, 4) as { tag: string }[];
    for (const { tag } of entries) copyFileSync(new URL(tag + '.sql', original), join(baseline, tag + '.sql'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));

    const previous = openDatabase(join(directory.path, 'tm5-upgrade.sqlite'), { create: true });
    try {
      migrate(previous.db, { migrationsFolder: baseline });
      previous.db.insert(vehicleMakes).values({ name: 'Existing make' }).run();
      applyMigrations(previous);
      applyMigrations(previous);
      expect(previous.db.select().from(vehicleMakes).get()).toMatchObject({ name: 'Existing make' });
      expect(previous.db.select().from(servicePackages).all()).toEqual([]);
      expect(previous.db.select().from(pricingDefaults).get()).toEqual({
        id: 1, method: 'markup', value: 0, minimumProfitCentavos: 0, maxDiscountBasisPoints: 10000, roundingCentavos: 1,
      });
    } finally {
      previous.sqlite.close();
    }
  });

  it('previews saved requirements from current prices, measurements, labor and override rules', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    expect((await api('/services/options')).status).toBe(401);
    const login = await api('/auth/login', loginRequest());
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const call = (path: string, method = 'GET', body?: object) => api(path, {
      method, headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const film = connection.db.insert(materials).values({
      code: 'SVC-01', name: 'Service film', categoryId: 1, brand: '', kind: 'film', stockUnit: 'mm', purchaseUnit: 'roll',
      purchaseQuantityBase: 10000, purchaseCostCentavos: 150000, filmType: 'ceramic', rollWidthMm: 1000, vltBasisPoints: 2000,
    }).returning({ id: materials.id }).get();
    const supply = connection.db.insert(materials).values({
      code: 'SVC-02', name: 'Service solution', categoryId: 2, brand: '', kind: 'supply', stockUnit: 'ml', purchaseUnit: 'l',
      purchaseQuantityBase: 1000, purchaseCostCentavos: 15000,
    }).returning({ id: materials.id }).get();
    const make = connection.db.insert(vehicleMakes).values({ name: 'Service Motors' }).returning({ id: vehicleMakes.id }).get();
    const model = connection.db.insert(vehicleModels).values({ name: 'Touring', makeId: make.id }).returning({ id: vehicleModels.id }).get();
    const variant: VehicleVariantInput = {
      modelId: model.id, name: '', generation: '', yearFrom: 2026, yearTo: 2026, body: 'sedan', imageUrl: '', notes: '',
      windows: [
        { id: null, name: 'Side panels', position: 'frontSide', widthMm: 1000, heightMm: 1000, quantity: 10,
          allowanceMm: 0, optional: false, filmId: film.id, vltBasisPoints: 2000 },
        { id: null, name: 'Optional window', position: 'quarter', widthMm: 600, heightMm: 300, quantity: 1,
          allowanceMm: 0, optional: true, filmId: film.id, vltBasisPoints: 2000 },
      ],
    };
    const { id: vehicleId } = saveVariant(connection.db, variant);
    const createdRate = await call('/services/labor-rates', 'POST', { name: 'Installer', hourlyCentavos: 30000 });
    expect(createdRate.status).toBe(201);
    const { id: laborRateId } = await createdRate.json();
    expect((await call('/services/labor-rates', 'POST', { name: 'installer', hourlyCentavos: 30000 })).status).toBe(409);
    expect((await call('/services/defaults', 'PUT', {
      rule: { method: 'markup', value: 5000 }, minimumProfitCentavos: 35000, maxDiscountBasisPoints: 1500, roundingCentavos: 1,
    })).status).toBe(204);

    const draft: ServiceInput = {
      name: 'Full tint', description: 'Test package', coverage: 'positions', positions: ['frontSide'],
      includeOptional: false, filmId: null, wasteBasisPoints: 0, allowRotation: false,
      consumables: [{ materialId: supply.id, quantityBase: 1000 }], laborRateId, laborMinutes: 120,
      equipmentCentavos: 0, additionalCentavos: 0, overhead: { type: 'fixed', value: 15000 }, rule: null, vehicleRates: [],
    };
    const preview = async (input: ServiceInput, discount = { type: 'percent', value: 0 }, vehicle: number | null = vehicleId) => {
      const response = await call('/services/preview', 'POST', { draft: input, vehicleId: vehicle, discount });
      expect(response.status).toBe(200);
      return await response.json() as ServicePreview;
    };
    const initial = await preview(draft);
    expect(initial).toMatchObject({
      ruleSource: 'default', windowPieces: 10, stockMaterialCentavos: null,
      cost: { filmCentavos: 150000, supplyCentavos: 15000, laborCentavos: 60000, totalCentavos: 240000 },
      price: { sellingCentavos: 360000, profitCentavos: 120000, markupBasisPoints: 5000, marginBasisPoints: 3333 },
    });
    expect((await preview(draft, { type: 'percent', value: 4000 })).price)
      .toMatchObject({ profitCentavos: -24000, warnings: ['belowCost', 'belowMinimum', 'discountLimit'] });
    expect((await preview({ ...draft, rule: { method: 'margin', value: 2500 } })).price.sellingCentavos).toBe(320000);

    const packageInput: ServiceInput = {
      ...draft, rule: { method: 'fixedProfit', value: 50000 }, vehicleRates: [{ vehicleId, rule: { method: 'manual', value: 330000 } }],
    };
    const postPackage = (body: object) => call('/services/packages', 'POST', body);
    expect((await postPackage({ ...draft, consumables: [{ materialId: film.id, quantityBase: 1000 }] })).status).toBe(400);
    expect((await postPackage({ ...draft, rule: { method: 'margin', value: 10000 } })).status).toBe(400);
    const saved = await postPackage(packageInput);
    expect(saved.status).toBe(201);
    const { id } = await saved.json();
    expect((await postPackage(draft)).status).toBe(409);
    expect((await call('/services/packages?q=full+tint').then((r) => r.json())).total).toBe(1);

    const endpoint = '/services/packages/' + id;
    const loaded: ServicePackage = await call(endpoint).then((r) => r.json());
    expect(loaded).toMatchObject({ ...packageInput, revision: 1 });
    const { id: savedId, revision, ...input } = loaded;
    expect(savedId).toBe(id);
    expect(await preview(input)).toMatchObject({ ruleSource: 'vehicle', price: { sellingCentavos: 330000 } });
    expect(await preview({ ...input, vehicleRates: [] })).toMatchObject({ ruleSource: 'package', price: { sellingCentavos: 290000 } });
    expect((await call('/services/labor-rates/' + laborRateId, 'DELETE')).status).toBe(409);
    expect((await call('/vehicles/templates/' + vehicleId, 'DELETE')).status).toBe(409);
    expect(() => connection.sqlite.prepare("UPDATE materials SET stock_unit = 'piece' WHERE id = ?").run(supply.id))
      .toThrow(/service package uses this material/);

    connection.sqlite.prepare('UPDATE materials SET purchase_cost_centavos = ? WHERE id = ?').run(180000, film.id);
    expect((await preview(input)).cost.totalCentavos).toBe(270000);
    const measured = getVariant(connection.db, vehicleId);
    saveVariant(connection.db, { ...variant, windows: measured.windows.map(({ filmName, ...window }) => {
      expect(filmName).toBe('Service film');
      return { ...window, widthMm: window.position === 'frontSide' ? 500 : window.widthMm };
    }) }, { id: vehicleId, revision: measured.revision });
    expect((await preview(input)).cost.totalCentavos).toBe(180000);
    expect((await call('/services/labor-rates/' + laborRateId, 'PUT', { name: 'Installer', hourlyCentavos: 36000 })).status).toBe(204);
    expect((await preview(input)).cost.totalCentavos).toBe(192000);
    const updated = { ...input, consumables: [{ materialId: supply.id, quantityBase: 500 }] };
    expect((await call(endpoint, 'PUT', { ...updated, revision })).status).toBe(200);
    expect((await call(endpoint, 'PUT', { ...updated, revision })).status).toBe(409);
    expect((await preview(updated)).cost.totalCentavos).toBe(184500);

    const laborOnly: ServiceInput = { ...updated, coverage: 'none', positions: [], filmId: null, vehicleRates: [] };
    expect(await preview(laborOnly, { type: 'percent', value: 0 }, null)).toMatchObject({ windowPieces: 0, cost: { filmCentavos: 0 } });
    expect(connection.db.select().from(stockMovements).all()).toEqual([]);
    expect((await call(endpoint, 'DELETE')).status).toBe(204);
    expect((await call('/services/labor-rates/' + laborRateId, 'DELETE')).status).toBe(204);
  }, 15000);
});

describe('customer profiles and service history', () => {
  it('upgrades a TM5 database, preserves existing records and replays the migration', async () => {
    const baseline = join(directory.path, 'tm5-migrations');
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    const entries = journal.entries.slice(0, 5) as { tag: string }[];
    for (const { tag } of entries) copyFileSync(new URL(tag + '.sql', original), join(baseline, tag + '.sql'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));

    const previous = openDatabase(join(directory.path, 'tm6-upgrade.sqlite'), { create: true });
    try {
      migrate(previous.db, { migrationsFolder: baseline });
      await createOwner(previous.db, credentials);
      previous.db.insert(vehicleMakes).values({ name: 'Existing catalog make' }).run();
      previous.db.update(pricingDefaults).set({ value: 5000 }).run();
      applyMigrations(previous);
      applyMigrations(previous);
      expect(previous.db.select({ email: users.email }).from(users).get()).toEqual({ email: credentials.email });
      expect(previous.db.select().from(vehicleMakes).get()).toMatchObject({ name: 'Existing catalog make' });
      expect(previous.db.select().from(pricingDefaults).get()).toMatchObject({ value: 5000 });
      expect(previous.db.select().from(customers).all()).toEqual([]);
      expect(previous.db.select().from(customerVehicles).all()).toEqual([]);
      expect(previous.db.select().from(customerServiceHistory).all()).toEqual([]);
    } finally {
      previous.sqlite.close();
    }
  });

  it('saves profiles and vehicles, searches normalized contacts and preserves scoped service history', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    const profileInput = { name: '  Example Driver  ', phone: '0917-555-0199', email: 'DRIVER@EXAMPLE.TEST', address: 'Synthetic address', notes: '' };
    expect((await api('/customers')).status).toBe(401);
    expect((await api('/customers/1/history')).status).toBe(401);
    expect((await api('/customers', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(profileInput),
    })).status).toBe(401);

    const login = await api('/auth/login', loginRequest());
    expect(login.status).toBe(200);
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const call = (path: string, method = 'GET', body?: object, requestOrigin = origin) => api(path, {
      method, headers: { cookie, origin: requestOrigin, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const create = async (path: string, input: object) => {
      const response = await call(path, 'POST', input);
      const payload = await response.json();
      expect(response.status, JSON.stringify(payload)).toBe(201);
      return (payload as { id: number }).id;
    };
    expect((await call('/customers', 'POST', profileInput, 'https://example.test')).status).toBe(403);
    expect((await call('/customers', 'POST', { ...profileInput, email: 'invalid@' })).status).toBe(400);
    const id = await create('/customers', profileInput);
    const secondId = await create('/customers', { name: 'Second fixture', phone: '', email: '', address: '', notes: '' });
    const path = '/customers/' + id;
    const secondPath = '/customers/' + secondId;
    expect(await (await call(path)).json()).toMatchObject({
      id, name: 'Example Driver', email: 'driver@example.test', vehicles: [], revision: 1,
    });
    expect((await call(path, 'PUT', { ...profileInput, notes: 'Updated notes', revision: 1 })).status).toBe(204);
    expect((await call(path, 'PUT', { ...profileInput, revision: 1 })).status).toBe(409);
    expect((await call('/customers/9999')).status).toBe(404);

    const make = connection.db.insert(vehicleMakes).values({ name: 'Fixture Motors' }).returning({ id: vehicleMakes.id }).get();
    const model = connection.db.insert(vehicleModels).values({ name: 'Touring', makeId: make.id }).returning({ id: vehicleModels.id }).get();
    const { id: variantId } = saveVariant(connection.db, {
      modelId: model.id, name: '', generation: '', body: 'sedan', yearFrom: 2020, yearTo: 2024,
      imageUrl: '', notes: '', windows: [],
    });
    const vehicle: CustomerVehicleInput = {
      make: 'Fixture Motors', model: 'Touring', year: 2024, plate: ' xy-173 ', color: 'Blue', variantId, notes: '',
    };
    expect((await call(path + '/vehicles', 'POST', { ...vehicle, year: 2025 })).status).toBe(400);
    expect((await call(path + '/vehicles', 'POST', { ...vehicle, variantId: 9999 })).status).toBe(400);
    const vehicleId = await create(path + '/vehicles', vehicle);
    await create(path + '/vehicles', { ...vehicle, variantId: null, plate: null, model: 'Custom wagon', year: null });
    expect((await call(path + '/vehicles', 'POST', { ...vehicle, plate: 'XY 173' })).status).toBe(409);
    const otherVehicleId = await create(secondPath + '/vehicles', { ...vehicle, plate: 'ZZ001' });
    expect((await call(secondPath + '/vehicles/' + vehicleId, 'PUT', { ...vehicle, revision: 1 })).status).toBe(404);
    expect((await call(path + '/vehicles/' + vehicleId, 'PUT', { ...vehicle, revision: 1, color: 'Silver' })).status).toBe(204);
    expect((await call(path + '/vehicles/' + vehicleId, 'PUT', { ...vehicle, revision: 1 })).status).toBe(409);
    expect((await call('/vehicles/templates/' + variantId, 'DELETE')).status).toBe(409);
    const profile = await (await call(path)).json() as CustomerProfile;
    expect(profile.notes).toBe('Updated notes');
    expect(profile.vehicles.find((item) => item.id === vehicleId)).toMatchObject({ plate: 'XY173', color: 'Silver', variantId, revision: 2 });
    expect(profile.vehicles).toHaveLength(2);

    const lookup = async (q: string) => {
      const response = await call('/customers?' + new URLSearchParams({ q, pageSize: '1' }));
      expect(response.status).toBe(200);
      return await response.json() as CatalogPage<CustomerSummary>;
    };
    for (const q of ['example driver', '09175550199', 'driver@example.test', 'xy 173', 'fixture motors touring']) {
      const page = await lookup(q);
      expect(page.items[0]).toMatchObject({ id, vehicleCount: 2 });
      expect(page.items[0]).not.toHaveProperty('address');
    }
    expect((await lookup('xy 173')).total).toBe(1);
    expect((await lookup('zz-001')).items).toMatchObject([{ id: secondId, vehicleCount: 1 }]);
    expect((await lookup('%')).total).toBe(0);
    expect((await lookup('')).total).toBe(2);

    const historyPath = path + '/history';
    const service = { serviceDate: '2024-03-01', service: 'Full tint', vehicleId, reference: 'TEST-104', notes: 'Synthetic service notes' };
    expect((await call(historyPath, 'POST', { ...service, serviceDate: '2024-02-30' })).status).toBe(400);
    expect((await call(historyPath, 'POST', { ...service, serviceDate: '9999-12-31' })).status).toBe(400);
    expect((await call(historyPath, 'POST', { ...service, vehicleId: otherVehicleId })).status).toBe(400);
    expect(() => connection.db.insert(customerServiceHistory).values({ ...service, customerId: secondId }).run())
      .toThrow(/FOREIGN KEY constraint failed/i);
    const serviceId = await create(historyPath, service);
    const earlierId = await create(historyPath, { ...service, serviceDate: '2024-02-29', vehicleId: null, service: 'Inspection' });
    await create(secondPath + '/history', { ...service, vehicleId: otherVehicleId });
    const historyResponse = await call(historyPath + '?pageSize=1');
    expect(historyResponse.headers.get('cache-control')).toBe('no-store');
    expect(await historyResponse.json()).toMatchObject({ total: 2, items: [{ id: serviceId }] });
    const history = await (await call(historyPath)).json() as CatalogPage<CustomerServiceEntry>;
    expect(history.items.map((item) => item.id)).toEqual([serviceId, earlierId]);
    expect(history.items[0]?.vehicle).toMatchObject({ id: vehicleId, plate: 'XY173' });
    expect(history.items[1]?.vehicle).toBeNull();
    expect(await (await call(historyPath + '?vehicleId=' + vehicleId)).json()).toMatchObject({ total: 1 });
    expect(await (await call(historyPath + '?vehicleId=' + otherVehicleId)).json()).toMatchObject({ total: 0 });
    expect(await (await call(historyPath + '?q=inspection')).json()).toMatchObject({ total: 1 });
    expect((await call('/auth/logout', 'POST')).status).toBe(204);
    expect((await call(path)).status).toBe(401);

    await stopApi();
    connection.sqlite.close();
    connection = openDatabase(databasePath);
    expect(connection.db.select().from(customerServiceHistory).all()).toHaveLength(3);
    expect(connection.db.select().from(customerVehicles).all()).toHaveLength(3);
  }, 15000);
});

describe('quotation snapshots and approvals', () => {
  it('upgrades a TM6 database with its customers intact', () => {
    const baseline = join(directory.path, 'tm6-migrations');
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    const entries = journal.entries.slice(0, 6) as { tag: string }[];
    for (const { tag } of entries) copyFileSync(new URL(tag + '.sql', original), join(baseline, tag + '.sql'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));

    const previous = openDatabase(join(directory.path, 'tm7-upgrade.sqlite'), { create: true });
    try {
      migrate(previous.db, { migrationsFolder: baseline });
      previous.db.insert(customers).values({ name: 'Existing profile', phone: '', email: '', address: '', notes: '' }).run();
      previous.db.update(pricingDefaults).set({ value: 3500 }).run();
      applyMigrations(previous);
      applyMigrations(previous);
      expect(previous.db.select().from(customers).get()).toMatchObject({ name: 'Existing profile' });
      expect(previous.db.select().from(pricingDefaults).get()).toMatchObject({ value: 3500 });
      expect(previous.db.select().from(quotations).all()).toEqual([]);
      expect(previous.db.select().from(quotationVersions).all()).toEqual([]);
    } finally {
      previous.sqlite.close();
    }
  });

  it('prices multiple services, issues immutable versions, and locks the version approved by the customer', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    expect((await api('/quotations')).status).toBe(401);
    expect((await api('/quotations/1/versions/1/pdf/customer')).status).toBe(401);
    expect((await api('/quotations/1/versions/1/pdf/owner')).status).toBe(401);
    const login = await api('/auth/login', loginRequest());
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const call = (path: string, method = 'GET', body?: object) => api(path, {
      method, headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const { db, sqlite } = connection;
    const supplier = db.insert(suppliers).values({ name: 'Private Supplier Fixture', contactName: '', email: '', phone: '', notes: '' })
      .returning({ id: suppliers.id }).get();
    const film = db.insert(materials).values({
      code: 'QUOTE-FILM', name: 'Ceramic reference film', categoryId: 1, brand: '', kind: 'film', stockUnit: 'mm', purchaseUnit: 'roll',
      supplierId: supplier.id, purchaseQuantityBase: 10000, purchaseCostCentavos: 150000, filmType: 'ceramic', rollWidthMm: 1000, vltBasisPoints: 2000,
    }).returning({ id: materials.id }).get();
    const solution = db.insert(materials).values({
      code: 'QUOTE-SUPPLY', name: 'Application solution', categoryId: 2, brand: '', kind: 'supply', stockUnit: 'ml', purchaseUnit: 'l',
      purchaseQuantityBase: 1000, purchaseCostCentavos: 15000,
    }).returning({ id: materials.id }).get();
    recordReceipt(db, {
      requestId: randomUUID(), source: 'opening', supplierId: null, reference: '', note: 'Quotation stock fixture', receivedOn: '2024-01-01',
      lines: [
        { materialId: film.id, widthMm: 1000, quantityBase: 10000, rollCount: 1, costCentavos: 155000 },
        { materialId: solution.id, widthMm: null, quantityBase: 1500, rollCount: 1, costCentavos: 22000 },
      ],
    });
    const balancesBefore = db.select().from(inventoryLots).all();
    const movementsBefore = db.select().from(stockMovements).all();
    const make = db.insert(vehicleMakes).values({ name: 'Quote Motors' }).returning({ id: vehicleMakes.id }).get();
    const model = db.insert(vehicleModels).values({ name: 'Touring', makeId: make.id }).returning({ id: vehicleModels.id }).get();
    const { id: templateId } = saveVariant(db, {
      modelId: model.id, name: '', generation: '', body: 'sedan', yearFrom: 2026, yearTo: 2026, imageUrl: '', notes: '',
      windows: [{ id: null, name: 'Side panes', position: 'frontSide', widthMm: 1000, heightMm: 1000, quantity: 10,
        allowanceMm: 0, optional: false, filmId: film.id, vltBasisPoints: 2000 }],
    });
    const contact = { phone: '', email: '', address: '', notes: 'Private customer notes' };
    const customer = db.insert(customers).values({ name: 'Peña Test Driver', ...contact }).returning({ id: customers.id }).get();
    const other = db.insert(customers).values({ name: 'Another fixture', ...contact }).returning({ id: customers.id }).get();
    const vehicle = db.insert(customerVehicles).values({
      customerId: customer.id, make: 'Quote Motors', model: 'Touring', year: 2026, plate: 'QT401', variantId: templateId, color: '', notes: '',
    }).returning({ id: customerVehicles.id }).get();
    const rate = db.insert(laborRates).values({ name: 'Synthetic installer', hourlyCentavos: 30000 }).returning({ id: laborRates.id }).get();
    db.update(pricingDefaults).set({ value: 5000 }).run();
    const full: ServiceInput = {
      name: 'Full ceramic tint', description: 'Private service notes', coverage: 'all', positions: [], includeOptional: false,
      filmId: null, wasteBasisPoints: 0, allowRotation: false, consumables: [{ materialId: solution.id, quantityBase: 1000 }],
      laborRateId: rate.id, laborMinutes: 120, equipmentCentavos: 0, additionalCentavos: 0,
      overhead: { type: 'fixed', value: 15000 }, rule: null, vehicleRates: [],
    };
    const fullId = saveServicePackage(db, full).id;
    const detailId = saveServicePackage(db, {
      ...full, name: 'Glass preparation', coverage: 'none', laborRateId: null, laborMinutes: 0,
      overhead: { type: 'fixed', value: 0 }, rule: { method: 'manual', value: 50000 },
    }).id;

    const input: QuotationInput = {
      customerId: customer.id, customerVehicleId: vehicle.id, templateId: null,
      shopName: 'Quotation Fixture Tint', shopContact: 'shop@example.test', validUntil: '2099-12-31',
      terms: 'Payment is due after installation.', warranty: 'One year for workmanship.',
      lines: [{ packageId: fullId, discount: { type: 'percent', value: 1000 } }, { packageId: detailId, discount: { type: 'fixed', value: 10000 } }],
    };
    const preview = async (draft = input) => {
      const response = await call('/quotations/preview', 'POST', draft);
      const body = await response.json();
      expect(response.status, JSON.stringify(body)).toBe(200);
      return body as QuotationEstimate;
    };
    expect((await call('/quotations/preview', 'POST', { ...input, customerId: other.id })).status).toBe(400);
    expect((await call('/quotations/preview', 'POST', { ...input, lines: [input.lines[0], input.lines[0]] })).status).toBe(400);
    const first = await preview();
    expect(first.snapshot).toMatchObject({
      templateId, customerVehicleId: vehicle.id,
      totals: { listCentavos: 410000, discountCentavos: 46000, sellingCentavos: 364000, costCentavos: 255000,
        profitCentavos: 109000, stockMaterialCentavos: null },
    });
    expect(first.snapshot.lines[0]?.estimate.cost.totalCentavos).toBe(240000);
    expect(first.snapshot.lines[0]?.plan.films[0]?.plans[0]?.drawLengthMm).toBe(10000);
    expect(first.snapshot.lines[0]?.materials).toContainEqual(expect.objectContaining({ supplier: 'Private Supplier Fixture' }));
    expect(first.snapshot.lines[1]?.plan.supplies[0]).toMatchObject({ availableBase: 500, stockCostCentavos: null });

    const draftResponse = await call('/quotations', 'POST', { ...input, warranty: '' });
    expect(draftResponse.status).toBe(201);
    const { id } = await draftResponse.json() as { id: number };
    const path = '/quotations/' + id;
    const read = async () => (await (await call(path)).json()) as QuotationDetail;
    expect((await call(path + '/versions/1/pdf/customer')).status).toBe(404);
    expect((await call(path + '/issue', 'POST', { revision: 1, token: first.token })).status).toBe(400);
    expect((await call(path, 'PUT', { ...input, revision: 1 })).status).toBe(200);
    expect((await call(path, 'PUT', { ...input, revision: 1 })).status).toBe(409);

    sqlite.prepare('UPDATE materials SET purchase_cost_centavos = ? WHERE id = ?').run(160000, film.id);
    expect((await call(path + '/issue', 'POST', { revision: 2, token: first.token })).status).toBe(409);
    sqlite.prepare('UPDATE materials SET purchase_cost_centavos = ? WHERE id = ?').run(150000, film.id);
    const issued = await call(path + '/issue', 'POST', { revision: 2, token: first.token });
    expect(issued.status).toBe(201);
    const { number } = await issued.json() as { number: string };
    expect(number).toMatch(/^QT-\d{4}-\d{4,}$/);
    expect((await call(path + '/issue', 'POST', { revision: 2, token: first.token })).status).toBe(409);
    expect((await read())).toMatchObject({ status: 'issued', latestVersion: 1, revision: 3 });
    expect((await call(path, 'PUT', { ...input, revision: 3 })).status).toBe(409);
    expect(() => sqlite.prepare('UPDATE quotation_versions SET selling_centavos = 1 WHERE quotation_id = ?').run(id)).toThrow(/immutable/i);

    const pdf = async (version: number, audience: 'customer' | 'owner') => {
      const response = await call(path + '/versions/' + version + '/pdf/' + audience);
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toContain('application/pdf');
      expect(response.headers.get('content-disposition')).toContain(number + '-v' + version + '-' + audience + '.pdf');
      expect(response.headers.get('cache-control')).toBe('no-store');
      const document = Buffer.from(await response.arrayBuffer());
      expect(document.subarray(0, 5).toString()).toBe('%PDF-');
      return document;
    };
    const originalCustomer = await pdf(1, 'customer');
    const originalOwner = await pdf(1, 'owner');
    expect(originalOwner.equals(originalCustomer)).toBe(false);

    expect((await call(path + '/decision/declined', 'POST', { revision: 3, version: 1, reference: 'Requested a revision' })).status).toBe(204);
    expect((await call(path + '/revise', 'POST', { revision: 4 })).status).toBe(204);
    expect((await call(path, 'PUT', { ...input, customerVehicleId: null, customerId: other.id, revision: 5 })).status).toBe(409);
    sqlite.prepare('UPDATE materials SET purchase_cost_centavos = ? WHERE id = ?').run(180000, film.id);
    sqlite.prepare('UPDATE customers SET name = ? WHERE id = ?').run('Updated Test Driver', customer.id);
    const next = await preview();
    expect(next.snapshot.totals.sellingCentavos).toBe(404500);
    expect((await call(path + '/issue', 'POST', { revision: 5, token: next.token })).status).toBe(201);
    const oldVersion = await (await call(path + '/versions/1')).json() as QuotationVersion;
    expect(oldVersion).toMatchObject({ number, version: 1, sellingCentavos: 364000, decision: { outcome: 'declined' },
      snapshot: { customer: { name: 'Peña Test Driver' } } });
    expect((await pdf(1, 'customer')).equals(originalCustomer)).toBe(true);
    expect((await pdf(1, 'owner')).equals(originalOwner)).toBe(true);
    expect((await call(path + '/decision/approved', 'POST', { revision: 6, version: 1, reference: '' })).status).toBe(409);
    expect((await call(path + '/decision/approved', 'POST', { revision: 6, version: 2, reference: 'Signed test copy' })).status).toBe(204);
    expect(await read()).toMatchObject({ status: 'approved', latestVersion: 2, revision: 7, versions: [
      { version: 2, decision: { outcome: 'approved', reference: 'Signed test copy' } },
      { version: 1, decision: { outcome: 'declined' } },
    ] });
    expect((await call(path + '/revise', 'POST', { revision: 7 })).status).toBe(409);
    expect(await (await call('/quotations?q=' + number + '&status=approved')).json()).toMatchObject({
      total: 1, items: [{ id, status: 'approved', sellingCentavos: 404500 }],
    });
    expect(db.select().from(inventoryLots).all()).toEqual(balancesBefore);
    expect(db.select().from(stockMovements).all()).toEqual(movementsBefore);

    await stopApi();
    connection.sqlite.close();
    connection = openDatabase(databasePath);
    expect(connection.db.select().from(quotationVersions).all()).toHaveLength(2);
  }, 20000);
});

describe('job orders and stock reservations', () => {
  it('upgrades TM7, preserves quotation records and installs reservation guards', () => {
    const baseline = join(directory.path, 'tm7-migrations');
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    const entries = journal.entries.slice(0, 7) as { tag: string }[];
    for (const { tag } of entries) copyFileSync(new URL(tag + '.sql', original), join(baseline, tag + '.sql'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));

    const previous = openDatabase(join(directory.path, 'tm8-upgrade.sqlite'), { create: true });
    try {
      migrate(previous.db, { migrationsFolder: baseline });
      const customer = previous.db.insert(customers).values({ name: 'Existing customer', phone: '', email: '', address: '', notes: '' })
        .returning({ id: customers.id }).get();
      previous.db.insert(quotations).values({
        customerId: customer.id, shopName: 'Existing quotation', shopContact: '', terms: '', warranty: '', updatedAt: Date.now(),
      }).run();
      applyMigrations(previous);
      applyMigrations(previous);
      expect(previous.db.select().from(quotations).get()).toMatchObject({ status: 'draft', shopName: 'Existing quotation' });
      expect(previous.db.select().from(jobOrders).all()).toEqual([]);
      expect(previous.db.select().from(stockReservations).all()).toEqual([]);
      const guards = previous.sqlite.prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND name LIKE 'reserved_%_balance_guard'").all();
      expect(guards).toHaveLength(2);
    } finally {
      previous.sqlite.close();
    }
  });

  it('converts once, protects competing holds, completes once and posts an atomic reversal', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    expect((await api('/job-orders')).status).toBe(401);
    expect((await api('/inventory/reservations')).status).toBe(401);
    const login = await api('/auth/login', loginRequest());
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
    const call = (path: string, method = 'GET', body?: object) => api(path, {
      method, headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const post = (path: string, input: object) => call(path, 'POST', input);
    const create = async (path: string, input: object) => {
      const response = await post(path, input);
      const body = await response.json() as { id: number };
      expect(response.status, JSON.stringify(body)).toBe(201);
      return body.id;
    };
    const { db, sqlite } = connection;
    const film = db.insert(materials).values({
      code: 'JOB-CERAMIC', name: 'Job ceramic film', categoryId: 1, brand: '', kind: 'film', stockUnit: 'mm', purchaseUnit: 'roll',
      purchaseQuantityBase: 10000, purchaseCostCentavos: 100000, filmType: 'ceramic', rollWidthMm: 1000, vltBasisPoints: 2000,
    }).returning({ id: materials.id }).get();
    const solution = db.insert(materials).values({
      code: 'JOB-SOLUTION', name: 'Job application solution', categoryId: 2, brand: '', kind: 'supply', stockUnit: 'ml', purchaseUnit: 'l',
      purchaseQuantityBase: 1000, purchaseCostCentavos: 10000,
    }).returning({ id: materials.id }).get();
    recordReceipt(db, {
      requestId: randomUUID(), source: 'opening', supplierId: null, reference: '', note: 'Synthetic job stock', receivedOn: '2024-01-01',
      lines: [
        { materialId: film.id, widthMm: 1000, quantityBase: 6000, rollCount: 1, costCentavos: 60000 },
        { materialId: solution.id, widthMm: null, quantityBase: 800, rollCount: 1, costCentavos: 8000 },
      ],
    });
    const lotIds = db.select({ id: inventoryLots.id }).from(inventoryLots).all();
    const rollId = lotIds[0]!.id, lotId = lotIds[1]!.id;
    const movementsBefore = db.select().from(stockMovements).all();
    const make = db.insert(vehicleMakes).values({ name: 'Job Motors' }).returning({ id: vehicleMakes.id }).get();
    const model = db.insert(vehicleModels).values({ name: 'Installer', makeId: make.id }).returning({ id: vehicleModels.id }).get();
    const { id: templateId } = saveVariant(db, {
      modelId: model.id, name: '', generation: '', body: 'sedan', yearFrom: 2026, yearTo: 2026, imageUrl: '', notes: '',
      windows: [{ id: null, name: 'Side panes', position: 'frontSide', widthMm: 1000, heightMm: 1000,
        quantity: 4, allowanceMm: 0, optional: false, filmId: film.id, vltBasisPoints: 2000 }],
    });
    const customer = db.insert(customers).values({ name: 'Job order fixture', phone: '', email: '', address: '', notes: '' })
      .returning({ id: customers.id }).get();
    const rate = db.insert(laborRates).values({ name: 'Job installer', hourlyCentavos: 30000 }).returning({ id: laborRates.id }).get();
    const { id: packageId } = saveServicePackage(db, {
      name: 'Fixture ceramic tint', description: '', coverage: 'all', positions: [], includeOptional: false, filmId: null,
      wasteBasisPoints: 0, allowRotation: false, consumables: [{ materialId: solution.id, quantityBase: 500 }],
      laborRateId: rate.id, laborMinutes: 60, equipmentCentavos: 5000, additionalCentavos: 1234,
      overhead: { type: 'fixed', value: 10000 }, rule: { method: 'manual', value: 150000 }, vehicleRates: [],
    });
    const input: QuotationInput = {
      customerId: customer.id, customerVehicleId: null, templateId, shopName: 'Tint Fixture', shopContact: '',
      validUntil: '2099-12-31', terms: 'Synthetic terms.', warranty: 'Synthetic warranty.',
      lines: [{ packageId, discount: { type: 'percent', value: 0 } }],
    };
    const approval = async (quotationId: number) => {
      const preview = await post('/quotations/preview', input);
      expect(preview.status).toBe(200);
      const { token } = await preview.json() as QuotationEstimate;
      const quote = '/quotations/' + quotationId;
      expect((await post(quote + '/issue', { revision: 1, token })).status).toBe(201);
      expect((await post(quote + '/decision/approved', { revision: 2, version: 1, reference: 'Signed synthetic copy' })).status).toBe(204);
    };
    const firstQuote = await create('/quotations', input);
    const secondQuote = await create('/quotations', input);
    const convert = (quotationId: number) => post('/job-orders/from-quotation', { quotationId });
    expect((await convert(firstQuote)).status).toBe(409);
    await approval(firstQuote);
    await approval(secondQuote);

    const conversions = await Promise.all([convert(firstQuote), convert(firstQuote)]);
    expect(conversions.map(({ status }) => status).sort()).toEqual([200, 201]);
    const result = await Promise.all(conversions.map((response) => response.json())) as { id: number }[];
    const firstId = result[0]!.id;
    expect(result[1]?.id).toBe(firstId);
    expect(await (await call('/job-orders/for-quotation/' + firstQuote)).json()).toEqual({ id: firstId });

    const second = await convert(secondQuote);
    expect(second.status).toBe(201);
    const { id: secondId } = await second.json() as { id: number };
    const jobPath = (id: number) => '/job-orders/' + id;
    const read = async (id = firstId) => await (await call(jobPath(id))).json() as JobDetail;
    const firstPath = jobPath(firstId), secondPath = jobPath(secondId);
    const first = await read();
    expect(first).toMatchObject({
      status: 'scheduled', quotationVersion: 1, salesCentavos: 150000, shortages: [],
      estimated: { materialCentavos: 45000, laborCentavos: 30000, totalCentavos: 91234 },
    });
    expect(first.reservations).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'roll', stockId: rollId, quantityBase: 4000 }),
      expect.objectContaining({ kind: 'supply', stockId: lotId, quantityBase: 500 }),
    ]));
    expect((await read(secondId)).shortages).toHaveLength(2);
    expect(db.select().from(jobOrders).all()).toHaveLength(2);
    expect(db.select().from(stockMovements).all()).toEqual(movementsBefore);
    const lots = await call('/inventory/lots').then((response) => response.json()) as CatalogPage<InventoryLot>;
    expect(lots.items.find(({ id }) => id === rollId)).toMatchObject({ quantityBase: 6000, reservedBase: 6000 });
    expect(await call('/inventory/stock?q=JOB-CERAMIC').then((response) => response.json())).toMatchObject({
      total: 1, items: [{ reservedBase: 6000, quantityBase: 6000, valueCentavos: 60000 }],
    });
    const holds = await call('/inventory/reservations?filter=active&q=' + first.number).then((response) => response.json()) as CatalogPage<InventoryReservation>;
    expect(holds.total).toBe(2);
    expect(holds.items[0]).toMatchObject({ jobId: firstId, jobNumber: first.number });
    expect((await call('/calculator/options').then((response) => response.json()) as CalculatorOptions).rolls).toHaveLength(0);
    expect(() => sqlite.prepare('UPDATE inventory_lots SET quantity_base = 0 WHERE id = ?').run(rollId)).toThrow(/reserved/i);
    const manual = (stockId: number, quantityBase: number) => ({
      requestId: randomUUID(), lotId: stockId, remnantId: null, reason: 'used', quantityBase, remnant: null, note: 'Manual use fixture',
    });
    expect((await post('/inventory/movements', manual(rollId, 1))).status).toBe(409);

    const completion: JobCompletionInput = {
      requestId: randomUUID(), revision: 3, note: 'Synthetic completed installation',
      labor: [{ serviceId: packageId, minutes: 90 }],
      usage: [{ kind: 'supply', id: lotId, quantityBase: 400 },
        { kind: 'roll', id: rollId, quantityBase: 3000, offcut: { widthMm: 500, lengthMm: 1000 } }],
    };
    expect((await post(firstPath + '/complete', { ...completion, revision: 1 })).status).toBe(409);
    expect((await post(firstPath + '/schedule', { revision: 1, scheduledOn: '2026-12-03' })).status).toBe(204);
    expect((await post(firstPath + '/start', { revision: 2 })).status).toBe(204);
    const broken = { ...completion, usage: [completion.usage[0], { kind: 'roll', id: rollId, quantityBase: 3000, offcut: { widthMm: 1100, lengthMm: 1000 } }] };
    expect((await post(firstPath + '/complete', broken)).status).toBe(400);
    expect((await read()).status).toBe('inProgress');
    expect(db.select().from(stockMovements).all()).toEqual(movementsBefore);
    expect((await read()).reservations.every((row) => row.releasedAt === null)).toBe(true);
    expect((await post(firstPath + '/complete', { ...completion, usage: [{ kind: 'roll', id: rollId, quantityBase: 4001, offcut: null }] })).status).toBe(409);

    sqlite.prepare('UPDATE labor_rates SET hourly_centavos = 99900 WHERE id = ?').run(rate.id);
    const completions = await Promise.all([post(firstPath + '/complete', completion), post(firstPath + '/complete', completion)]);
    expect(completions.map(({ status }) => status).sort()).toEqual([200, 201]);
    expect((await post(firstPath + '/complete', { ...completion, note: 'Conflicting retry' })).status).toBe(409);
    const completed = await read();
    expect(completed).toMatchObject({
      status: 'completed', revision: 4, scheduledOn: '2026-12-03',
      completion: { salesCentavos: 150000, costs: { materialCentavos: 29000, laborCentavos: 45000, totalCentavos: 90234 } },
    });
    expect(completed.reservations.find((row) => row.kind === 'roll')).toMatchObject({ usedBase: 3000, releaseReason: 'completed' });
    const rollUse = completed.completion?.usage.find((row) => row.kind === 'roll');
    expect(rollUse).toMatchObject({ costCentavos: 25000, offcut: { costCentavos: 5000 } });
    expect(db.select().from(inventoryLots).all().map(({ quantityBase }) => quantityBase)).toEqual([3000, 400]);
    expect(db.select().from(jobCompletions).all()).toHaveLength(1);
    expect((await post('/inventory/reversals', { requestId: randomUUID(), movementId: rollUse?.movementId, note: 'Use job reversal' })).status).toBe(409);
    expect(() => sqlite.prepare('DELETE FROM job_completions WHERE job_id = ?').run(firstId)).toThrow(/immutable/i);
    const remnant = db.select().from(filmRemnants).get()!;
    db.insert(stockReservations).values({
      jobId: secondId, remnantId: remnant.id, materialName: 'Job ceramic film', stockUnit: 'piece', quantityBase: 1, reservedAt: Date.now(),
    }).run();
    expect(() => db.update(filmRemnants).set({ available: false }).run()).toThrow(/reserved/i);
    expect(await call('/inventory/remnants').then((response) => response.json())).toMatchObject({ items: [{ available: true, reserved: true }] });
    expect((await post('/inventory/movements', {
      requestId: randomUUID(), lotId: null, remnantId: remnant.id, reason: 'used', quantityBase: null, remnant: null, note: 'Reserved remnant',
    })).status).toBe(409);

    recordReceipt(db, {
      requestId: randomUUID(), source: 'opening', supplierId: null, reference: '', note: 'Restock fixture', receivedOn: '2024-01-02',
      lines: [
        { materialId: film.id, widthMm: 1000, quantityBase: 2000, rollCount: 1, costCentavos: 20000 },
        { materialId: solution.id, widthMm: null, quantityBase: 100, rollCount: 1, costCentavos: 1000 },
      ],
    });
    expect((await post(secondPath + '/replan', { revision: 1 })).status).toBe(204);
    expect((await read(secondId)).shortages).toEqual([]);
    expect((await post(secondPath + '/cancel', { revision: 2, reason: 'Synthetic cancellation' })).status).toBe(204);
    expect((await read(secondId)).reservations.every((row) => row.releasedAt !== null && row.usedBase === 0)).toBe(true);

    const laterMovement = await create('/inventory/movements', manual(lotId, 10));
    const beforeReversal = db.select().from(stockMovements).all();
    const reverse = { revision: 4, requestId: randomUUID(), reason: 'Synthetic correction' };
    expect((await post(firstPath + '/reverse', reverse)).status).toBe(409);
    expect(db.select().from(stockMovements).all()).toEqual(beforeReversal);
    expect((await post('/inventory/reversals', { movementId: laterMovement, requestId: randomUUID(), note: 'Undo later movement' })).status).toBe(201);
    expect((await post(firstPath + '/reverse', reverse)).status).toBe(201);
    expect((await post(firstPath + '/reverse', reverse)).status).toBe(200);
    expect(await read()).toMatchObject({
      status: 'reversed', completion: { costs: { totalCentavos: 90234 } }, reversal: { reason: 'Synthetic correction' },
    });
    expect(db.select().from(inventoryLots).all().map(({ quantityBase }) => quantityBase)).toEqual([6000, 800, 2000, 100]);
    const ledger = await call('/inventory/movements?q=Job').then((response) => response.json()) as CatalogPage<InventoryMovement>;
    expect(ledger.items).toContainEqual(expect.objectContaining({ jobId: firstId, kind: 'reversal' }));
    expect((await call('/job-orders?status=reversed&q=' + first.number).then((response) => response.json()))).toMatchObject({ total: 1 });
    await stopApi();
    connection.sqlite.close();
    connection = openDatabase(databasePath);
    expect(connection.db.select().from(jobReversals).all()).toHaveLength(1);
  }, 20000);
});

function financeFixture(db: DatabaseConnection['db'], count = 1) {
  const customer = db.insert(customers).values({ name: 'Finance fixture customer', email: '', phone: '', address: '', notes: '' })
    .returning({ id: customers.id }).get();
  const { id: packageId } = saveServicePackage(db, {
    name: 'Finance fixture tint', description: '', coverage: 'none', positions: [], includeOptional: false, filmId: null,
    wasteBasisPoints: 0, allowRotation: false, consumables: [], laborRateId: null, laborMinutes: 0,
    equipmentCentavos: 0, additionalCentavos: 0, overhead: { type: 'fixed', value: 0 },
    rule: { method: 'manual', value: 150000 }, vehicleRates: [],
  });
  const quote: QuotationInput = {
    customerId: customer.id, customerVehicleId: null, templateId: null, shopName: 'Synthetic Tint Shop', shopContact: '',
    validUntil: '2099-12-31', terms: 'Test terms.', warranty: 'Test warranty.',
    lines: [{ packageId, discount: { type: 'percent', value: 0 } }],
  };
  const ids = Array.from({ length: count }, () => {
    const { id } = saveQuotation(db, quote);
    issueQuotation(db, id, 1, estimateQuotation(db, quote).token);
    decideQuotation(db, id, { revision: 2, version: 1, outcome: 'approved', reference: 'Test approval' });
    return convertQuotation(db, id).id;
  });
  return { ids, packageId };
}

async function financeApi() {
  await createOwner(connection.db, credentials);
  const api = await startApi();
  const login = await api('/auth/login', loginRequest());
  const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const call = (path: string, method = 'GET', body?: object) => api(path, {
    method, headers: { cookie, origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  return { api, call, cookie, post: (path: string, input: object) => call(path, 'POST', input) };
}

describe('job payments, expenses and recorded cash', () => {
  it('upgrades TM8 and TM9 workspaces without changing completed jobs or customer payments', () => {
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    const baseline = join(directory.path, 'tm8-migrations');
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    const entries = journal.entries.slice(0, 8) as { tag: string }[];
    for (const { tag } of entries) copyFileSync(new URL(tag + '.sql', original), join(baseline, tag + '.sql'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));
    const previous = openDatabase(join(directory.path, 'tm9-upgrade.sqlite'), { create: true });
    try {
      migrate(previous.db, { migrationsFolder: baseline });
      const { ids, packageId } = financeFixture(previous.db);
      const id = ids[0]!;
      changeJob(previous.db, id, { revision: 1, action: 'start' });
      completeJob(previous.db, id, {
        requestId: randomUUID(), revision: 2, usage: [], labor: [{ serviceId: packageId, minutes: 0 }], note: '',
      });
      const originalCompletion = previous.db.select().from(jobCompletions).get();
      applyMigrations(previous);
      applyMigrations(previous);
      expect(previous.db.select().from(jobCompletions).get()).toEqual(originalCompletion);
      expect(previous.db.select().from(payments).all()).toEqual([]);
      expect(previous.db.select().from(expenseCategories).all()).toHaveLength(7);

      const tm9Baseline = join(directory.path, 'tm9-migrations');
      mkdirSync(join(tm9Baseline, 'meta'), { recursive: true });
      const tm9Entries = journal.entries.slice(0, 9) as { tag: string }[];
      for (const { tag } of tm9Entries) copyFileSync(new URL(tag + '.sql', original), join(tm9Baseline, tag + '.sql'));
      writeFileSync(join(tm9Baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries: tm9Entries }));
      const tm9 = openDatabase(join(directory.path, 'tm10-upgrade.sqlite'), { create: true });
      try {
        migrate(tm9.db, { migrationsFolder: tm9Baseline });
        const { ids: tm9Jobs } = financeFixture(tm9.db);
        const payment = tm9.db.insert(payments).values({
          jobId: tm9Jobs[0]!, kind: 'deposit', amountCentavos: 10000, occurredOn: '2024-08-01',
          method: 'cash', reference: 'Existing deposit', note: '', postedAt: Date.now(),
        }).returning().get();
        applyMigrations(tm9);
        applyMigrations(tm9);
        expect(tm9.db.select().from(payments).all()).toEqual([payment]);
        expect(tm9.db.select().from(supplierPayments).all()).toEqual([]);
      } finally {
        tm9.sqlite.close();
      }
    } finally {
      previous.sqlite.close();
    }
  });

  it('reconciles deposits, concurrent payments and refunds against the approved job amount', async () => {
    const { api, call, post } = await financeApi();
    expect((await api('/finances/cash')).status).toBe(401);
    expect((await api('/finances/jobs/1/payments', {
      method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{}',
    })).status).toBe(401);
    const { db, sqlite } = connection;
    const { ids, packageId } = financeFixture(db, 2);
    const [id, otherId] = ids;
    const account = '/finances/jobs/' + id;
    const otherAccount = '/finances/jobs/' + otherId;
    const receipt = account + '/payments';
    const read = async (path = account) => await (await call(path)).json() as JobAccount;
    const deposit: PaymentInput = {
      requestId: randomUUID(), amountCentavos: 50000, kind: 'deposit', method: 'cash',
      occurredOn: '2024-08-10', reference: 'DEP-TEST', note: 'Synthetic deposit',
    };
    expect((await post(receipt, { ...deposit, occurredOn: '9999-12-31' })).status).toBe(400);
    expect((await post(receipt, { ...deposit, amountCentavos: 1.5 })).status).toBe(400);
    const replays = await Promise.all([post(receipt, deposit), post(receipt, deposit)]);
    expect(replays.map((res) => res.status).sort()).toEqual([200, 201]);
    const { id: paymentId } = await replays[0]!.json() as { id: number };
    expect((await post(receipt, { ...deposit, note: 'Conflicting retry' })).status).toBe(409);
    expect(db.select().from(jobCompletions).all()).toEqual([]);
    expect(db.select().from(stockMovements).all()).toEqual([]);
    expect(await read()).toMatchObject({ status: 'scheduled', receivedCentavos: 50000, dueCentavos: 100000,
      payments: [{ id: paymentId, kind: 'deposit', refundableCentavos: 50000 }] });

    const partial = { ...deposit, kind: 'payment', amountCentavos: 70000, method: 'eWallet', occurredOn: '2024-08-11' };
    const race = await Promise.all([post(receipt, { ...partial, requestId: randomUUID() }), post(receipt, { ...partial, requestId: randomUUID() })]);
    expect(race.map((res) => res.status).sort()).toEqual([201, 409]);
    expect(await read()).toMatchObject({ receivedCentavos: 120000, netReceivedCentavos: 120000, dueCentavos: 30000 });

    const jobPath = '/job-orders/' + id;
    expect((await post(jobPath + '/start', { revision: 1 })).status).toBe(204);
    expect((await post(jobPath + '/complete', {
      requestId: randomUUID(), revision: 2, usage: [], labor: [{ serviceId: packageId, minutes: 0 }], note: '',
    })).status).toBe(201);
    expect(db.select().from(jobCompletions).get()).toMatchObject({ salesCentavos: 150000, totalCentavos: 0 });
    expect((await post(receipt, { ...partial, requestId: randomUUID(), amountCentavos: 30000, occurredOn: '2024-08-12' })).status).toBe(201);
    expect(await read()).toMatchObject({ status: 'completed', dueCentavos: 0, receivedCentavos: 150000 });

    const refundPath = receipt + '/' + paymentId + '/refunds';
    const refund: PaymentRefundInput = {
      requestId: randomUUID(), amountCentavos: 20000, occurredOn: '2024-08-13', method: 'bank',
      reference: 'REF-TEST', reason: 'Synthetic refund',
    };
    expect((await post(otherAccount + '/payments/' + paymentId + '/refunds', refund)).status).toBe(404);
    expect((await post(refundPath, { ...refund, occurredOn: '2024-08-09' })).status).toBe(400);
    expect((await post(refundPath, refund)).status).toBe(201);
    expect((await post(refundPath, refund)).status).toBe(200);
    expect((await post(refundPath, { ...refund, requestId: randomUUID(), amountCentavos: 30001 })).status).toBe(409);
    expect(await read()).toMatchObject({ dueCentavos: 20000, netReceivedCentavos: 130000, refundedCentavos: 20000 });
    expect(await (await call('/finances/accounts?filter=due&q=Finance')).json()).toMatchObject({ total: 2 });

    expect((await post(jobPath + '/reverse', { revision: 3, requestId: randomUUID(), reason: 'Synthetic correction' })).status).toBe(201);
    expect(await read()).toMatchObject({ status: 'reversed', dueCentavos: 0, refundDueCentavos: 130000 });
    expect((await post(receipt, { ...deposit, requestId: randomUUID(), amountCentavos: 1 })).status).toBe(409);
    expect(await (await call('/finances/accounts?filter=refundDue')).json()).toMatchObject({ total: 1, items: [{ id, refundDueCentavos: 130000 }] });
    expect((await post(refundPath, { ...refund, requestId: randomUUID(), amountCentavos: 30000 })).status).toBe(201);
    expect(await read()).toMatchObject({ refundDueCentavos: 100000 });
    expect((await post(otherAccount + '/payments', { ...deposit, requestId: randomUUID(), amountCentavos: 10000 })).status).toBe(201);
    expect((await post('/job-orders/' + otherId + '/cancel', { revision: 1, reason: 'Synthetic cancelled job' })).status).toBe(204);
    expect(await read(otherAccount)).toMatchObject({ status: 'cancelled', dueCentavos: 0, refundDueCentavos: 10000 });

    expect(() => sqlite.prepare('UPDATE payments SET amount_centavos = 1 WHERE id = ?').run(paymentId)).toThrow(/immutable/);
    expect(() => sqlite.prepare('DELETE FROM payment_refunds').run()).toThrow(/immutable/);
    expect(() => db.insert(paymentRefunds).values({
      paymentId, amountCentavos: 1, occurredOn: '2024-08-14', method: 'cash', reference: '', reason: 'Test', postedAt: Date.now(),
    }).run()).toThrow(/exceeds/);
    await stopApi();
    connection.sqlite.close();
    connection = openDatabase(databasePath);
    expect(connection.db.select().from(payments).all()).toHaveLength(4);
    expect(connection.db.select().from(paymentRefunds).all()).toHaveLength(2);
  }, 20000);

  it('preserves expense categories and reversals, and reconciles cash within inclusive dates', async () => {
    const { call, post } = await financeApi();
    const { db, sqlite } = connection;
    const { ids } = financeFixture(db);
    const receipt = '/finances/jobs/' + ids[0] + '/payments';
    const paid = await post(receipt, {
      requestId: randomUUID(), amountCentavos: 100000, kind: 'deposit', method: 'eWallet',
      occurredOn: '2024-08-11', reference: 'TEST-CASH', note: '',
    });
    expect(paid.status).toBe(201);
    const { id: paymentId } = await paid.json() as { id: number };
    expect((await post(receipt + '/' + paymentId + '/refunds', {
      requestId: randomUUID(), amountCentavos: 20000, method: 'bank', occurredOn: '2024-08-13', reference: '', reason: 'Fixture refund',
    })).status).toBe(201);

    const category = await post('/finances/categories', { name: 'Shop supplies' });
    expect(category.status).toBe(201);
    const { id: categoryId } = await category.json() as { id: number };
    expect((await post('/finances/categories', { name: 'shop supplies' })).status).toBe(409);
    const expense: ExpenseInput = {
      requestId: randomUUID(), categoryId, description: 'Synthetic shop supplies', payee: 'Fixture Vendor',
      amountCentavos: 30000, occurredOn: '2024-08-12', method: 'cash', reference: 'EXP-TEST', note: '',
    };
    expect((await post('/finances/expenses', { ...expense, categoryId: 99999 })).status).toBe(400);
    const spends = await Promise.all([post('/finances/expenses', expense), post('/finances/expenses', expense)]);
    expect(spends.map((res) => res.status).sort()).toEqual([200, 201]);
    const { id: expenseId } = await spends[0]!.json() as { id: number };
    expect((await call('/finances/categories/' + categoryId, 'PUT', { name: 'Shop operations' })).status).toBe(204);
    const list = await (await call('/finances/expenses?categoryId=' + categoryId + '&q=Fixture')).json() as CatalogPage<Expense>;
    expect(list).toMatchObject({ total: 1, items: [{ id: expenseId, categoryName: 'Shop supplies', reversal: null }] });

    const reversal = '/finances/expenses/' + expenseId + '/reversal';
    const reverseInput = { requestId: randomUUID(), occurredOn: '2024-08-20', reason: 'Synthetic reversal' };
    expect((await post(reversal, { ...reverseInput, occurredOn: '2024-08-10' })).status).toBe(400);
    expect((await post(reversal, reverseInput)).status).toBe(201);
    expect((await post(reversal, reverseInput)).status).toBe(200);
    expect((await post(reversal, { ...reverseInput, requestId: randomUUID() })).status).toBe(409);
    expect(() => sqlite.prepare('UPDATE expenses SET amount_centavos = 1 WHERE id = ?').run(expenseId)).toThrow(/immutable/);
    expect(db.select().from(expenses).all()).toHaveLength(1);

    const report = async (filters: string) => await (await call('/finances/cash' + filters)).json() as CatalogPage<CashEntry> & { summary: CashTotals };
    const early = await report('?from=2024-08-11&to=2024-08-13&pageSize=1');
    expect(early).toMatchObject({ total: 3, items: [{ kind: 'refund', amountCentavos: -20000 }],
      summary: { receivedCentavos: 100000, refundedCentavos: 20000, expenseCentavos: 30000, reversedExpenseCentavos: 0, netCentavos: 50000 } });
    expect(await report('?from=2024-08-20&to=2024-08-20')).toMatchObject({
      items: [{ kind: 'expenseReversal', amountCentavos: 30000 }], summary: { netCentavos: 30000 },
    });
    expect((await report('')).summary).toMatchObject({ netCentavos: 80000 });
    expect((await call('/finances/cash?from=2024-08-20&to=2024-08-11')).status).toBe(400);
  }, 20000);
});

function reportingFilm(db: DatabaseConnection['db'], code: string, cost: number) {
  return db.insert(materials).values({
    code, name: code, kind: 'film', categoryId: 1, brand: '', stockUnit: 'mm', purchaseUnit: 'roll',
    purchaseQuantityBase: 1000, purchaseCostCentavos: cost, filmType: 'ceramic', rollWidthMm: 1000, vltBasisPoints: 2000,
  }).returning({ id: materials.id }).get().id;
}

describe('financial reporting', () => {
  it('adds only dated supplier settlements to recorded cash and protects the purchase balance', async () => {
    const { api, call, post } = await financeApi();
    const { db, sqlite } = connection;
    const materialId = reportingFilm(db, 'Settlement film', 100000);
    const receipt = {
      supplierId: null, receivedOn: '2024-06-01', reference: 'SYNTHETIC-PURCHASE', note: '',
      lines: [{ materialId, widthMm: 1000, quantityBase: 1000, rollCount: 1, costCentavos: 100000 }],
    };
    const { id } = recordReceipt(db, { ...receipt, requestId: randomUUID(), source: 'purchase' });
    const opening = recordReceipt(db, { ...receipt, requestId: randomUUID(), source: 'opening' }).id;
    const path = '/finances/purchases/' + id;
    const pay = path + '/payments';
    const read = async () => await (await call(path)).json() as PurchaseAccount;
    const dates = '?from=2024-06-01&to=2024-06-30';
    expect((await api(path)).status).toBe(401);
    expect((await api('/finances/reports')).status).toBe(401);
    expect((await call('/finances/purchases/' + opening)).status).toBe(404);
    expect(await read()).toMatchObject({ dueCentavos: 100000, netPaidCentavos: 0, payments: [] });
    expect(await (await call('/finances/cash' + dates)).json()).toMatchObject({ total: 0 });

    const input = {
      requestId: randomUUID(), amountCentavos: 70000, occurredOn: '2024-06-03', method: 'bank', reference: 'SYNTHETIC-BANK', note: '',
    };
    expect((await post(pay, { ...input, amountCentavos: 100001 })).status).toBe(409);
    const writes = await Promise.all([post(pay, input), post(pay, input)]);
    expect(writes.map((result) => result.status).sort()).toEqual([200, 201]);
    const { id: paymentId } = await writes[0]!.json() as { id: number };
    const refundPath = pay + '/' + paymentId + '/refunds';
    const refund = {
      requestId: randomUUID(), amountCentavos: 18000, occurredOn: '2024-06-04', method: 'bank', reference: '', reason: 'Synthetic refund',
    };
    expect((await post(refundPath, { ...refund, occurredOn: '2024-06-02' })).status).toBe(400);
    expect((await post(refundPath, { ...refund, amountCentavos: 70001 })).status).toBe(409);
    expect((await post(refundPath, refund)).status).toBe(201);
    expect((await post(refundPath, refund)).status).toBe(200);
    expect(await read()).toMatchObject({ netPaidCentavos: 52000, dueCentavos: 48000, payments: [{ refundableCentavos: 52000 }] });

    const ledger = await (await call('/finances/cash' + dates)).json() as CatalogPage<CashEntry> & { summary: CashTotals };
    expect(ledger).toMatchObject({
      items: [{ kind: 'purchaseRefund', purchaseId: id, amountCentavos: 18000 }, { kind: 'purchasePayment', purchaseId: id, amountCentavos: -70000 }],
      summary: { supplierPaidCentavos: 70000, supplierRefundedCentavos: 18000, netCentavos: -52000 },
    });
    const report = await (await call('/finances/reports' + dates)).json() as FinancialReport;
    expect(report.cash).toEqual(ledger.summary);
    expect(report.operating).toMatchObject({ salesCentavos: 0, materialCentavos: 0, expensesCentavos: 0, netCentavos: 0 });
    expect(() => sqlite.prepare('UPDATE supplier_payments SET amount_centavos = 1').run()).toThrow(/immutable/);
    expect(() => sqlite.prepare('DELETE FROM supplier_refunds').run()).toThrow(/immutable/);
    expect(() => db.insert(supplierPayments).values({
      purchaseId: id, amountCentavos: 48001, occurredOn: '2024-06-04', method: 'cash', reference: '', note: '', postedAt: Date.now(),
    }).run()).toThrow(/exceeds/);
    expect(db.select().from(supplierRefunds).all()).toHaveLength(1);
  }, 20000);

  it('reconciles dated completions, reversals, profitability, stock valuation, receivables and issued versions', async () => {
    const { call, post } = await financeApi();
    const { db } = connection;
    const clock = vi.spyOn(Date, 'now');
    const at = (value: string) => clock.mockReturnValue(Date.parse(value));
    let id: number;
    try {
      at('2024-05-31T16:00:00Z');
      const films = [reportingFilm(db, 'Reporting ceramic', 10000), reportingFilm(db, 'Reporting dyed', 20000)];
      recordReceipt(db, {
        requestId: randomUUID(), source: 'purchase', supplierId: null, reference: '', receivedOn: '2024-05-31', note: 'Synthetic stock',
        lines: films.map((materialId, index) => ({ materialId, widthMm: 1000, quantityBase: 1000, rollCount: 1, costCentavos: (index + 1) * 10000 })),
      });
      const [first, second] = db.select().from(inventoryLots).orderBy(inventoryLots.id).all();
      const { id: makeId } = db.insert(vehicleMakes).values({ name: 'Reporting Motors' }).returning().get();
      const { id: modelId } = db.insert(vehicleModels).values({ name: 'Roundtrip', makeId }).returning().get();
      const { id: templateId } = saveVariant(db, {
        modelId, name: '', generation: '', body: 'sedan', yearFrom: 2024, yearTo: 2024, imageUrl: '', notes: '', windows: [],
      });
      const customer = db.insert(customers).values({ name: 'Synthetic reporting customer', email: '', phone: '', address: '', notes: '' })
        .returning().get();
      const rate = db.insert(laborRates).values({ name: 'Synthetic hourly rate', hourlyCentavos: 6000 }).returning().get();
      const offers = [10000, 20000].map((value, index) => saveServicePackage(db, {
        name: 'Reporting service ' + (index + 1), description: '', coverage: 'none', positions: [], includeOptional: false, filmId: null,
        wasteBasisPoints: 0, allowRotation: false, consumables: [], laborRateId: index ? null : rate.id, laborMinutes: index ? 0 : 30,
        equipmentCentavos: index ? 0 : 1000, additionalCentavos: 0, overhead: { type: 'fixed', value: index ? 2000 : 0 },
        rule: { method: 'manual', value }, vehicleRates: [],
      }).id);
      const input: QuotationInput = {
        customerId: customer.id, customerVehicleId: null, templateId, shopName: 'Synthetic shop', shopContact: '',
        validUntil: '2024-12-31', terms: 'Test terms', warranty: 'Test warranty',
        lines: offers.map((packageId) => ({ packageId, discount: { type: 'percent', value: 0 } })),
      };
      const issue = (quotationId: number, revision = 1) => issueQuotation(db, quotationId, revision, estimateQuotation(db, input).token);
      const quoteId = saveQuotation(db, input).id;
      issue(quoteId);
      decideQuotation(db, quoteId, { revision: 2, version: 1, outcome: 'approved', reference: '' });
      id = convertQuotation(db, quoteId).id;
      recordPayment(db, id, { requestId: randomUUID(), kind: 'deposit', amountCentavos: 5000,
        occurredOn: '2024-06-01', method: 'cash', reference: '', note: '' });
      const reissued = saveQuotation(db, input).id;
      issue(reissued);
      decideQuotation(db, reissued, { revision: 2, version: 1, outcome: 'declined', reference: '' });
      const pending = saveQuotation(db, input).id;
      issue(pending);

      at('2024-06-02T16:00:00Z');
      changeJob(db, id, { revision: 1, action: 'start' });
      completeJob(db, id, {
        requestId: randomUUID(), revision: 2, note: '',
        usage: [
          { kind: 'roll', id: first!.id, quantityBase: 400, offcut: { widthMm: 500, lengthMm: 200 } },
          { kind: 'roll', id: second!.id, quantityBase: 300, offcut: null },
        ],
        labor: offers.map((serviceId, index) => ({ serviceId, minutes: index ? 0 : 30 })),
      });

      at('2024-06-03T16:00:00Z');
      recordPayment(db, id, { requestId: randomUUID(), kind: 'payment', amountCentavos: 10000,
        occurredOn: '2024-06-04', method: 'bank', reference: '', note: '' });
      reverseJob(db, id, { requestId: randomUUID(), revision: 3, reason: 'Synthetic job correction' });
      reviseQuotation(db, reissued, 3);
      issue(reissued, 4);
      decideQuotation(db, reissued, { revision: 5, version: 2, outcome: 'approved', reference: '' });
      const loss = { lotId: second!.id, remnantId: null, remnant: null, quantityBase: 50, note: 'Synthetic loss' };
      const damage = recordOutgoing(db, { ...loss, requestId: randomUUID(), reason: 'damaged' }).id;
      reverseMovement(db, { requestId: randomUUID(), movementId: damage, note: 'Synthetic damage correction' });
      recordOutgoing(db, { ...loss, requestId: randomUUID(), reason: 'waste' });
    } finally {
      clock.mockRestore();
    }

    const category = db.select().from(expenseCategories).get()!;
    const expense = await post('/finances/expenses', {
      requestId: randomUUID(), categoryId: category.id, description: 'Synthetic operating costs', payee: '',
      amountCentavos: 2000, occurredOn: '2024-06-03', method: 'cash', reference: '', note: '',
    });
    expect(expense.status).toBe(201);
    const { id: expenseId } = await expense.json() as { id: number };
    expect((await post('/finances/expenses/' + expenseId + '/reversal', {
      requestId: randomUUID(), occurredOn: '2024-06-04', reason: 'Synthetic operating cost correction',
    })).status).toBe(201);

    const get = async (from: string, to: string, period = 'day') => {
      const response = await call('/finances/reports?from=' + from + '&to=' + to + '&period=' + period);
      const body = await response.json() as FinancialReport;
      expect(response.status, JSON.stringify(body)).toBe(200);
      return body;
    };
    const june = await get('2024-06-01', '2024-06-03');
    expect(june.operating).toEqual({
      salesCentavos: 30000, materialCentavos: 9000, laborCentavos: 3000, grossCentavos: 18000,
      expensesCentavos: 2000, lossesCentavos: 0, netCentavos: 16000,
    });
    expect(june.sales).toEqual([{ date: '2024-06-03', completed: 1, reversed: 0, salesCentavos: 30000, directCostCentavos: 12000 }]);
    expect(june.profitability.services).toMatchObject([
      { label: 'Reporting service 2', salesCentavos: 20000, costCentavos: 8000 },
      { label: 'Reporting service 1', salesCentavos: 10000, costCentavos: 7000 },
    ]);
    expect(june.profitability.vehicleBodies).toMatchObject([{ label: 'Sedan', salesCentavos: 30000, costCentavos: 15000 }]);
    expect(june.profitability.films).toMatchObject([
      { label: 'Reporting dyed', salesCentavos: 20000, costCentavos: 10000 },
      { label: 'Reporting ceramic', salesCentavos: 10000, costCentavos: 5000 },
    ]);
    expect(june.inventory).toMatchObject([
      { quantityBase: 600, remnantCount: 1, valueCentavos: 7000, purchasedCentavos: 10000, usedCentavos: 3000 },
      { quantityBase: 700, remnantCount: 0, valueCentavos: 14000, purchasedCentavos: 20000, usedCentavos: 6000 },
    ]);
    expect(june.receivables).toMatchObject([{ jobId: id, completedOn: '2024-06-03', paidCentavos: 5000, dueCentavos: 25000 }]);
    expect(june.quotations).toEqual({ issued: 3, approved: 1, declined: 1, pending: 1, approvalBasisPoints: 3333 });
    expect(june.cash.netCentavos).toBe(3000);
    expect((await get('2024-06-02', '2024-06-02')).sales).toEqual([]);
    expect((await get('2024-06-04', '2024-06-04', 'week')).sales).toMatchObject([
      { date: '2024-06-03', completed: 0, reversed: 1, salesCentavos: -30000, directCostCentavos: -12000 },
    ]);
    const reversed = await get('2024-06-04', '2024-06-04');
    expect(reversed.operating).toMatchObject({ salesCentavos: -30000, expensesCentavos: -2000, lossesCentavos: 1000, netCentavos: -17000 });
    expect(reversed.inventory).toMatchObject([
      { quantityBase: 1000, remnantCount: 0, valueCentavos: 10000, usedCentavos: -3000 },
      { quantityBase: 950, remnantCount: 0, valueCentavos: 19000, usedCentavos: -6000, damagedCentavos: 0, wasteCentavos: 1000 },
    ]);
    expect(reversed.receivables).toEqual([]);
    expect((await get('2024-06-01', '2024-06-04', 'month')).quotations).toMatchObject({ issued: 3, approved: 2, declined: 0 });
    expect((await get('2024-06-01', '2024-06-04', 'year')).sales).toEqual([
      { date: '2024-01-01', completed: 1, reversed: 1, salesCentavos: 0, directCostCentavos: 0 },
    ]);
    expect((await call('/finances/reports?from=2024-06-05&to=2024-06-01')).status).toBe(400);
  }, 20000);
});

describe('workspace security, audit history and recovery', () => {
  it('upgrades a TM11 database while preserving the owner, existing session and business data', async () => {
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    const baseline = join(directory.path, 'tm11-migrations');
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    const entries = journal.entries.slice(0, 10) as { tag: string }[];
    for (const { tag } of entries) copyFileSync(new URL(tag + '.sql', original), join(baseline, tag + '.sql'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));
    const previous = openDatabase(join(directory.path, 'tm12-upgrade.sqlite'), { create: true });
    try {
      migrate(previous.db, { migrationsFolder: baseline });
      await createOwner(previous.db, credentials);
      const { ids } = financeFixture(previous.db);
      const session = { tokenDigest: createHash('sha256').update('synthetic-existing-session').digest('hex'),
        userId: 1 as const, expiresAt: Date.now() + 100000 };
      previous.db.insert(sessions).values(session).run();
      applyMigrations(previous);
      applyMigrations(previous);
      expect(previous.sqlite.pragma('application_id', { simple: true })).toBe(workspaceApplicationId);
      expect(previous.sqlite.pragma('trusted_schema', { simple: true })).toBe(0);
      expect(previous.sqlite.pragma('synchronous', { simple: true })).toBe(2);
      expect(previous.db.select().from(users).get()).toMatchObject({ email: credentials.email });
      expect(previous.db.select().from(sessions).all()).toEqual([session]);
      expect(previous.db.select().from(jobOrders).get()?.id).toBe(ids[0]);
      expect(previous.db.select().from(auditLogs).all()).toEqual([]);
      previous.db.insert(vehicleMakes).values({ name: 'Synthetic make after upgrade' }).run();
      expect(previous.db.select().from(auditLogs).all()).toMatchObject([{ action: 'created', entity: 'vehicleMake' }]);
    } finally {
      previous.sqlite.close();
    }
  }, 20000);

  it('requires an owner on every private API and revokes all sessions after local password recovery', async () => {
    const { api, call } = await financeApi();
    for (const path of [
      '/calculator/options', '/customers', '/vehicles/options', '/materials', '/services/options', '/inventory/summary',
      '/job-orders', '/quotations', '/quotations/1/versions/1/pdf/customer', '/quotations/1/versions/1/pdf/owner',
      '/finances/reports', '/workspace/settings', '/workspace/audit',
    ]) {
      expect((await api(path)).status, path).toBe(401);
    }
    for (const path of ['/workspace/backup', '/materials', '/inventory/purchases', '/customers', '/finances/expenses']) {
      const response = await api(path, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: '{' });
      expect(response.status, path).toBe(401);
    }
    expect((await api('/workspace/backup', { method: 'POST', body: '{}' })).status).toBe(403);
    expect((await call('/workspace/audit?entity=invalid')).status).toBe(400);
    const tooBusy = await Promise.allSettled(Array.from({ length: 4 }, () =>
      signInOwner(connection.db, credentials.email, credentials.password)));
    const rejected = tooBusy.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({ reason: expect.any(AuthenticationBusy) });
    const second = await api('/auth/login', loginRequest());
    const secondCookie = (second.headers.get('set-cookie') ?? '').split(';')[0]!;
    expect(second.status).toBe(200);
    expect(connection.db.select().from(sessions).all()).toHaveLength(5);

    const recovered = { ...credentials, password: 'another synthetic recovery password' };
    await resetOwnerPassword(connection.db, recovered.password);
    expect(connection.db.select().from(sessions).all()).toEqual([]);
    expect((await call('/workspace/audit')).status).toBe(401);
    expect((await api('/auth/session', { headers: { cookie: secondCookie } })).status).toBe(401);
    expect((await api('/auth/login', loginRequest())).status).toBe(401);
    const login = await api('/auth/login', loginRequest(recovered));
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0]!;
    expect(login.status).toBe(200);
    expect((await api('/auth/logout', { method: 'POST', headers: { cookie, origin } })).status).toBe(204);

    const audit = connection.db.select().from(auditLogs).all();
    expect(audit).toContainEqual(expect.objectContaining({ actor: 'system', action: 'passwordReset', entityId: 1 }));
    expect(audit).toContainEqual(expect.objectContaining({ actor: 'system', action: 'signInRejected', entityId: null }));
    expect(audit).toContainEqual(expect.objectContaining({ actor: 'owner', action: 'signedOut', entityId: 1 }));
    expect(JSON.stringify(audit)).not.toMatch(/example\.test|passphrase|passwordHash|tokenDigest/);
  }, 20000);

  it('records only committed commerce events, keeps retries idempotent and protects audit entries', async () => {
    const { call, post } = await financeApi();
    const { db, sqlite } = connection;
    const { ids, packageId } = financeFixture(db);
    const id = ids[0]!;
    const jobPath = '/job-orders/' + id;
    expect((await post(jobPath + '/schedule', { revision: 1, scheduledOn: '2027-01-01' })).status).toBe(204);
    expect((await post(jobPath + '/start', { revision: 2 })).status).toBe(204);
    const input = { requestId: randomUUID(), revision: 3, usage: [], labor: [{ serviceId: packageId, minutes: 0 }], note: 'Sensitive fixture note' };
    const request = await Promise.all([post(jobPath + '/complete', input), post(jobPath + '/complete', input)]);
    expect(request.map((response) => response.status).sort()).toEqual([200, 201]);
    expect((await post(jobPath + '/complete', { ...input, note: 'Invalid retry' })).status).toBe(409);
    const payment = {
      requestId: randomUUID(), amountCentavos: 25000, kind: 'payment', occurredOn: '2024-08-10',
      method: 'bank', reference: 'PRIVATE-SYNTHETIC-REFERENCE', note: '',
    };
    const path = '/finances/jobs/' + id + '/payments';
    expect((await post(path, payment)).status).toBe(201);
    expect((await post(path, payment)).status).toBe(200);

    const materialId = reportingFilm(db, 'Audit test film', 1000);
    const receiptLine = { materialId, widthMm: 1000, quantityBase: 1000, rollCount: 1, costCentavos: 1000 };
    expect(() => recordReceipt(db, {
      requestId: randomUUID(), source: 'purchase', supplierId: null, reference: '', note: '', receivedOn: '2024-08-10',
      lines: [receiptLine, { ...receiptLine, materialId: 1000000 }],
    })).toThrow(/material/);

    const list = async (query = '') => await (await call('/workspace/audit' + query)).json() as CatalogPage<AuditEntry>;
    const jobs = await list('?entity=job');
    expect(jobs.total).toBe(4);
    expect(jobs.items.map((entry) => [entry.action, entry.entityId])).toEqual([
      ['completed', id], ['started', id], ['scheduled', id], ['converted', id],
    ]);
    expect((await list('?entity=job&page=2&pageSize=2')).items.map(({ action }) => action)).toEqual(['scheduled', 'converted']);
    expect((await list('?entity=quotation')).items.map(({ action, relatedId }) => [action, relatedId])).toEqual([
      ['approved', 1], ['issued', 1], ['created', null],
    ]);
    expect((await list('?entity=stockReceipt')).items).toEqual([]);
    expect((await list('?entity=payment')).items).toMatchObject([{ action: 'posted', entityId: 1, relatedId: id }]);
    const serialized = JSON.stringify(await list('?pageSize=100'));
    expect(serialized).not.toMatch(/PRIVATE-SYNTHETIC-REFERENCE|Sensitive fixture note|Finance fixture customer|example\.test/);

    expect(() => sqlite.exec('UPDATE audit_logs SET occurred_at = 1')).toThrow(/immutable/);
    expect(() => sqlite.exec('DELETE FROM audit_logs')).toThrow(/immutable/);
    expect(() => sqlite.exec("INSERT OR REPLACE INTO audit_logs (id, actor, action, entity) VALUES (1, 'system', 'restored', 'backup')"))
      .toThrow(/immutable/);
  }, 20000);

  it('exports an authenticated, standalone WAL snapshot and restores it to a fresh API instance', async () => {
    const { call, cookie: oldCookie, post } = await financeApi();
    const { db, sqlite } = connection;
    const [session] = db.select().from(sessions).all();
    const { ids, packageId } = financeFixture(db);
    const id = ids[0]!;
    changeJob(db, id, { revision: 1, action: 'start' });
    completeJob(db, id, {
      requestId: randomUUID(), revision: 2, usage: [], labor: [{ serviceId: packageId, minutes: 0 }], note: '',
    });
    const materialId = reportingFilm(db, 'Recovery fixture film', 55000);
    const receipt = recordReceipt(db, {
      requestId: randomUUID(), source: 'purchase', supplierId: null, reference: 'RECOVERY-FILM', receivedOn: '2024-08-10', note: '',
      lines: [{ materialId, quantityBase: 1000, widthMm: 1000, rollCount: 1, costCentavos: 55000 }],
    });
    expect((await post('/finances/jobs/' + id + '/payments', {
      requestId: randomUUID(), amountCentavos: 60000, occurredOn: '2024-08-10', method: 'cash', reference: '', note: '', kind: 'payment',
    })).status).toBe(201);
    expect((await post('/finances/purchases/' + receipt.id + '/payments', {
      requestId: randomUUID(), amountCentavos: 40000, occurredOn: '2024-08-10', method: 'bank', reference: '', note: '',
    })).status).toBe(201);
    expect(statSync(databasePath + '-wal').size).toBeGreaterThan(0);
    expect((await post('/workspace/backup', { password: 'invalid synthetic password' })).status).toBe(403);
    expect((await call('/workspace/audit?entity=backup').then((response) => response.json()))).toMatchObject({ total: 0 });
    const response = await post('/workspace/backup', { password: credentials.password });
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toBe('application/vnd.sqlite3');
    expect(response.headers.get('content-disposition')?.replaceAll('"', '')).toMatch(/^attachment; filename=tint-shop-[\dTZ-]+\.sqlite$/);

    const archived = join(directory.path, 'download.sqlite');
    const originalFile = Buffer.from(await response.arrayBuffer());
    writeFileSync(archived, originalFile);
    expect(originalFile.includes(Buffer.from(session!.tokenDigest))).toBe(false);
    const snapshot = new Database(archived, { readonly: true, fileMustExist: true });
    try {
      expect(snapshot.pragma('integrity_check', { simple: true })).toBe('ok');
      expect(snapshot.pragma('journal_mode', { simple: true })).toBe('delete');
      expect(snapshot.prepare('SELECT count(*) AS count FROM sessions').get()).toEqual({ count: 0 });
      expect(snapshot.prepare('SELECT amount_centavos FROM payments').get()).toEqual({ amount_centavos: 60000 });
      expect(snapshot.prepare('SELECT amount_centavos FROM supplier_payments').get()).toEqual({ amount_centavos: 40000 });
    } finally {
      snapshot.close();
    }
    expect(await (await call('/workspace/audit?entity=backup')).json()).toMatchObject({ items: [{ action: 'backupCreated', actor: 'owner' }] });
    expect(db.select().from(sessions).all()).toHaveLength(1);
    db.insert(vehicleMakes).values({ name: 'Only added after the backup' }).run();

    const invalid = join(directory.path, 'wrong-workspace.sqlite');
    const unrelated = new Database(invalid);
    unrelated.exec('CREATE TABLE invalid (id INTEGER PRIMARY KEY)');
    unrelated.close();
    const blocked = join(directory.path, 'blocked.sqlite');
    await expect(restoreSnapshot(invalid, blocked)).rejects.toThrow(/Choose a Tint Shop backup/);
    expect(existsSync(blocked)).toBe(false);
    writeFileSync(blocked + '-wal', 'synthetic stale sidecar');
    await expect(restoreSnapshot(archived, blocked)).rejects.toThrow(/sidecar already exists/);

    const restoredPath = join(directory.path, 'restored.sqlite');
    await expect(restoreSnapshot(archived, restoredPath)).resolves.toBe(restoredPath);
    await expect(restoreSnapshot(archived, databasePath)).rejects.toThrow(/already exists/);
    expect(existsSync(restoredPath + '-wal')).toBe(false);
    expect(readFileSync(archived).equals(originalFile)).toBe(true);
    await stopApi();
    sqlite.close();

    connection = openDatabase(restoredPath);
    expect(connection.db.select().from(vehicleMakes).all()).toEqual([]);
    expect(connection.db.select().from(auditLogs).all()).toContainEqual(expect.objectContaining({ action: 'restored', actor: 'system' }));
    const restoredApi = await startApi();
    expect((await restoredApi('/auth/session', { headers: { cookie: oldCookie } })).status).toBe(401);
    const login = await restoredApi('/auth/login', loginRequest());
    expect(login.status).toBe(200);
    const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0]!;
    expect(await (await restoredApi('/finances/jobs/' + id, { headers: { cookie } })).json())
      .toMatchObject({ receivedCentavos: 60000, dueCentavos: 90000, status: 'completed' });
    expect(await (await restoredApi('/inventory/summary', { headers: { cookie } })).json())
      .toMatchObject({ valueCentavos: 55000 });
  }, 25000);
});

function cncFixture(db: DatabaseConnection['db']) {
  const filmId = reportingFilm(db, 'Synthetic cutting film', 45000);
  const make = db.insert(vehicleMakes).values({ name: 'Synthetic cut make' }).returning().get();
  const model = db.insert(vehicleModels).values({ makeId: make.id, name: 'Synthetic cut model' }).returning().get();
  const positions = ['frontSide', 'quarter', 'rearSide'] as const;
  const template: VehicleVariantInput = {
    modelId: model.id, name: 'Synthetic template', generation: '', body: 'sedan', yearFrom: 2024, yearTo: 2024,
    imageUrl: '', notes: 'Private synthetic template notes',
    windows: [[1200, 500, 2], [400, 300, 1], [700, 400, 1]].map(([widthMm, heightMm, quantity], index) => ({
      id: null, name: 'Synthetic pane <A&>', position: positions[index]!, widthMm: widthMm!, heightMm: heightMm!,
      allowanceMm: 10, quantity: quantity!, optional: false, filmId, vltBasisPoints: 2000,
    })),
  };
  const { id: templateId } = saveVariant(db, template);
  const { id: customerId } = db.insert(customers).values({
    name: 'Private synthetic cut customer', phone: '', email: '', address: '', notes: '',
  }).returning().get();
  const packages = positions.map((position, index) => saveServicePackage(db, {
    name: 'Synthetic cut service ' + (index + 1), description: '', coverage: 'positions', positions: [position],
    includeOptional: false, filmId, wasteBasisPoints: index === 0 ? 1000 : 0, allowRotation: index === 0,
    consumables: [], laborRateId: null, laborMinutes: 0, equipmentCentavos: 0, additionalCentavos: 0,
    overhead: { type: 'fixed', value: 0 }, rule: { method: 'manual', value: 150000 }, vehicleRates: [],
  }).id);
  const quote: QuotationInput = {
    customerId, customerVehicleId: null, templateId, shopName: 'Synthetic tint shop', shopContact: '',
    validUntil: '2099-12-31', terms: 'Synthetic terms', warranty: 'Synthetic warranty',
    lines: packages.map((packageId) => ({ packageId, discount: { type: 'percent', value: 0 } })),
  };
  const quoteId = saveQuotation(db, quote).id;
  const number = issueQuotation(db, quoteId, 1, estimateQuotation(db, quote).token).number;
  decideQuotation(db, quoteId, { revision: 2, version: 1, outcome: 'approved', reference: '' });
  return { filmId, quoteId, number, templateId, template };
}

function cncRoll(db: DatabaseConnection['db'], materialId: number) {
  recordReceipt(db, {
    requestId: randomUUID(), source: 'opening', supplierId: null, receivedOn: '2024-08-10', reference: '', note: '',
    lines: [{ materialId, widthMm: 1000, quantityBase: 6000, rollCount: 1, costCentavos: 45000 }],
  });
  return db.select().from(inventoryLots).get()!.id;
}

describe('offline CNC exports', () => {
  it('binds a complete cut export to current reservations and preserves approved pattern geometry', async () => {
    const { api, call, post } = await financeApi();
    const { db, sqlite } = connection;
    const { filmId, quoteId, templateId, template } = cncFixture(db);
    const { id } = convertQuotation(db, quoteId);
    expect(convertQuotation(db, quoteId)).toEqual({ id, replayed: true });
    const path = '/job-orders/' + id;
    const cut = path + '/cut-plan';
    const pattern = '/vehicles/templates/' + templateId + '/pattern';
    expect((await api(cut)).status).toBe(401);
    expect((await api(cut + '/1/download')).status).toBe(401);
    expect((await api(cut + '/1/sheets/1/svg')).status).toBe(401);
    expect((await api(pattern + '/1')).status).toBe(401);
    const initial = await (await call(cut)).json() as CutPlan;
    expect(initial).toMatchObject({ planRevision: 1, sheets: [], template: { id: templateId, revision: 1 },
      unplaced: [{ patternId: 1, quantity: 2 }, { patternId: 2, quantity: 1 }, { patternId: 3, quantity: 1 }] });
    expect((await call(cut + '/1/download')).status).toBe(409);
    expect(db.select().from(jobCutPlans).all()).toHaveLength(1);

    const savedTemplate = getVariant(db, templateId);
    const firstWindowId = savedTemplate.windows[0]!.id;
    saveVariant(db, {
      ...template, windows: savedTemplate.windows.map((window) => ({
        ...window, widthMm: window.id === firstWindowId ? 1300 : window.widthMm,
      })),
    }, { id: templateId, revision: 1 });
    expect((await call(pattern + '/1')).status).toBe(409);
    const patternResponse = await call(pattern + '/2');
    expect(patternResponse.headers.get('content-disposition')).toContain('vehicle-pattern-' + templateId + '-r2.json');
    const vehiclePattern = vehiclePatternFileSchema.parse(await patternResponse.json()) as VehiclePatternFile;
    expect(vehiclePattern.windows[0]).toMatchObject({ glassWidthMm: 1300, id: firstWindowId });
    expect(JSON.stringify(vehiclePattern)).not.toContain('Private synthetic template notes');

    const lotId = cncRoll(db, filmId);
    recordOutgoing(db, { requestId: randomUUID(), lotId, remnantId: null, reason: 'used', quantityBase: 600,
      remnant: { widthMm: 600, lengthMm: 500 }, note: 'Synthetic offcut' });
    const remnant = db.select().from(filmRemnants).get()!;
    expect((await post(path + '/replan', { revision: 1 })).status).toBe(204);
    expect((await call(cut + '/1/download')).status).toBe(409);
    const lotsBefore = db.select().from(inventoryLots).all();
    const movementsBefore = db.select().from(stockMovements).all();
    const holdsBefore = db.select().from(stockReservations).all();

    const response = await call(cut + '/2/download');
    expect(response.status).toBe(200);
    expect(response.headers.get('content-disposition')).toContain('cut-plan-job-' + id + '-r2.json');
    expect(response.headers.get('cache-control')).toBe('no-store');
    const plan = cutPlanExportSchema.parse(await response.json());
    expect(plan).toMatchObject({
      planRevision: 2, quotationVersion: 1, units: 'mm', template: { id: templateId, revision: 1 }, unplaced: [],
      patterns: [
        { id: 1, windowId: firstWindowId, glassWidthMm: 1200, allowRotation: true, quantity: 2 },
        { id: 2, position: 'quarter', glassWidthMm: 400, allowRotation: false },
        { id: 3, position: 'rearSide', glassWidthMm: 700, allowRotation: false },
      ],
      sheets: [
        { id: 1, source: { kind: 'roll', id: lotId, offsetAlongMm: 0 }, widthMm: 1000, lengthMm: 2684,
          layoutLengthMm: 2440, bufferLengthMm: 244, placements: [
            { patternId: 1, acrossMm: 0, alongMm: 0, widthMm: 520, lengthMm: 1220, rotation: 90 },
            { patternId: 1, acrossMm: 0, alongMm: 1220, widthMm: 520, lengthMm: 1220, rotation: 90 },
          ] },
        { id: 2, source: { kind: 'remnant', id: remnant.id, offsetAlongMm: 0 }, widthMm: 600, lengthMm: 500,
          placements: [{ patternId: 2, rotation: 0, widthMm: 420, lengthMm: 320 }] },
        { id: 3, source: { kind: 'roll', id: lotId, offsetAlongMm: 2684 }, lengthMm: 420,
          placements: [{ patternId: 3, rotation: 0, widthMm: 720, lengthMm: 420 }] },
      ],
    });
    expect(JSON.stringify(plan)).not.toMatch(/Private synthetic cut customer|centavos|password/i);
    const svg = await call(cut + '/2/sheets/1/svg');
    expect(svg.headers.get('content-type')).toContain('image/svg+xml');
    const geometry = await svg.text();
    expect(geometry).toContain('width="1000mm" height="2684mm"');
    expect(geometry).toContain('<rect x="0" y="1220" width="520" height="1220" data-pattern-id="1"/>');
    expect(geometry.match(/<rect /g)).toHaveLength(2);
    expect(geometry).not.toContain('<A&>');
    expect((await call(cut + '/2/sheets/99/svg')).status).toBe(404);
    expect(db.select().from(inventoryLots).all()).toEqual(lotsBefore);
    expect(db.select().from(stockMovements).all()).toEqual(movementsBefore);
    expect(db.select().from(stockReservations).all()).toEqual(holdsBefore);
    expect(holdsBefore.find((hold) => hold.lotId === lotId)?.quantityBase).toBe(3104);
    expect(db.select().from(jobCutPlans).all().map(({ planRevision }) => planRevision)).toEqual([1, 2]);
    expect(() => sqlite.exec('DELETE FROM job_cut_plans')).toThrow(/immutable/);
    expect(() => sqlite.exec('UPDATE job_cut_plans SET snapshot = snapshot')).toThrow(/immutable/);
    expect((await post(path + '/cancel', { revision: 2, reason: 'Synthetic cancelled cut' })).status).toBe(204);
    expect((await call(cut + '/2/download')).status).toBe(409);
    expect(db.select().from(jobCutPlans).all()).toHaveLength(2);
  }, 25000);

  it('replays the TM12 upgrade and generates a legacy layout from held stock without modifying the job', () => {
    const original = new URL('../apps/api/drizzle/', import.meta.url);
    const baseline = join(directory.path, 'tm12-migrations');
    mkdirSync(join(baseline, 'meta'), { recursive: true });
    const journal = JSON.parse(readFileSync(new URL('meta/_journal.json', original), 'utf8'));
    const entries = journal.entries.slice(0, 11) as { tag: string }[];
    for (const { tag } of entries) copyFileSync(new URL(tag + '.sql', original), join(baseline, tag + '.sql'));
    writeFileSync(join(baseline, 'meta', '_journal.json'), JSON.stringify({ ...journal, entries }));
    const previous = openDatabase(join(directory.path, 'tm13-upgrade.sqlite'), { create: true });
    try {
      migrate(previous.db, { migrationsFolder: baseline });
      const { db } = previous;
      const { quoteId, number, filmId } = cncFixture(db);
      const lotId = cncRoll(db, filmId);
      const now = Date.now();
      const job = db.insert(jobOrders).values({ quotationId: quoteId, quotationVersion: 1, quotationNumber: number,
        customerName: 'Synthetic legacy job', vehicleLabel: '', salesCentavos: 450000, createdAt: now, updatedAt: now,
        createdOn: '2024-08-10', shortages: [] }).returning().get();
      const hold = db.insert(stockReservations).values({
        jobId: job.id, lotId, materialName: 'Synthetic cutting film', stockUnit: 'mm', quantityBase: 5000, reservedAt: now,
      }).returning().get();
      applyMigrations(previous);
      applyMigrations(previous);
      const plan = cutPlanExportSchema.parse(getCutPlan(db, job.id));
      expect(plan).toMatchObject({ jobId: job.id, planRevision: 1,
        sheets: [{ source: { offsetAlongMm: 0 } }, { source: { offsetAlongMm: 2684 } }, { source: { offsetAlongMm: 3004 } }] });
      expect(db.select().from(jobOrders).all()).toEqual([job]);
      expect(db.select().from(stockReservations).all()).toEqual([hold]);
      expect(db.select().from(jobCutPlans).all()).toEqual([]);
    } finally {
      previous.sqlite.close();
    }
  }, 20000);
});
