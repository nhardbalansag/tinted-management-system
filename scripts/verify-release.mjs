import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempDisposable, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const run = promisify(execFile);
const owner = { email: 'release-owner@example.test', password: 'synthetic-release-owner-only' };
const businessDate = new Intl.DateTimeFormat('en-CA', { dateStyle: 'short', timeZone: 'Asia/Manila' });
const receiptCost = 3_000_000;
const revenuePerJob = 180_000;
const filmPerJob = 6_000;
const laborPerJob = 16_000;
const expense = 35_000;

async function availablePort() {
  const reservation = createServer();
  reservation.listen(0, '127.0.0.1');
  await once(reservation, 'listening');
  const port = reservation.address().port;
  await new Promise((done) => reservation.close(done));
  return port;
}

async function startRelease(release, databasePath) {
  const port = await availablePort();
  const origin = 'http://127.0.0.1:' + port;
  const child = spawn(process.execPath, ['apps/api/dist/server.js'], {
    cwd: release, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), PUBLIC_ORIGIN: origin, DATABASE_PATH: databasePath },
  });
  let output = '';
  let exited = false;
  child.stdout.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  child.stderr.setEncoding('utf8').on('data', (chunk) => { output += chunk; });
  const finished = new Promise((done) => {
    child.once('exit', () => { exited = true; done(); });
    child.once('error', (error) => { output += error.message; exited = true; done(); });
  });
  async function stop() {
    if (!exited) child.kill();
    await finished;
  }

  const deadline = performance.now() + 20_000;
  while (!exited && performance.now() < deadline) {
    if (output.includes('workspace listening at ' + origin)) return { origin, stop };
    await delay(50);
  }
  await stop();
  throw new Error('Compiled workspace did not start. ' + output.trim());
}

function apiClient(origin, cookie = '') {
  return async (path, options = {}) => {
    const { body, status = 200, method = body === undefined ? 'GET' : 'POST' } = options;
    const response = await fetch(origin + '/api' + path, {
      method, headers: { cookie, origin, ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    if (response.status !== status) {
      throw new Error(method + ' ' + path + ' expected ' + status + ', received ' + response.status + '. ' + (await response.text()).slice(0, 300));
    }
    return response;
  };
}

async function login(origin) {
  const response = await apiClient(origin)('/auth/login', { body: owner });
  const cookie = response.headers.get('set-cookie')?.split(';')[0];
  assert.match(cookie ?? '', /^tint_session=[A-Za-z0-9_-]+$/);
  await response.json();
  return cookie;
}

async function verifyWeb(origin) {
  const publicApi = apiClient(origin);
  assert.deepEqual(await (await publicApi('/health')).json(), { status: 'ok', database: 'ready' });
  await (await publicApi('/finances/reports', { status: 401 })).json();
  const page = await fetch(origin + '/reports', { headers: { accept: 'text/html' } });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('cache-control'), 'no-cache');
  const script = /src="(\/assets\/[^"]+\.js)"/.exec(await page.text())?.[1];
  assert.ok(script, 'The production page must load a fingerprinted bundle.');
  const asset = await fetch(origin + script);
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get('cache-control'), 'public, max-age=31536000, immutable');
  const bytes = (await asset.arrayBuffer()).byteLength;
  const missing = await fetch(origin + '/assets/missing-release-chunk.js');
  assert.equal(missing.status, 404);
  await missing.text();
  return bytes;
}

async function createRecords(api, date, customerCount) {
  const create = async (path, body) => (await (await api(path, { body, status: 201 })).json()).id;
  const supplierId = await create('/materials/suppliers', {
    name: 'Synthetic release supplier', contactName: '', phone: '', email: '', notes: '',
  });
  const filmId = await create('/materials', {
    name: 'Synthetic release film', code: 'RELEASE-FILM', kind: 'film', brand: '', categoryId: 1, supplierId,
    stockUnit: 'mm', purchaseUnit: 'roll', purchaseQuantityBase: 30_000, purchaseCostCentavos: 300_000,
    lowStockThresholdBase: 3000, rollWidthMm: 1000, filmType: 'ceramic', vltBasisPoints: 2000, warrantyMonths: 36,
  });
  const receiptId = await create('/inventory/purchases', {
    requestId: randomUUID(), source: 'purchase', supplierId, receivedOn: date, reference: 'SYNTHETIC-RELEASE', note: '',
    lines: [{ materialId: filmId, quantityBase: 30_000, rollCount: 10, widthMm: 1000, costCentavos: receiptCost }],
  });
  await create('/finances/purchases/' + receiptId + '/payments', cash(date, receiptCost));

  const makeId = await create('/vehicles/makes', { name: 'Synthetic Motors' });
  const modelId = await create('/vehicles/models', { makeId, name: 'Release model' });
  const templateId = await create('/vehicles/templates', {
    modelId, name: 'Release template', generation: '', body: 'sedan', yearFrom: 2025, yearTo: 2025, imageUrl: '', notes: '',
    windows: [{ id: null, name: 'Side pane', position: 'frontSide', widthMm: 400, heightMm: 500, quantity: 2,
      allowanceMm: 5, optional: false, filmId, vltBasisPoints: 2000 }],
  });
  const laborRateId = await create('/services/labor-rates', { name: 'Synthetic installer', hourlyCentavos: 32_000 });
  const packageId = await create('/services/packages', {
    name: 'Synthetic installation service', description: '', coverage: 'all', positions: [], includeOptional: false, filmId,
    wasteBasisPoints: 500, allowRotation: false, consumables: [], laborRateId, laborMinutes: 30, equipmentCentavos: 0,
    additionalCentavos: 0, overhead: { type: 'fixed', value: 0 }, rule: { method: 'manual', value: revenuePerJob }, vehicleRates: [],
  });
  const categoryId = await create('/finances/categories', { name: 'Synthetic release operating costs' });
  await create('/finances/expenses', { ...cash(date, expense), categoryId, description: 'Synthetic shop expenses', payee: '' });

  const customers = [];
  for (let i = 1; i <= customerCount; i++) {
    const customerId = await create('/customers', { name: 'Synthetic customer ' + i, phone: '', email: '', address: '', notes: '' });
    const customerVehicleId = await create('/customers/' + customerId + '/vehicles', {
      make: 'Synthetic Motors', model: 'Release model', year: 2025, plate: null, color: '', variantId: templateId, notes: '',
    });
    customers.push({ customerId, customerVehicleId });
  }
  return { templateId, packageId, customers };
}

function cash(occurredOn, amountCentavos) {
  return { requestId: randomUUID(), occurredOn, amountCentavos, method: 'bank', reference: '', note: '' };
}

async function installJob(api, fixture, date, index, directory) {
  const quotation = {
    ...fixture.customers[index % fixture.customers.length], templateId: fixture.templateId, shopName: 'Synthetic release shop',
    shopContact: '', validUntil: '2099-12-31', terms: 'Synthetic terms', warranty: 'Synthetic warranty',
    lines: [{ packageId: fixture.packageId, discount: { type: 'percent', value: 0 } }],
  };
  const { id: quoteId } = await (await api('/quotations', { body: quotation, status: 201 })).json();
  const { token } = await (await api('/quotations/preview', { body: quotation })).json();
  const quote = '/quotations/' + quoteId;
  await (await api(quote + '/issue', { body: { revision: 1, token }, status: 201 })).json();
  await api(quote + '/decision/approved', { body: { revision: 2, version: 1, reference: 'Synthetic approval' }, status: 204 });
  const { id: jobId } = await (await api('/job-orders/from-quotation', { body: { quotationId: quoteId }, status: 201 })).json();
  const job = '/job-orders/' + jobId;
  const payments = '/finances/jobs/' + jobId + '/payments';
  const cut = await (await api(job + '/cut-plan')).json();
  assert.equal(cut.unplaced.length, 0);
  assert.equal(cut.sheets[0].placements.length, 2);

  if (index === 0) {
    const pdf = Buffer.from(await (await api(quote + '/versions/1/pdf/customer')).arrayBuffer());
    assert.equal(pdf.subarray(0, 5).toString(), '%PDF-');
    const document = await (await api(job + '/cut-plan/' + cut.planRevision + '/download')).text();
    await writeFile(join(directory, 'cut-plan.json'), document);
    await api(job + '/schedule', { body: { revision: 1, scheduledOn: date }, status: 204 });
  }
  const revision = index === 0 ? 2 : 1;
  await (await api(payments, { body: { ...cash(date, 45_000), kind: 'deposit' }, status: 201 })).json();
  await api(job + '/start', { body: { revision }, status: 204 });
  await (await api(job + '/complete', {
    body: { requestId: randomUUID(), revision: revision + 1,
      usage: [{ kind: 'roll', id: cut.sheets[0].source.id, quantityBase: 600, offcut: null }],
      labor: [{ serviceId: fixture.packageId, minutes: 30 }], note: '' },
    status: 201,
  })).json();
  const balance = { ...cash(date, revenuePerJob - 45_000), kind: 'payment' };
  await (await api(payments, { body: balance, status: 201 })).json();
  if (index === 0) await (await api(payments, { body: balance, status: 200 })).json();
}

async function checkBalances(api, range, jobs) {
  const report = await (await api('/finances/reports?' + range)).json();
  const salesCentavos = jobs * revenuePerJob;
  const materialCentavos = jobs * filmPerJob;
  const laborCentavos = jobs * laborPerJob;
  const grossCentavos = salesCentavos - materialCentavos - laborCentavos;
  assert.deepEqual(report.operating, {
    salesCentavos, materialCentavos, laborCentavos, grossCentavos,
    expensesCentavos: expense, lossesCentavos: 0, netCentavos: grossCentavos - expense,
  });
  assert.equal(report.cash.receivedCentavos, salesCentavos);
  assert.equal(report.cash.supplierPaidCentavos, receiptCost);
  assert.equal(report.cash.netCentavos, salesCentavos - receiptCost - expense);
  assert.deepEqual(report.receivables, []);
  assert.equal(report.quotations.approved, jobs);
  assert.equal(report.sales.reduce((sum, row) => sum + row.completed, 0), jobs);
  const stock = await (await api('/inventory/summary')).json();
  assert.equal(stock.valueCentavos, receiptCost - materialCentavos);
  return { report, stock };
}

async function measure(api, range) {
  const routes = [
    '/inventory/summary', '/job-orders?pageSize=20', '/finances/reports?' + range,
    '/finances/cash?pageSize=20&' + range, '/workspace/audit?pageSize=20',
  ];
  const concurrency = 4;
  const count = 120;
  const samples = [];
  const began = performance.now();
  await Promise.all(Array.from({ length: concurrency }, async (_, worker) => {
    for (let i = worker; i < count; i += concurrency) {
      const start = performance.now();
      await (await api(routes[i % routes.length])).json();
      samples.push(performance.now() - start);
    }
  }));
  samples.sort((a, b) => a - b);
  const percentile = (ratio) => Number(samples[Math.ceil(count * ratio) - 1].toFixed(1));
  return { requests: count, concurrency, p50Ms: percentile(0.5), p95Ms: percentile(0.95),
    elapsedMs: Math.round(performance.now() - began) };
}

async function verify([releasePath, count = '200', ...extra]) {
  const jobs = Number(count);
  if (extra.length || !Number.isInteger(jobs) || jobs < 1 || jobs > 500) {
    throw new Error('Use npm run release:verify -- [staged-folder] [jobs from 1 to 500].');
  }
  const release = resolve(releasePath ?? '.');
  const fixture = await mkdtempDisposable(join(tmpdir(), 'tint-release-check-'));
  const dbPath = join(fixture.path, 'shop.sqlite');
  const snapshot = join(fixture.path, 'backup.sqlite');
  const recovered = join(fixture.path, 'recovered.sqlite');
  const exec = (args, databasePath = dbPath) => run(process.execPath, args, {
    cwd: release, windowsHide: true, env: { ...process.env, DATABASE_PATH: databasePath },
  });

  try {
    await exec(['apps/api/dist/database/migrate.js']);
    await exec(['apps/api/dist/database/migrate.js']);
    const moduleUrl = (file) => pathToFileURL(join(release, 'apps/api/dist', file)).href;
    const [{ openDatabase }, { createOwner }] = await Promise.all([
      import(moduleUrl('database/connection.js')), import(moduleUrl('auth.js')),
    ]);
    const connection = openDatabase(dbPath);
    try { await createOwner(connection.db, owner); } finally { connection.sqlite.close(); }

    const app = await startRelease(release, dbPath);
    let saved;
    let cookie;
    let entryBytes;
    let load;
    const date = businessDate.format();
    let range;
    try {
      entryBytes = await verifyWeb(app.origin);
      cookie = await login(app.origin);
      const api = apiClient(app.origin, cookie);
      const records = await createRecords(api, date, Math.min(jobs, 20));
      for (let index = 0; index < jobs; index++) await installJob(api, records, date, index, fixture.path);
      await exec(['apps/api/dist/cnc/validate-cli.js', join(fixture.path, 'cut-plan.json')]);
      const to = businessDate.format();
      range = new URLSearchParams({ from: date, to }).toString();
      saved = await checkBalances(api, range, jobs);
      load = await measure(api, range);
      await exec(['apps/api/dist/database/recovery-cli.js', 'backup', snapshot]);
    } finally {
      await app.stop();
    }

    await exec(['apps/api/dist/database/recovery-cli.js', 'restore', snapshot, recovered]);
    const restored = await startRelease(release, recovered);
    try {
      await (await apiClient(restored.origin, cookie)('/auth/session', { status: 401 })).json();
      const restoredCookie = await login(restored.origin);
      assert.deepEqual(await checkBalances(apiClient(restored.origin, restoredCookie), range, jobs), saved);
    } finally {
      await restored.stop();
    }
    console.log(JSON.stringify({
      jobs, rolls: 10, entryBytes, ...load, revenueCentavos: saved.report.operating.salesCentavos,
      inventoryCentavos: saved.stock.valueCentavos, netOperatingCentavos: saved.report.operating.netCentavos,
      netCashCentavos: saved.report.cash.netCentavos, recovery: 'verified',
    }, null, 2));
  } finally {
    await fixture.remove();
  }
}

try {
  await verify(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Release verification failed.');
  process.exitCode = 1;
}
