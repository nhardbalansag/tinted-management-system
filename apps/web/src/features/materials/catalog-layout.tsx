import { NavLink, Outlet } from 'react-router';

export function CatalogLayout() {
  return (
    <div className="catalog-workspace">
      <div className="page-heading">
        <div>
          <h1>Materials</h1>
          <p>Manage tint film, installation supplies, equipment, and suppliers.</p>
        </div>
      </div>
      <nav className="catalog-tabs" aria-label="Materials sections">
        <NavLink to="/materials" end>Catalog</NavLink>
        <NavLink to="/materials/tint-presets">Tint presets</NavLink>
        <NavLink to="/materials/categories">Categories</NavLink>
        <NavLink to="/materials/suppliers">Suppliers</NavLink>
      </nav>
      <Outlet />
    </div>
  );
}
