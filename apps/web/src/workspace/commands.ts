import { eq } from 'drizzle-orm';
import { auditQuerySchema } from '@tint/validation';
import { listAudit } from '../../../api/src/audit.js';
import { createCalculatorRouter } from '../../../api/src/calculator/routes.js';
import { createCustomersRouter } from '../../../api/src/customers/routes.js';
import { settings } from '../../../api/src/database/schema.js';
import { createFinanceRouter } from '../../../api/src/finance/routes.js';
import { createInventoryRouter } from '../../../api/src/inventory/routes.js';
import { createJobsRouter } from '../../../api/src/jobs/routes.js';
import { createMaterialsRouter } from '../../../api/src/materials/routes.js';
import { createQuotationsRouter } from '../../../api/src/quotations/routes.js';
import { createServicesRouter } from '../../../api/src/services/routes.js';
import { createVehiclesRouter } from '../../../api/src/vehicles/routes.js';
import { withWorkspace } from './database.js';
import { localRouter } from './router.js';
import { WorkspaceConflict } from './storage.js';

type Register = Parameters<typeof createMaterialsRouter>;
const groups: Record<string, (...args: Register) => unknown> = {
  calculator: createCalculatorRouter, customers: createCustomersRouter, finances: createFinanceRouter,
  inventory: createInventoryRouter, 'job-orders': createJobsRouter, materials: createMaterialsRouter,
  services: createServicesRouter, vehicles: createVehiclesRouter,
  async 'vehicle-reference'(db, router) {
    const { registerVehicleReference } = await import('./vehicle-reference.js');
    registerVehicleReference(db, router);
  },
  quotations(db, router) {
    createQuotationsRouter(db, router, async (...args) => {
      const { renderQuotationPdf } = await import('./pdf.js');
      return await renderQuotationPdf(...args);
    });
  },
  workspace(db, router) {
    router.get('/settings', (_input, result) => {
      const workspace = db.select({ currency: settings.currency, timezone: settings.timezone })
        .from(settings).where(eq(settings.id, 1)).get();
      if (!workspace) {
        result.status(503).json({ error: 'Workspace settings are unavailable.' });
        return;
      }
      result.json(workspace);
    });
    router.get('/audit', (input, result) => {
      const query = auditQuerySchema.safeParse(input.query);
      if (!query.success) {
        result.status(400).json({ error: 'Choose a valid audit history filter.' });
        return;
      }
      result.json(listAudit(db, query.data));
    });
  },
};

export async function runWorkspaceCommand(path: string, init?: RequestInit) {
  init?.signal?.throwIfAborted();
  const url = new URL(path, 'https://workspace.invalid');
  const method = init?.method?.toUpperCase() ?? 'GET';
  const group = url.pathname.split('/')[1] ?? '';
  const register = Object.hasOwn(groups, group) ? groups[group] : undefined;
  if (!register) return Response.json({ error: 'Workspace command not found.' }, { status: 404 });
  const body: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
  const readOnly = method === 'GET' || url.pathname === '/calculator/estimate' || url.pathname === '/quotations/preview';
  try {
    return await withWorkspace(async (_sqlite, db) => {
      init?.signal?.throwIfAborted();
      const router = localRouter();
      await register(db, router.registrar);
      return router.run(method, url, body);
    }, (result) => !readOnly && result.ok);
  } catch (error) {
    if (error instanceof WorkspaceConflict) return Response.json({ error: error.message }, { status: 409 });
    throw error;
  }
}
