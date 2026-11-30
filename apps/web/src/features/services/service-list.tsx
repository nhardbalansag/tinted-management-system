import { Plus, Wrench } from 'lucide-react';
import { Suspense, useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { pricingMethods, serviceCoverage } from '@tint/shared-types';
import type { ServiceSummary } from '@tint/shared-types';
import {
  CatalogDeleteDialog, CatalogLoadError, CatalogPager, CatalogRows, CatalogSearch, useCatalogPage,
} from '../materials/catalog-controls.js';
import { serviceResource } from './service-api.js';

export function ServicesLayout() {
  return (
    <div className="catalog-workspace">
      <div className="page-heading">
        <div><h1>Services &amp; pricing</h1><p>Manage packages, labor rates, and selling prices.</p></div>
      </div>
      <nav className="catalog-tabs" aria-label="Service sections">
        <NavLink to="/services" end>Packages</NavLink>
        <NavLink to="/services/labor">Labor rates</NavLink>
        <NavLink to="/services/defaults">Pricing defaults</NavLink>
      </nav>
      <Suspense fallback={<p className="catalog-empty" role="status">Loading service workspace…</p>}><Outlet /></Suspense>
    </div>
  );
}

export function ServiceList() {
  const { query, search, changeSearch, page, setPage } = useCatalogPage(serviceResource);
  const [deleting, setDeleting] = useState<ServiceSummary>();
  const [feedback, setFeedback] = useState('');
  const data = query.data;

  return (
    <section className="card catalog-card" aria-labelledby="service-packages-title">
      <div className="catalog-toolbar">
        <div><h2 id="service-packages-title">Service packages</h2><p>Coverage, material requirements, and pricing rules.</p></div>
        <Link className="button-primary catalog-add" to="/services/packages/new"><Plus size={17} aria-hidden="true" />Add package</Link>
      </div>
      <div className="catalog-filters"><CatalogSearch label="Search packages" value={search} onChange={changeSearch} /></div>
      {feedback && <p className="catalog-status" role="status">{feedback}</p>}
      {query.isPending && <p className="catalog-empty" role="status">Loading packages…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {data && (
        <>
          {data.items.length ? (
            <CatalogRows label="Service packages">
              <thead><tr><th scope="col">Package</th><th scope="col">Coverage</th><th scope="col">Labor</th><th scope="col">Pricing</th><th scope="col">Actions</th></tr></thead>
              <tbody>{data.items.map((item) => (
                <tr key={item.id}>
                  <th scope="row">{item.name}{item.description && <span className="catalog-cell-meta">{item.description}</span>}</th>
                  <td>{serviceCoverage[item.coverage]}</td>
                  <td>{item.laborMinutes} min</td>
                  <td>{item.rule ? pricingMethods[item.rule.method] : 'Shop default'}</td>
                  <td><div className="service-row-actions">
                    <Link className="button-secondary" aria-label={'Cost and edit ' + item.name} to={'/services/packages/' + item.id}>Cost &amp; edit</Link>
                    <button className="button-secondary" aria-label={'Delete ' + item.name} onClick={() => { setFeedback(''); setDeleting(item); }}>Delete</button>
                  </div></td>
                </tr>
              ))}</tbody>
            </CatalogRows>
          ) : (
            <div className="catalog-empty">
              <span className="icon-tile"><Wrench size={19} aria-hidden="true" /></span>
              <strong>{search.trim() ? 'No matching packages' : 'No packages yet'}</strong>
              <p>{search.trim() ? 'Try another search.' : 'Add a package to start costing services.'}</p>
            </div>
          )}
          <CatalogPager data={data} onChange={setPage} />
        </>
      )}
      {deleting && <CatalogDeleteDialog resource={serviceResource} entity="Service package" record={deleting}
        close={() => setDeleting(undefined)} removed={() => {
          if (page > 1 && data?.items.length === 1) setPage(page - 1);
          setDeleting(undefined);
          setFeedback('Service package deleted.');
        }} />}
    </section>
  );
}
