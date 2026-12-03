import 'fake-indexeddb/auto';
import { createRequire } from 'node:module';
import { expect, test, vi } from 'vitest';
import { createOwner } from '../../../api/src/auth.js';
import { openDatabase } from '../../../api/src/database/connection.js';
import { applyMigrations } from '../../../api/src/database/migrations.js';
import { publishedGlassByVehicle } from '../features/vehicles/published-glass.js';
import { referenceBodies, vehicleReferences } from '../features/vehicles/vehicle-reference-data.js';
import { runWorkspaceCommand } from './commands.js';
import { exportWorkspace, importWorkspace, initializeWorkspace, withWorkspace } from './database.js';

vi.mock('sql.js/dist/sql-wasm-browser.wasm?url', () => ({
  default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'),
}));

const suppliers = '/materials/suppliers';
const command = (path: string, method: string, body: object) =>
  runWorkspaceCommand(path, { method, body: JSON.stringify(body) });

function addSupplier(name: string) {
  return runWorkspaceCommand(suppliers, {
    method: 'POST',
    body: JSON.stringify({ name, contactName: '', phone: '', email: '', notes: '' }),
  });
}

async function supplierNames() {
  const result = await runWorkspaceCommand(suppliers);
  const data = await result.json() as { items: { name: string }[] };
  return data.items.map(({ name }) => name);
}

test('browser workspace saves, rejects a conflicting write, and restores a SQLite backup', async () => {
  await initializeWorkspace();
  expect((await addSupplier('Synthetic film supplier')).status).toBe(201);
  const results = await Promise.all([addSupplier('Synthetic A'), addSupplier('Synthetic B')]);
  expect(results.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(await supplierNames()).toHaveLength(2);

  const original = await supplierNames();
  const { file, filename } = await exportWorkspace();
  expect((await addSupplier('Added after backup')).status).toBe(201);
  await expect(importWorkspace(new File(['invalid'], 'bad.sqlite'))).rejects.toThrow('Choose a Tint Shop SQLite backup.');
  expect(await supplierNames()).toContain('Added after backup');
  await importWorkspace(new File([file], filename));
  expect(await supplierNames()).toEqual(original);
});

test('a legacy SQLite workspace imports its business records and discards owner credentials', async () => {
  const legacy = openDatabase(':memory:', { create: true });
  try {
    applyMigrations(legacy);
    await createOwner(legacy.db, { email: 'legacy-owner@example.test', password: 'synthetic-legacy-workspace' });
    legacy.sqlite.prepare("INSERT INTO suppliers (name, contact_name, email, phone, notes) VALUES (?, '', '', '', '')")
      .run('Synthetic legacy supplier');
    await importWorkspace(new File([new Uint8Array(legacy.sqlite.serialize())], 'legacy.sqlite'));
    expect(await supplierNames()).toEqual(['Synthetic legacy supplier']);
    const owners = await withWorkspace((db) => db.exec('SELECT id FROM users'));
    expect(owners).toEqual([]);
  } finally {
    legacy.sqlite.close();
  }
});

test('a reference model reuses catalog records and preserves saved measurements across repeated selection', async () => {
  await initializeWorkspace();
  const entry = vehicleReferences.find(({ make, model }) => make === 'Honda' && model === 'Prelude')!;
  const useModel = (year: number) => command('/vehicle-reference/templates', 'POST', { referenceId: entry.id, year });
  const listMakes = async () => (await (await runWorkspaceCommand('/vehicles/makes')).json()).items;

  expect(new Set(vehicleReferences.map(({ id }) => id)).size).toBe(vehicleReferences.length);
  expect(new Set(vehicleReferences.map(({ body }) => body))).toEqual(new Set(Object.keys(referenceBodies)));
  expect((await useModel(entry.from - 1)).status).toBe(400);
  expect(await listMakes()).toEqual([]);

  const make = await (await command('/vehicles/makes', 'POST', { name: 'HONDA' })).json();
  const model = await (await command('/vehicles/models', 'POST', { makeId: make.id, name: 'PRELUDE' })).json();
  const response = await useModel(entry.from);
  expect(response.status).toBe(201);
  const { id } = await response.json() as { id: number };
  const templatePath = '/vehicles/templates/' + id;
  const original = await (await runWorkspaceCommand(templatePath)).json();
  expect(original).toMatchObject({ modelId: model.id, yearFrom: entry.from, yearTo: entry.from, body: 'custom', windows: [] });
  expect(await listMakes()).toEqual([{ id: make.id, name: 'HONDA' }]);

  const { modelId, name, generation, yearFrom, yearTo, body, imageUrl, notes, revision } = original;
  const window = { id: null, name: 'Synthetic pane', position: 'custom', widthMm: 900, heightMm: 400,
    quantity: 1, allowanceMm: 5, filmId: null, vltBasisPoints: null, optional: false };
  expect((await command(templatePath, 'PUT', {
    modelId, name, generation, yearFrom, yearTo, body, imageUrl, notes, revision, windows: [window],
  })).status).toBe(200);
  const repeated = await useModel(entry.from);
  expect(repeated.status).toBe(200);
  expect(await repeated.json()).toEqual({ id, created: false, addedPublished: false });
  expect(await (await runWorkspaceCommand(templatePath)).json()).toMatchObject({
    revision: 2, windows: [{ name: window.name, widthMm: window.widthMm }],
  });
});

test('published fitments map to catalog models and use distinct model year ranges', () => {
  for (const [vehicleId, fitments] of Object.entries(publishedGlassByVehicle)) {
    const vehicle = vehicleReferences.find(({ id }) => id === vehicleId);
    expect(vehicle, vehicleId).toBeDefined();
    const years = new Set<number>();
    for (const { from, through, panes } of fitments) {
      expect(from, vehicleId).toBeGreaterThanOrEqual(vehicle!.from);
      expect(through, vehicleId).toBeLessThanOrEqual(vehicle!.through);
      expect(through, vehicleId).toBeGreaterThanOrEqual(from);
      for (let year = from; year <= through; year++) {
        expect(years.has(year), vehicleId + ' ' + year).toBe(false);
        years.add(year);
      }
      expect(panes.length, vehicleId).toBeGreaterThan(0);
      for (const pane of panes) {
        expect(new URL(pane.source.url).protocol).toBe('https:');
        expect(pane.widthMm, pane.part).toBeGreaterThan(0);
        expect(pane.heightMm, pane.part).toBeGreaterThan(0);
      }
    }
  }
});

test('published glass fills an opted-in empty template and preserves subsequent shop measurements', async () => {
  await initializeWorkspace();
  const referenceId = 'Toyota/Innova/mpv/2014';
  const useModel = (year: number, includePublished: boolean) =>
    command('/vehicle-reference/templates', 'POST', { referenceId, year, includePublished });

  const unlistedYear = await (await useModel(2014, true)).json();
  expect(unlistedYear).toMatchObject({ created: true, addedPublished: false });
  const opening = await useModel(2018, false);
  expect(opening.status).toBe(201);
  const { id } = await opening.json() as { id: number };
  const path = '/vehicles/templates/' + id;
  const { modelId, name, generation, yearFrom, yearTo, body, revision } = await (await runWorkspaceCommand(path)).json();
  const metadata = { modelId, name, generation, yearFrom, yearTo, body, imageUrl: 'https://example.test/reference.png' };
  expect((await command(path, 'PUT', { ...metadata, notes: 'Shop notes', revision, windows: [] })).status).toBe(200);

  const imported = await useModel(2018, true);
  expect(imported.status).toBe(200);
  expect(await imported.json()).toEqual({ id, created: false, addedPublished: true });
  const template = await (await runWorkspaceCommand(path)).json();
  expect(template).toMatchObject({
    ...metadata, revision: 3,
    windows: [
      { position: 'windshield', widthMm: 1450, heightMm: 1057, quantity: 1, optional: true, filmId: null },
      { position: 'rearWindshield', widthMm: 1465, heightMm: 487, quantity: 1, optional: true, filmId: null },
    ],
  });
  expect(template.notes).toContain('Shop notes');
  expect(template.notes).toContain('AN140-L-VP LFW-X');

  const window = { id: template.windows[0].id, name: 'Shop-measured windshield', position: 'windshield',
    widthMm: 1440, heightMm: 1030, quantity: 1, allowanceMm: 5, optional: false, filmId: null, vltBasisPoints: null };
  expect((await command(path, 'PUT', {
    ...metadata, notes: template.notes, revision: template.revision, windows: [window],
  })).status).toBe(200);
  expect(await (await useModel(2018, true)).json()).toEqual({ id, created: false, addedPublished: false });
  expect(await (await runWorkspaceCommand(path)).json()).toMatchObject({ revision: 4, windows: [window] });
});
