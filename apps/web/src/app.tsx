import { useQuery } from '@tanstack/react-query';
import { Navigate, Route, Routes } from 'react-router';
import { CalculatorPage } from './features/calculator/calculator-page.js';
import { Dashboard } from './features/dashboard.js';
import { InventoryLayout } from './features/inventory/inventory-layout.js';
import { LotsView, MovementsView, ReceiptsView, RemnantsView, StockView } from './features/inventory/inventory-views.js';
import { CatalogLayout } from './features/materials/catalog-layout.js';
import { CategoryDirectory, SupplierDirectory } from './features/materials/directories.js';
import { MaterialList } from './features/materials/material-list.js';
import { SignIn } from './features/sign-in.js';
import { MakeDirectory, ModelDirectory, VehicleLayout } from './features/vehicles/vehicle-layout.js';
import { VehicleTemplates } from './features/vehicles/vehicle-templates.js';
import { WorkspaceSettings } from './features/workspace-settings.js';
import { WorkspaceLayout } from './layouts/workspace-layout.js';
import { getOwnerSession, sessionKey } from './lib/api.js';

export function App() {
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => getOwnerSession(signal),
    retry: false,
  });

  if (session.isPending) {
    return <main className="screen-state" role="status">Opening your workspace…</main>;
  }

  if (session.isError) {
    return (
      <main className="screen-state">
        <h1>Couldn’t connect to the workspace</h1>
        <p>Check that the Tint Shop server is running, then try again.</p>
        <button className="button-primary" onClick={() => void session.refetch()} disabled={session.isFetching}>
          {session.isFetching ? 'Connecting…' : 'Try again'}
        </button>
      </main>
    );
  }

  if (!session.data) return <SignIn />;

  return (
    <Routes>
      <Route element={<WorkspaceLayout owner={session.data} />}>
        <Route index element={<Dashboard />} />
        <Route path="materials" element={<CatalogLayout />}>
          <Route index element={<MaterialList />} />
          <Route path="categories" element={<CategoryDirectory />} />
          <Route path="suppliers" element={<SupplierDirectory />} />
        </Route>
        <Route path="inventory" element={<InventoryLayout />}>
          <Route index element={<StockView />} />
          <Route path="lots" element={<LotsView />} />
          <Route path="remnants" element={<RemnantsView />} />
          <Route path="receipts" element={<ReceiptsView />} />
          <Route path="movements" element={<MovementsView />} />
        </Route>
        <Route path="vehicles" element={<VehicleLayout />}>
          <Route index element={<VehicleTemplates />} />
          <Route path="makes" element={<MakeDirectory />} />
          <Route path="models" element={<ModelDirectory />} />
        </Route>
        <Route path="calculator" element={<CalculatorPage />} />
        <Route path="settings" element={<WorkspaceSettings />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
