import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Boxes, Calculator, Car, ChartColumnIncreasing, ChartNoAxesCombined, ClipboardList, FileText, Layers3,
  LayoutDashboard, LogOut, Menu, PanelLeftClose, PanelLeftOpen, Settings, TrendingUp, Users, Wrench, X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import type { OwnerIdentity } from '@tint/shared-types';
import { Brand } from '../components/brand.js';
import { logout, sessionKey } from '../lib/api.js';
import { RouteContent } from './route-content.js';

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
        <div className="nav-group" role="group" aria-label="Operations">
          <p aria-hidden="true" className="nav-caption">Operations</p>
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
          <NavLink className="nav-item" to="/services" onClick={onNavigate} title="Services" aria-label="Services">
            <Wrench size={18} aria-hidden="true" /><span className="nav-label">Services</span>
          </NavLink>
        </div>
        <div className="nav-group" role="group" aria-label="Business">
          <p aria-hidden="true" className="nav-caption">Business</p>
          <NavLink className="nav-item" to="/customers" onClick={onNavigate} title="Customers" aria-label="Customers">
            <Users size={18} aria-hidden="true" /><span className="nav-label">Customers</span>
          </NavLink>
          <NavLink className="nav-item" to="/quotations" onClick={onNavigate} title="Quotations" aria-label="Quotations">
            <FileText size={18} aria-hidden="true" /><span className="nav-label">Quotations</span>
          </NavLink>
          <NavLink className="nav-item" to="/job-orders" onClick={onNavigate} title="Job orders" aria-label="Job orders">
            <ClipboardList size={18} aria-hidden="true" /><span className="nav-label">Job orders</span>
          </NavLink>
          <NavLink className="nav-item" to="/finances" onClick={onNavigate} title="Finances" aria-label="Finances">
            <ChartColumnIncreasing size={18} aria-hidden="true" /><span className="nav-label">Finances</span>
          </NavLink>
        </div>
        <div className="nav-group" role="group" aria-label="Reporting">
          <NavLink className="nav-item" to="/reports" onClick={onNavigate} title="Reports" aria-label="Reports">
            <ChartNoAxesCombined size={18} aria-hidden="true" /><span className="nav-label">Reports</span>
          </NavLink>
          <NavLink className="nav-item" to="/forecast" onClick={onNavigate} title="Forecast" aria-label="Forecast">
            <TrendingUp size={18} aria-hidden="true" /><span className="nav-label">Forecast</span>
          </NavLink>
        </div>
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
  const titles: Record<string, string> = { materials: 'Materials', inventory: 'Inventory', vehicles: 'Vehicles', calculator: 'Calculator', services: 'Services', customers: 'Customers', quotations: 'Quotations', 'job-orders': 'Job orders', finances: 'Finances', reports: 'Reports', forecast: 'Forecast', settings: 'Settings' };
  const title = titles[pathname.split('/')[1] ?? ''] ?? 'Dashboard';
  const queryClient = useQueryClient();
  const signOut = useMutation({
    mutationFn: logout,
    onSuccess: async () => {
      await queryClient.cancelQueries();
      queryClient.removeQueries({ predicate: (query) => query.queryKey[0] !== sessionKey[0] });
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
          <RouteContent path={pathname} title={title} />
        </main>
      </div>
    </div>
  );
}
