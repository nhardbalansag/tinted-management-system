import 'fake-indexeddb/auto';
import { createRequire } from 'node:module';
import { expect, test, vi } from 'vitest';
import { createOwner } from '../../../api/src/auth.js';
import { openDatabase } from '../../../api/src/database/connection.js';
import { applyMigrations } from '../../../api/src/database/migrations.js';
import { referenceBodies, vehicleReferences } from '../features/vehicles/vehicle-reference-data.js';
import { runWorkspaceCommand } from './commands.js';
import { exportWorkspace, importWorkspace, initializeWorkspace, withWorkspace } from './database.js';

vi.mock('sql.js/dist/sql-wasm-browser.wasm?url', () => ({
  default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'),
}));

const suppliers = '/materials/suppliers';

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
  const command = (path: string, method: string, body: object) =>
    runWorkspaceCommand(path, { method, body: JSON.stringify(body) });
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
  expect(await repeated.json()).toEqual({ id, created: false });
  expect(await (await runWorkspaceCommand(templatePath)).json()).toMatchObject({
    revision: 2, windows: [{ name: window.name, widthMm: window.widthMm }],
  });
});
