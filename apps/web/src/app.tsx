import { useQuery, useQueryClient } from '@tanstack/react-query';
import { lazy, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import { SignIn } from './features/sign-in.js';
import { WorkspaceLayout } from './layouts/workspace-layout.js';
import { getOwnerSession, sessionExpiredEvent, sessionKey } from './lib/api.js';

const InventoryLayout = lazy(() => import('./features/inventory/inventory-layout.js').then((module) => ({ default: module.InventoryLayout })));
const LotsView = lazy(() => import('./features/inventory/inventory-views.js').then((module) => ({ default: module.LotsView })));
const MovementsView = lazy(() => import('./features/inventory/inventory-views.js').then((module) => ({ default: module.MovementsView })));
const ReceiptsView = lazy(() => import('./features/inventory/inventory-views.js').then((module) => ({ default: module.ReceiptsView })));
const RemnantsView = lazy(() => import('./features/inventory/inventory-views.js').then((module) => ({ default: module.RemnantsView })));
const ReservationsView = lazy(() => import('./features/inventory/inventory-views.js').then((module) => ({ default: module.ReservationsView })));
const StockView = lazy(() => import('./features/inventory/inventory-views.js').then((module) => ({ default: module.StockView })));
const CatalogLayout = lazy(() => import('./features/materials/catalog-layout.js').then((module) => ({ default: module.CatalogLayout })));
const CategoryDirectory = lazy(() => import('./features/materials/directories.js').then((module) => ({ default: module.CategoryDirectory })));
const SupplierDirectory = lazy(() => import('./features/materials/directories.js').then((module) => ({ default: module.SupplierDirectory })));
const MaterialList = lazy(() => import('./features/materials/material-list.js').then((module) => ({ default: module.MaterialList })));
const MakeDirectory = lazy(() => import('./features/vehicles/vehicle-layout.js').then((module) => ({ default: module.MakeDirectory })));
const ModelDirectory = lazy(() => import('./features/vehicles/vehicle-layout.js').then((module) => ({ default: module.ModelDirectory })));
const VehicleLayout = lazy(() => import('./features/vehicles/vehicle-layout.js').then((module) => ({ default: module.VehicleLayout })));
const VehicleTemplates = lazy(() => import('./features/vehicles/vehicle-templates.js').then((module) => ({ default: module.VehicleTemplates })));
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
          <Route path="reservations" element={<ReservationsView />} />
        </Route>
        <Route path="vehicles" element={<VehicleLayout />}>
          <Route index element={<VehicleTemplates />} />
          <Route path="makes" element={<MakeDirectory />} />
          <Route path="models" element={<ModelDirectory />} />
        </Route>
        <Route path="calculator" element={<CalculatorPage />} />
        <Route path="services" element={<ServicesLayout />}>
          <Route index element={<ServiceList />} />
          <Route path="packages/new" element={<ServiceEditor />} />
          <Route path="packages/:id" element={<ServiceEditor />} />
          <Route path="labor" element={<LaborRatesPage />} />
          <Route path="defaults" element={<PricingDefaultsPage />} />
        </Route>
        <Route path="customers" element={<CustomersPage />} />
        <Route path="customers/:id" element={<CustomerProfilePage />} />
        <Route path="quotations" element={<QuotationsPage />} />
        {['quotations/new', 'quotations/:id', 'quotations/:id/versions/:version'].map((path) => (
          <Route key={path} path={path} element={<QuotationPage />} />
        ))}
        <Route path="job-orders" element={<JobOrdersPage />} />
        <Route path="job-orders/:id" element={<JobOrderPage />} />
        <Route path="finances" element={<FinanceLayout />}>
          <Route index element={<AccountsPage />} />
          <Route path="expenses" element={<ExpensesPage />} />
          <Route path="cash" element={<CashActivityPage />} />
          <Route path="categories" element={<ExpenseCategoriesPage />} />
        </Route>
        <Route path="finances/jobs/:id" element={<JobPaymentsPage />} />
        <Route path="finances/purchases/:id" element={<PurchasePaymentsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="forecast" element={<ForecastPage />} />
        <Route path="settings" element={<WorkspaceSettings />} />
        <Route path="settings/audit" element={<AuditHistoryPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
