import 'fake-indexeddb/auto';
import { createRequire } from 'node:module';
import { expect, test, vi } from 'vitest';
import { createOwner } from '../../../api/src/auth.js';
import { openDatabase } from '../../../api/src/database/connection.js';
import { applyMigrations } from '../../../api/src/database/migrations.js';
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
