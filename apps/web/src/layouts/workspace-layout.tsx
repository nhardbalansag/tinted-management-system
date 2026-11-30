import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Boxes, Calculator, Car, ChartColumnIncreasing, ClipboardList, FileText, Layers3,
  LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Settings, Users, Wrench, X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';
import type { OwnerIdentity } from '@tint/shared-types';
import { Brand } from '../components/brand.js';
import { calculatorKey } from '../features/calculator/calculator-page.js';
import { inventoryKey } from '../features/inventory/inventory-api.js';
import { catalogKey } from '../features/materials/catalog-api.js';
import { vehicleKey } from '../features/vehicles/vehicle-api.js';
import { logout, sessionKey, workspaceSettingsKey } from '../lib/api.js';

const operations = [
  { name: 'Services', icon: Wrench },
];
const business = [
  { name: 'Customers', icon: Users },
  { name: 'Quotations', icon: FileText },
  { name: 'Job orders', icon: ClipboardList },
  { name: 'Finances', icon: ChartColumnIncreasing },
];

function PlannedItems({ label, items, children }: {
  label: string; items: { name: string; icon: LucideIcon }[]; children?: ReactNode;
}) {
  return (
    <div className="nav-group" role="group" aria-label={label}>
      <p aria-hidden="true" className="nav-caption">{label}</p>
      {children}
      {items.map(({ name, icon: Icon }) => (
        <span className="nav-item planned" key={name} title={name + ' (planned)'}>
          <Icon size={18} aria-hidden="true" />
          <span className="nav-label">{name}<span className="sr-only"> (planned)</span></span>
        </span>
      ))}
    </div>
  );
}

function Sidebar({ onNavigate, closeMenu }: { onNavigate?: () => void; closeMenu?: () => void }) {
  return (
    <>
      <div className="sidebar-header">
        <Brand />
        {closeMenu && (
          <button className="icon-button dialog-close" aria-label="Close navigation" onClick={closeMenu}>
            <X size={20} aria-hidden="true" />
          </button>
        )}
      </div>
      <nav className="sidebar-nav" aria-label="Workspace">
        <div className="nav-group">
          <p className="nav-caption" aria-hidden="true">Workspace</p>
          <NavLink className="nav-item" to="/" end onClick={onNavigate} title="Dashboard" aria-label="Dashboard">
            <LayoutDashboard size={18} aria-hidden="true" /><span className="nav-label">Dashboard</span>
          </NavLink>
        </div>
        <PlannedItems label="Operations" items={operations}>
          <NavLink className="nav-item" to="/materials" onClick={onNavigate} title="Materials" aria-label="Materials">
            <Layers3 size={18} aria-hidden="true" /><span className="nav-label">Materials</span>
          </NavLink>
          <NavLink className="nav-item" to="/inventory" onClick={onNavigate} title="Inventory" aria-label="Inventory">
            <Boxes size={18} aria-hidden="true" /><span className="nav-label">Inventory</span>
          </NavLink>
          <NavLink className="nav-item" to="/vehicles" onClick={onNavigate} title="Vehicles" aria-label="Vehicles">
            <Car size={18} aria-hidden="true" /><span className="nav-label">Vehicles</span>
          </NavLink>
          <NavLink className="nav-item" to="/calculator" onClick={onNavigate} title="Calculator" aria-label="Calculator">
            <Calculator size={18} aria-hidden="true" /><span className="nav-label">Calculator</span>
          </NavLink>
        </PlannedItems>
        <PlannedItems label="Business · planned" items={business} />
        <div className="nav-group nav-footer">
          <NavLink className="nav-item" to="/settings" onClick={onNavigate} title="Settings" aria-label="Settings">
            <Settings size={18} aria-hidden="true" /><span className="nav-label">Settings</span>
          </NavLink>
        </div>
      </nav>
    </>
  );
}

export function WorkspaceLayout({ owner }: { owner: OwnerIdentity }) {
  const [collapsed, setCollapsed] = useState(false);
  const mobileNavigation = useRef<HTMLDialogElement>(null);
  const { pathname } = useLocation();
  const titles: Record<string, string> = { materials: 'Materials', inventory: 'Inventory', vehicles: 'Vehicles', calculator: 'Calculator', settings: 'Settings' };
  const title = titles[pathname.split('/')[1] ?? ''] ?? 'Dashboard';
  const queryClient = useQueryClient();
  const signOut = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.removeQueries({ queryKey: workspaceSettingsKey });
      queryClient.removeQueries({ queryKey: catalogKey });
      queryClient.removeQueries({ queryKey: inventoryKey });
      queryClient.removeQueries({ queryKey: vehicleKey });
      queryClient.removeQueries({ queryKey: calculatorKey });
      queryClient.setQueryData(sessionKey, null);
    },
  });

  function closeMenu() {
    mobileNavigation.current?.close();
  }

  return (
    <div className="app-shell" data-collapsed={collapsed}>
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="desktop-sidebar sidebar" id="desktop-sidebar"><Sidebar /></aside>
      <dialog className="sidebar mobile-sidebar" ref={mobileNavigation} aria-label="Workspace navigation">
        <Sidebar onNavigate={closeMenu} closeMenu={closeMenu} />
      </dialog>
      <div className="workspace">
        <header className="topbar">
          <div className="topbar-location">
            <button
              className="icon-button desktop-toggle"
              aria-controls="desktop-sidebar" aria-expanded={!collapsed}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              onClick={() => setCollapsed((value) => !value)}
            >
              {collapsed ? <PanelLeftOpen size={19} aria-hidden="true" /> : <PanelLeftClose size={19} aria-hidden="true" />}
            </button>
            <button
              className="icon-button mobile-toggle" aria-label="Open navigation" aria-haspopup="dialog"
              onClick={() => mobileNavigation.current?.showModal()}
            >
              <Menu size={22} aria-hidden="true" />
            </button>
            <span className="topbar-divider" aria-hidden="true" />
            <span className="topbar-page">{title}</span>
          </div>
          <div className="owner-controls">
            <span className="owner-email" title={owner.email}>{owner.email}</span>
            <button
              className="icon-button" aria-label="Sign out" title="Sign out"
              disabled={signOut.isPending} onClick={() => signOut.mutate()}
            >
              <LogOut size={18} aria-hidden="true" />
            </button>
          </div>
        </header>
        <main id="main-content" className="main-content" tabIndex={-1}>
          {signOut.isError && <p className="form-error" role="alert">Couldn’t sign out. Try again.</p>}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
