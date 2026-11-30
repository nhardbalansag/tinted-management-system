import { Folders, Plus, Truck } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import type { MaterialCategory, Supplier } from '@tint/shared-types';
import { categoryResource, supplierResource } from './catalog-api.js';
import type { CatalogResource } from './catalog-api.js';
import {
  CatalogDeleteDialog, CatalogDialog, catalogError, CatalogLoadError, CatalogPager, CatalogRows,
  CatalogSearch, RowActions, useCatalogPage, useCatalogSave,
} from './catalog-controls.js';

interface DirectoryRecord {
  id: number;
  name: string;
}

interface DirectoryField<T> {
  name: Exclude<Extract<keyof T, string>, 'id'>;
  label: string;
  max?: number;
  options?: { value: number; label: string }[];
  type?: 'text' | 'email' | 'tel' | 'textarea';
  required?: boolean;
}

function DirectoryEditor<T extends DirectoryRecord>({ entity, resource, fields, record, close, saved }: {
  entity: string;
  resource: CatalogResource<T>;
  fields: DirectoryField<T>[];
  record: T | null;
  close: () => void;
  saved: () => void;
}) {
  const save = useCatalogSave(resource, record?.id, saved);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (save.isPending) return;
    const data = new FormData(event.currentTarget);
    const input: Record<string, unknown> = Object.fromEntries(data);
    for (const field of fields) {
      if (field.options) input[field.name] = Number(data.get(field.name));
    }
    save.mutate(input);
  }

  return (
    <CatalogDialog title={(record ? 'Edit ' : 'Add ') + entity.toLowerCase()} close={close} busy={save.isPending}>
      <form onSubmit={submit}>
        <div className="catalog-fields">
          {fields.map((field) => (
            <label key={field.name} className={field.type === 'textarea' ? 'catalog-field catalog-field-wide' : 'catalog-field'}>
              <span>{field.label}</span>
              {field.options ? (
                <select name={field.name} required={field.required} defaultValue={String(record?.[field.name] ?? '')}>
                  <option value="">Choose a {field.label.toLowerCase()}</option>
                  {field.options.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea name={field.name} rows={3} maxLength={field.max} defaultValue={String(record?.[field.name] ?? '')} />
              ) : (
                <input name={field.name} required={field.required} maxLength={field.max} type={field.type ?? 'text'}
                  defaultValue={String(record?.[field.name] ?? '')} />
              )}
            </label>
          ))}
        </div>
        {save.isError && <p className="form-error" role="alert">{catalogError(save.error)}</p>}
        <div className="catalog-dialog-actions">
          <button type="button" className="button-secondary" disabled={save.isPending} onClick={close}>Cancel</button>
          <button className="button-primary" disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save ' + entity.toLowerCase()}</button>
        </div>
      </form>
    </CatalogDialog>
  );
}

export function Directory<T extends DirectoryRecord>({ entity, title, description, icon, resource, fields, columns, addBlockedMessage }: {
  entity: string;
  title: string;
  description: string;
  icon: ReactNode;
  resource: CatalogResource<T>;
  fields: DirectoryField<T>[];
  columns: { label: string; content: (row: T) => ReactNode }[];
  addBlockedMessage?: string;
}) {
  const { search, changeSearch, page, setPage, query } = useCatalogPage(resource);
  const [editor, setEditor] = useState<T | null | undefined>(undefined);
  const [deleting, setDeleting] = useState<T>();
  const [message, setMessage] = useState('');
  const data = query.data;

  function openEditor(record: T | null) {
    setMessage('');
    setEditor(record);
  }

  return (
    <section className="card catalog-card" aria-labelledby="directory-title">
      <div className="catalog-toolbar">
        <div>
          <h2 id="directory-title">{title}</h2>
          <p>{description}</p>
        </div>
        <button className="button-primary catalog-add" disabled={!!addBlockedMessage} onClick={() => openEditor(null)}>
          <Plus size={17} aria-hidden="true" /> Add {entity.toLowerCase()}
        </button>
      </div>
      <div className="catalog-filters">
        <CatalogSearch label={'Search ' + title.toLowerCase()} value={search} onChange={changeSearch} />
      </div>
      {message && <p className="catalog-status" role="status">{message}</p>}
      {query.isPending && <p className="catalog-empty" role="status">Loading {title.toLowerCase()}…</p>}
      {query.isError && <CatalogLoadError error={query.error} retry={() => void query.refetch()} />}
      {data && (
        <>
          {data.items.length ? (
            <CatalogRows label={title}>
              <thead><tr>
                <th scope="col">{entity}</th>
                {columns.map((column) => <th key={column.label} scope="col">{column.label}</th>)}
                <th scope="col">Actions</th>
              </tr></thead>
              <tbody>{data.items.map((item) => (
                <tr key={item.id}>
                  <th scope="row">{item.name}</th>
                  {columns.map((column) => <td key={column.label}>{column.content(item) || '—'}</td>)}
                  <td><RowActions name={item.name} onEdit={() => openEditor(item)} onDelete={() => {
                    setMessage('');
                    setDeleting(item);
                  }} /></td>
                </tr>
              ))}</tbody>
            </CatalogRows>
          ) : (
            <div className="catalog-empty">
              <span className="icon-tile">{icon}</span>
              <strong>{search.trim() ? 'No matching ' + title.toLowerCase() : 'No ' + title.toLowerCase() + ' yet'}</strong>
              <p>{search.trim() ? 'Try a different search.' : (addBlockedMessage ?? 'Add a ' + entity.toLowerCase() + ' to get started.')}</p>
            </div>
          )}
          <CatalogPager data={data} onChange={setPage} />
        </>
      )}
      {editor !== undefined && (
        <DirectoryEditor entity={entity} resource={resource} fields={fields} record={editor}
          close={() => setEditor(undefined)} saved={() => {
            setEditor(undefined);
            setMessage(entity + ' saved.');
          }} />
      )}
      {deleting && (
        <CatalogDeleteDialog resource={resource} entity={entity} record={deleting}
          close={() => setDeleting(undefined)} removed={() => {
            if (page > 1 && data?.items.length === 1) setPage(page - 1);
            setDeleting(undefined);
            setMessage(entity + ' deleted.');
          }} />
      )}
    </section>
  );
}

export function CategoryDirectory() {
  return <Directory<MaterialCategory> entity="Category" title="Categories"
    description="Group materials into categories that match your shop."
    icon={<Folders size={19} aria-hidden="true" />} resource={categoryResource}
    fields={[{ name: 'name', label: 'Category name', max: 120, required: true }]} columns={[]} />;
}

export function SupplierDirectory() {
  return <Directory<Supplier> entity="Supplier" title="Suppliers"
    description="Keep contact details for the suppliers linked to your materials."
    icon={<Truck size={19} aria-hidden="true" />} resource={supplierResource}
    fields={[
      { name: 'name', label: 'Supplier name', max: 120, required: true },
      { name: 'contactName', label: 'Contact name', max: 120 },
      { name: 'email', label: 'Email', max: 254, type: 'email' },
      { name: 'phone', label: 'Phone', max: 50, type: 'tel' },
      { name: 'notes', label: 'Notes', max: 800, type: 'textarea' },
    ]}
    columns={[
      { label: 'Contact', content: (row) => row.contactName },
      { label: 'Email', content: (row) => row.email },
      { label: 'Phone', content: (row) => row.phone },
    ]} />;
}
