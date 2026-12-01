import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { InventoryLayout } from './features/inventory/inventory-layout.js';
import { LotsView, MovementsView, ReceiptsView, RemnantsView, ReservationsView, StockView } from './features/inventory/inventory-views.js';
import { CatalogLayout } from './features/materials/catalog-layout.js';
import { CategoryDirectory, SupplierDirectory } from './features/materials/directories.js';
import { MaterialList } from './features/materials/material-list.js';
import { SignIn } from './features/sign-in.js';
import { MakeDirectory, ModelDirectory, VehicleLayout } from './features/vehicles/vehicle-layout.js';
import { VehicleTemplates } from './features/vehicles/vehicle-templates.js';
import { WorkspaceLayout } from './layouts/workspace-layout.js';
import { getOwnerSession, sessionExpiredEvent, sessionKey } from './lib/api.js';

const WorkspaceSettings = lazy(() => import('./features/workspace-settings.js').then((module) => ({ default: module.WorkspaceSettings })));
const AuditHistoryPage = lazy(() => import('./features/workspace-audit.js').then((module) => ({ default: module.AuditHistoryPage })));
const Dashboard = lazy(() => import('./features/dashboard.js').then((module) => ({ default: module.Dashboard })));
const ForecastPage = lazy(() => import('./features/finance/forecast-page.js').then((module) => ({ default: module.ForecastPage })));
const ReportsPage = lazy(() => import('./features/finance/reports-page.js').then((module) => ({ default: module.ReportsPage })));
const PurchasePaymentsPage = lazy(() => import('./features/finance/supplier-page.js').then((module) => ({ default: module.PurchasePaymentsPage })));
const FinanceLayout = lazy(() => import('./features/finance/cash-page.js').then((module) => ({ default: module.FinanceLayout })));
const CashActivityPage = lazy(() => import('./features/finance/cash-page.js').then((module) => ({ default: module.CashActivityPage })));
const AccountsPage = lazy(() => import('./features/finance/accounts-page.js').then((module) => ({ default: module.AccountsPage })));
const JobPaymentsPage = lazy(() => import('./features/finance/accounts-page.js').then((module) => ({ default: module.JobPaymentsPage })));
const ExpensesPage = lazy(() => import('./features/finance/expense-pages.js').then((module) => ({ default: module.ExpensesPage })));
const ExpenseCategoriesPage = lazy(() => import('./features/finance/expense-pages.js').then((module) => ({ default: module.ExpenseCategoriesPage })));
const JobOrdersPage = lazy(() => import('./features/jobs/job-pages.js').then((module) => ({ default: module.JobOrdersPage })));
const JobOrderPage = lazy(() => import('./features/jobs/job-pages.js').then((module) => ({ default: module.JobOrderPage })));
const QuotationsPage = lazy(() => import('./features/quotations/quotation-pages.js').then((module) => ({ default: module.QuotationsPage })));
const QuotationPage = lazy(() => import('./features/quotations/quotation-pages.js').then((module) => ({ default: module.QuotationPage })));
const CustomersPage = lazy(() => import('./features/customers/customer-pages.js').then((module) => ({ default: module.CustomersPage })));
const CustomerProfilePage = lazy(() => import('./features/customers/customer-pages.js').then((module) => ({ default: module.CustomerProfilePage })));
const CalculatorPage = lazy(() => import('./features/calculator/calculator-page.js').then((module) => ({ default: module.CalculatorPage })));
const ServicesLayout = lazy(() => import('./features/services/service-list.js').then((module) => ({ default: module.ServicesLayout })));
const ServiceList = lazy(() => import('./features/services/service-list.js').then((module) => ({ default: module.ServiceList })));
const ServiceEditor = lazy(() => import('./features/services/service-editor.js').then((module) => ({ default: module.ServiceEditor })));
const LaborRatesPage = lazy(() => import('./features/services/service-settings.js').then((module) => ({ default: module.LaborRatesPage })));
const PricingDefaultsPage = lazy(() => import('./features/services/service-settings.js').then((module) => ({ default: module.PricingDefaultsPage })));

export function App() {
  const queryClient = useQueryClient();
  const session = useQuery({
    queryKey: sessionKey,
    queryFn: ({ signal }) => getOwnerSession(signal),
    retry: false,
    refetchInterval: (query) => query.state.data ? 60_000 : false,
  });

  useEffect(() => {
    const expire = () => {
      void queryClient.cancelQueries({ queryKey: sessionKey });
      queryClient.setQueryData(sessionKey, null);
    };
    window.addEventListener(sessionExpiredEvent, expire);
    return () => window.removeEventListener(sessionExpiredEvent, expire);
  }, [queryClient]);

  useEffect(() => {
    if (session.data !== null) return;
    const privateQueries = { predicate: (query: { queryKey: readonly unknown[] }) => query.queryKey[0] !== sessionKey[0] };
    void queryClient.cancelQueries(privateQueries);
    queryClient.removeQueries(privateQueries);
  }, [queryClient, session.data]);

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
        <Route index element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading dashboard…</p>}><Dashboard /></Suspense>
        )} />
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
          <Route path="reservations" element={<ReservationsView />} />
        </Route>
        <Route path="vehicles" element={<VehicleLayout />}>
          <Route index element={<VehicleTemplates />} />
          <Route path="makes" element={<MakeDirectory />} />
          <Route path="models" element={<ModelDirectory />} />
        </Route>
        <Route path="calculator" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading calculator…</p>}><CalculatorPage /></Suspense>
        )} />
        <Route path="services" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading service workspace…</p>}><ServicesLayout /></Suspense>
        )}>
          <Route index element={<ServiceList />} />
          <Route path="packages/new" element={<ServiceEditor />} />
          <Route path="packages/:id" element={<ServiceEditor />} />
          <Route path="labor" element={<LaborRatesPage />} />
          <Route path="defaults" element={<PricingDefaultsPage />} />
        </Route>
        <Route path="customers" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading customers…</p>}><CustomersPage /></Suspense>
        )} />
        <Route path="customers/:id" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading customer…</p>}><CustomerProfilePage /></Suspense>
        )} />
        <Route path="quotations" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading quotations…</p>}><QuotationsPage /></Suspense>
        )} />
        {['quotations/new', 'quotations/:id', 'quotations/:id/versions/:version'].map((path) => (
          <Route key={path} path={path} element={(
            <Suspense fallback={<p className="catalog-empty" role="status">Loading quotation…</p>}><QuotationPage /></Suspense>
          )} />
        ))}
        <Route path="job-orders" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading job orders…</p>}><JobOrdersPage /></Suspense>
        )} />
        <Route path="job-orders/:id" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading job order…</p>}><JobOrderPage /></Suspense>
        )} />
        <Route path="finances" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading finances…</p>}><FinanceLayout /></Suspense>
        )}>
          <Route index element={<AccountsPage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="cash" element={<CashActivityPage />} />
          <Route path="categories" element={<ExpenseCategoriesPage />} />
        </Route>
        <Route path="finances/jobs/:id" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading payment account…</p>}><JobPaymentsPage /></Suspense>
        )} />
        <Route path="finances/purchases/:id" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading supplier payments…</p>}><PurchasePaymentsPage /></Suspense>
        )} />
        <Route path="reports" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading reports…</p>}><ReportsPage /></Suspense>
        )} />
        <Route path="forecast" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading forecast…</p>}><ForecastPage /></Suspense>
        )} />
        <Route path="settings" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading settings…</p>}><WorkspaceSettings /></Suspense>
        )} />
        <Route path="settings/audit" element={(
          <Suspense fallback={<p className="catalog-empty" role="status">Loading audit history…</p>}><AuditHistoryPage /></Suspense>
        )} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
