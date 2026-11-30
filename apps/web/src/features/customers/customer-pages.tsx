import { ArrowLeft, Car, ClipboardList, Plus, Users } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import type { CustomerProfile, CustomerVehicle } from '@tint/shared-types';
import { catalogIdSchema } from '@tint/validation';
import {
  CatalogLoadError, CatalogPager, CatalogRows, CatalogSearch, useCatalogPage,
} from '../materials/catalog-controls.js';
import { customerResource, useCustomer, useCustomerHistory } from './customer-api.js';
import { CustomerEditor, CustomerVehicleEditor, ServiceHistoryEditor } from './customer-forms.js';
import { customerVehicleName } from './customer-format.js';

const serviceDateLabel = new Intl.DateTimeFormat('en-PH', { timeZone: 'UTC', dateStyle: 'medium' });

export function CustomersPage() {
  const { search, changeSearch, query, setPage } = useCatalogPage(customerResource);
  const [adding, setAdding] = useState(false);
  const navigate = useNavigate();
  const data = query.data;

  return (
    <div className="catalog-workspace">
      <div className="page-heading">
        <div><h1>Customers</h1><p>Find customer profiles, vehicles, and past services.</p></div>
        <button type="button" className="button-primary catalog-add" onClick={() => setAdding(true)}>
          <Plus size={17} aria-hidden="true" />Add customer
        </button>
      </div>
      <section className="card catalog-card" aria-label="Customer directory">
        <div className="catalog-filters">
          <CatalogSearch label="Search by name, contact, or vehicle" value={search} onChange={changeSearch} />
        </div>
        {query.isPending && <p className="catalog-empty" role="status">Loading customers…</p>}
        {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
        {data && (
          <>
            {data.items.length ? (
              <CatalogRows label="Customers">
                <thead><tr><th scope="col">Name</th><th scope="col">Contact</th><th scope="col">Vehicles</th></tr></thead>
                <tbody>
                  {data.items.map((customer) => (
                    <tr key={customer.id}>
                      <th scope="row"><Link className="customer-link" to={'/customers/' + customer.id}>{customer.name}</Link></th>
                      <td>
                        {customer.phone || customer.email || '—'}
                        {customer.phone && customer.email && <span className="catalog-cell-meta">{customer.email}</span>}
                      </td>
                      <td className="catalog-number">{customer.vehicleCount}</td>
                    </tr>
                  ))}
                </tbody>
              </CatalogRows>
            ) : (
              <div className="catalog-empty">
                <span className="icon-tile"><Users size={19} aria-hidden="true" /></span>
                <strong>{search.trim() ? 'No matching customers' : 'No customers yet'}</strong>
                {search.trim() && <p>Try another name, contact, or vehicle.</p>}
              </div>
            )}
            <CatalogPager data={data} onChange={setPage} />
          </>
        )}
      </section>
      {adding && <CustomerEditor close={() => setAdding(false)} onSaved={(id) => {
        setAdding(false);
        void navigate('/customers/' + id);
      }} />}
    </div>
  );
}

function CustomerContact({ profile, edit }: { profile: CustomerProfile; edit: () => void }) {
  return (
    <section className="card catalog-card" aria-labelledby="customer-contact-title">
      <div className="catalog-toolbar">
        <h2 id="customer-contact-title">Contact details</h2>
        <button type="button" className="button-secondary" onClick={edit}>Edit customer</button>
      </div>
      <dl className="customer-contact">
        <div><dt>Phone</dt><dd>{profile.phone || '—'}</dd></div>
        <div><dt>Email</dt><dd>{profile.email || '—'}</dd></div>
        <div><dt>Address</dt><dd>{profile.address || '—'}</dd></div>
        <div><dt>Notes</dt><dd>{profile.notes || '—'}</dd></div>
      </dl>
    </section>
  );
}

function CustomerVehicles({ profile, openEditor }: { profile: CustomerProfile; openEditor: (vehicle?: CustomerVehicle) => void }) {
  return (
    <section className="card catalog-card" aria-labelledby="customer-vehicles-title">
      <div className="catalog-toolbar">
        <h2 id="customer-vehicles-title">Vehicles</h2>
        <button type="button" className="button-secondary" onClick={() => openEditor()}>
          <Plus size={16} aria-hidden="true" />Add vehicle
        </button>
      </div>
      {profile.vehicles.length ? (
        <ul className="customer-records">
          {profile.vehicles.map((vehicle) => (
            <li key={vehicle.id} className="customer-record">
              <div className="customer-record-body">
                <h3>{[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(' ')}</h3>
                {(vehicle.plate || vehicle.color) && <p>{[vehicle.plate, vehicle.color].filter(Boolean).join(' · ')}</p>}
                {vehicle.variantId !== null && <p>Measurement template linked</p>}
                {vehicle.notes && <p className="customer-notes">{vehicle.notes}</p>}
              </div>
              <button type="button" className="button-secondary" aria-label={'Edit vehicle ' + customerVehicleName(vehicle)}
                onClick={() => openEditor(vehicle)}>Edit</button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="catalog-empty">
          <span className="icon-tile"><Car size={19} aria-hidden="true" /></span>
          <strong>No vehicles yet</strong>
        </div>
      )}
    </section>
  );
}

function CustomerHistory({ profile }: { profile: CustomerProfile }) {
  const [page, setPage] = useState(1);
  const [vehicleId, setVehicleId] = useState('');
  const [recording, setRecording] = useState(false);
  const query = useCustomerHistory(profile.id, vehicleId, page);
  const data = query.data;

  return (
    <section className="card catalog-card" aria-labelledby="customer-history-title">
      <div className="catalog-toolbar">
        <h2 id="customer-history-title">Service history</h2>
        <button type="button" className="button-secondary" onClick={() => setRecording(true)}>
          <Plus size={16} aria-hidden="true" />Record past service
        </button>
      </div>
      {profile.vehicles.length > 0 && (
        <div className="catalog-filters">
          <label className="catalog-field customer-history-filter">Filter by vehicle
            <select value={vehicleId} onChange={(event) => { setVehicleId(event.target.value); setPage(1); }}>
              <option value="">All vehicles</option>
              {profile.vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{customerVehicleName(vehicle)}</option>)}
            </select>
          </label>
        </div>
      )}
      {query.isPending && <p className="catalog-empty" role="status">Loading service history…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {data && (
        <>
          {data.items.length ? (
            <ol className="customer-records">
              {data.items.map((entry) => (
                <li className="customer-record" key={entry.id}>
                  <div className="customer-record-body">
                    <h3>{entry.service}</h3>
                    {entry.vehicle && <p>{customerVehicleName(entry.vehicle)}</p>}
                    {entry.reference && <p>Reference {entry.reference}</p>}
                    {entry.notes && <p className="customer-notes">{entry.notes}</p>}
                  </div>
                  <time dateTime={entry.serviceDate}>{serviceDateLabel.format(new Date(entry.serviceDate + 'T00:00:00Z'))}</time>
                </li>
              ))}
            </ol>
          ) : (
            <div className="catalog-empty">
              <span className="icon-tile"><ClipboardList size={19} aria-hidden="true" /></span>
              <strong>{vehicleId ? 'No services for this vehicle' : 'No services recorded yet'}</strong>
            </div>
          )}
          <CatalogPager data={data} onChange={setPage} />
        </>
      )}
      {recording && <ServiceHistoryEditor profile={profile} close={() => setRecording(false)} onSaved={() => {
        setVehicleId('');
        setPage(1);
        setRecording(false);
      }} />}
    </section>
  );
}

function ProfileContent({ profile }: { profile: CustomerProfile }) {
  const [editing, setEditing] = useState(false);
  const [vehicleEditor, setVehicleEditor] = useState<{ vehicle?: CustomerVehicle }>();

  return (
    <>
      <div className="page-heading"><h1 className="customer-heading">{profile.name}</h1></div>
      <div className="customer-profile">
        <div className="customer-profile-details">
          <CustomerContact profile={profile} edit={() => setEditing(true)} />
          <CustomerVehicles profile={profile} openEditor={(vehicle) => setVehicleEditor({ vehicle })} />
        </div>
        <CustomerHistory profile={profile} />
      </div>
      {editing && <CustomerEditor profile={profile} close={() => setEditing(false)} onSaved={() => setEditing(false)} />}
      {vehicleEditor && <CustomerVehicleEditor customerId={profile.id} vehicle={vehicleEditor.vehicle}
        close={() => setVehicleEditor(undefined)} onSaved={() => setVehicleEditor(undefined)} />}
    </>
  );
}

function ProfileData({ id }: { id: number }) {
  const query = useCustomer(id);
  if (query.isPending) return <p className="catalog-empty" role="status">Loading customer…</p>;
  if (query.isError) return <CatalogLoadError error={query.error} retry={() => void query.refetch()} />;
  return <ProfileContent key={query.data.id} profile={query.data} />;
}

export function CustomerProfilePage() {
  const { id } = useParams();
  const parsed = catalogIdSchema.safeParse(id && /^\d+$/.test(id) ? Number(id) : undefined);
  return (
    <>
      <Link className="customer-link customer-back" to="/customers"><ArrowLeft size={16} aria-hidden="true" />Back to customers</Link>
      {parsed.success ? <ProfileData id={parsed.data} /> : <p className="catalog-empty" role="alert">The customer was not found.</p>}
    </>
  );
}
