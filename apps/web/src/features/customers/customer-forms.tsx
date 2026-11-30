import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { businessDefaults, vehicleLimits } from '@tint/shared-types';
import type { CustomerProfile, CustomerVehicle, VehicleVariantSummary } from '@tint/shared-types';
import {
  CatalogDialog, CatalogLoadError, CatalogPager, CatalogSearch, catalogError, useCatalogPage,
} from '../materials/catalog-controls.js';
import { useVehicleTemplate, vehicleTemplateResource } from '../vehicles/vehicle-api.js';
import { useRecordService, useSaveCustomer, useSaveCustomerVehicle } from './customer-api.js';
import { customerVehicleName } from './customer-format.js';

const businessDate = new Intl.DateTimeFormat('en-CA', { timeZone: businessDefaults.timezone, dateStyle: 'short' });

function field(data: FormData, name: string) {
  return String(data.get(name) ?? '');
}

function templateName(template: VehicleVariantSummary) {
  const model = [template.makeName, template.modelName, template.name].filter(Boolean).join(' ');
  const years = template.yearFrom === template.yearTo ? template.yearFrom : template.yearFrom + '–' + template.yearTo;
  return model + ' · ' + years + (template.generation ? ' · ' + template.generation : '');
}

function CustomerForm({ title, close, submit, busy, error, label, children }: {
  title: string;
  close: () => void;
  submit: (data: FormData) => void;
  busy: boolean;
  error: unknown;
  label: string;
  children: ReactNode;
}) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy) submit(new FormData(event.currentTarget));
  }

  return (
    <CatalogDialog title={title} close={close} busy={busy}>
      <form onSubmit={handleSubmit} autoComplete="off">
        <div className="catalog-fields">{children}</div>
        {error != null && <p role="alert" className="form-error">{catalogError(error)}</p>}
        <div className="catalog-dialog-actions">
          <button type="button" className="button-secondary" disabled={busy} onClick={close}>Cancel</button>
          <button type="submit" className="button-primary" disabled={busy}>{busy ? 'Saving…' : label}</button>
        </div>
      </form>
    </CatalogDialog>
  );
}

export function CustomerEditor({ profile, close, onSaved }: {
  profile?: CustomerProfile; close: () => void; onSaved: (id: number) => void;
}) {
  const [initial] = useState(profile);
  const save = useSaveCustomer(onSaved, initial);
  return (
    <CustomerForm title={initial ? 'Edit customer' : 'Add customer'} close={close} label="Save customer"
      busy={save.isPending} error={save.error} submit={(data) => save.mutate({
        name: field(data, 'name'), phone: field(data, 'phone'), email: field(data, 'email'),
        address: field(data, 'address'), notes: field(data, 'notes'),
      })}>
      <label className="catalog-field catalog-field-wide">Customer name
        <input name="name" required maxLength={120} defaultValue={initial?.name} />
      </label>
      <label className="catalog-field">Phone
        <input name="phone" type="tel" maxLength={40} defaultValue={initial?.phone} />
      </label>
      <label className="catalog-field">Email
        <input name="email" type="email" maxLength={254} defaultValue={initial?.email} />
      </label>
      <label className="catalog-field catalog-field-wide">Address
        <textarea name="address" rows={2} maxLength={500} defaultValue={initial?.address} />
      </label>
      <label className="catalog-field catalog-field-wide">Customer notes
        <textarea name="notes" rows={3} maxLength={1500} defaultValue={initial?.notes} />
      </label>
    </CustomerForm>
  );
}

function TemplatePicker({ choose }: { choose: (template: VehicleVariantSummary) => void }) {
  const { query, search, changeSearch, setPage } = useCatalogPage(vehicleTemplateResource);
  const data = query.data;
  return (
    <div className="customer-template-results">
      <CatalogSearch label="Search measurement templates" value={search} onChange={changeSearch} />
      {query.isPending && <p role="status">Loading measurement templates…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {data && (
        <>
          {data.items.length ? (
            <ul>
              {data.items.map((template) => <li key={template.id}><button type="button" className="button-secondary"
                onClick={() => choose(template)}>{templateName(template)}</button></li>)}
            </ul>
          ) : <p>{search.trim() ? 'No matching templates.' : 'No measurement templates have been saved.'}</p>}
          <CatalogPager data={data} onChange={setPage} />
        </>
      )}
    </div>
  );
}

export function CustomerVehicleEditor({ customerId, vehicle, close, onSaved }: {
  customerId: number; vehicle?: CustomerVehicle; close: () => void; onSaved: () => void;
}) {
  const [make, setMake] = useState(vehicle?.make ?? '');
  const [model, setModel] = useState(vehicle?.model ?? '');
  const [variantId, setVariantId] = useState<number | null>(vehicle?.variantId ?? null);
  const [choosing, setChoosing] = useState(false);
  const template = useVehicleTemplate(variantId ?? undefined);
  const save = useSaveCustomerVehicle(customerId, onSaved, vehicle);

  return (
    <CustomerForm title={vehicle ? 'Edit vehicle' : 'Add vehicle'} close={close} label="Save vehicle"
      busy={save.isPending} error={save.error} submit={(data) => {
        const year = field(data, 'year');
        save.mutate({
          make, model, variantId, year: year ? Number(year) : null, plate: field(data, 'plate').trim() || null,
          color: field(data, 'color'), notes: field(data, 'notes'),
        });
      }}>
      <div className="catalog-field-wide customer-template">
        <p className="customer-field-title">Measurement template</p>
        {variantId !== null && (template.data ? <p>{templateName(template.data)}</p> : (
          template.isError ? <p role="alert">{catalogError(template.error)}</p> : <p role="status">Loading linked template…</p>
        ))}
        <div className="customer-actions">
          <button type="button" className="button-secondary" aria-expanded={choosing} onClick={() => setChoosing((visible) => !visible)}>
            {choosing ? 'Close template search' : variantId === null ? 'Choose template' : 'Change template'}
          </button>
          {variantId !== null && <button type="button" className="button-secondary" onClick={() => setVariantId(null)}>Clear template</button>}
        </div>
        {choosing && <TemplatePicker choose={(selection) => {
          setVariantId(selection.id);
          setMake(selection.makeName);
          setModel(selection.modelName);
          setChoosing(false);
        }} />}
      </div>
      <label className="catalog-field">Make
        <input name="make" required maxLength={100} value={make} onChange={(event) => setMake(event.target.value)} />
      </label>
      <label className="catalog-field">Model
        <input name="model" required maxLength={100} value={model} onChange={(event) => setModel(event.target.value)} />
      </label>
      <label className="catalog-field">Model year
        <input name="year" type="number" min={vehicleLimits.firstYear} max={vehicleLimits.lastYear} defaultValue={vehicle?.year ?? ''} />
      </label>
      <label className="catalog-field">Plate number
        <input name="plate" maxLength={40} defaultValue={vehicle?.plate ?? ''} />
      </label>
      <label className="catalog-field catalog-field-wide">Color
        <input name="color" maxLength={80} defaultValue={vehicle?.color} />
      </label>
      <label className="catalog-field catalog-field-wide">Vehicle notes
        <textarea name="notes" rows={2} maxLength={1000} defaultValue={vehicle?.notes} />
      </label>
    </CustomerForm>
  );
}

export function ServiceHistoryEditor({ profile, close, onSaved }: {
  profile: CustomerProfile; close: () => void; onSaved: () => void;
}) {
  const save = useRecordService(profile.id, onSaved);
  const today = businessDate.format();
  return (
    <CustomerForm title="Record past service" close={close} label="Save service" busy={save.isPending} error={save.error}
      submit={(data) => {
        const vehicleId = field(data, 'vehicleId');
        save.mutate({
          vehicleId: vehicleId ? Number(vehicleId) : null, serviceDate: field(data, 'serviceDate'),
          service: field(data, 'service'), reference: field(data, 'reference'), notes: field(data, 'notes'),
        });
      }}>
      <label className="catalog-field catalog-field-wide">Service performed
        <input name="service" required maxLength={120} />
      </label>
      <label className="catalog-field">Service date
        <input name="serviceDate" type="date" required defaultValue={today} max={today} />
      </label>
      <label className="catalog-field">Vehicle
        <select name="vehicleId" defaultValue="">
          <option value="">No vehicle selected</option>
          {profile.vehicles.map((vehicle) => <option key={vehicle.id} value={vehicle.id}>{customerVehicleName(vehicle)}</option>)}
        </select>
      </label>
      <label className="catalog-field catalog-field-wide">Reference number
        <input name="reference" maxLength={100} />
      </label>
      <label className="catalog-field catalog-field-wide">Service notes
        <textarea name="notes" rows={3} maxLength={1500} />
      </label>
    </CustomerForm>
  );
}
