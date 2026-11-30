import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Pencil, Search, Trash2, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { CatalogPage, MaterialKind } from '@tint/shared-types';
import { ApiError } from '../../lib/api.js';
import type { CatalogResource } from './catalog-api.js';

export function catalogError(error: unknown) {
  return error instanceof ApiError ? error.message : 'The catalog could not be reached. Try again.';
}

export function useCatalogPage<T>(resource: CatalogResource<T>, kind?: MaterialKind) {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const q = search.trim();
  const query = useQuery({
    queryKey: [...resource.queryKey, resource.path, q, page, kind],
    queryFn: ({ signal }) => resource.list({ q, page, filters: kind ? { kind } : undefined }, signal),
    retry: false,
  });

  return {
    search, page, setPage, query,
    changeSearch(value: string) {
      setSearch(value);
      setPage(1);
    },
  };
}

export function CatalogSearch({ value, onChange, label }: {
  value: string; onChange: (value: string) => void; label: string;
}) {
  return (
    <label className="catalog-search">
      <span className="sr-only">{label}</span>
      <Search size={17} aria-hidden="true" />
      <input type="search" placeholder={label} value={value} maxLength={100}
        onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

export function CatalogPager({ data, onChange }: { data: CatalogPage<unknown>; onChange: (page: number) => void }) {
  const first = (data.page - 1) * data.pageSize + 1;
  const last = first + data.items.length - 1;
  const count = data.items.length ? first + '–' + last + ' of ' + data.total : data.total + ' results';
  return (
    <div className="catalog-pager">
      <span>{count}</span>
      {(data.total > data.pageSize || data.page > 1) && (
        <div className="catalog-page-buttons" aria-label="Pagination" role="group">
          <button type="button" className="button-secondary" onClick={() => onChange(data.page - 1)} disabled={data.page === 1}>
            <ChevronLeft size={16} aria-hidden="true" /> Previous
          </button>
          <button type="button" className="button-secondary" onClick={() => onChange(data.page + 1)} disabled={last >= data.total || !data.items.length}>
            Next <ChevronRight size={16} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export function CatalogRows({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="catalog-scroll" role="region" aria-label={label} tabIndex={0}>
      <table className="catalog-table">
        <caption className="sr-only">{label}</caption>
        {children}
      </table>
    </div>
  );
}

export function RowActions({ name, onEdit, onDelete }: { name: string; onEdit: () => void; onDelete: () => void }) {
  return (
    <span className="catalog-row-actions">
      <button type="button" className="icon-button" aria-label={'Edit ' + name} title="Edit" onClick={onEdit}>
        <Pencil size={17} aria-hidden="true" />
      </button>
      <button type="button" className="icon-button" aria-label={'Delete ' + name} title="Delete" onClick={onDelete}>
        <Trash2 size={17} aria-hidden="true" />
      </button>
    </span>
  );
}

export function CatalogDialog({ title, close, busy, children }: {
  title: string; close: () => void; busy: boolean; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog ref={dialog} className="catalog-dialog" aria-labelledby="catalog-dialog-title" onCancel={(event) => {
      event.preventDefault();
      if (!busy) close();
    }}>
      <div className="catalog-dialog-title">
        <h2 id="catalog-dialog-title">{title}</h2>
        <button type="button" className="icon-button" aria-label="Close dialog" disabled={busy} onClick={close}>
          <X size={21} aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export function CatalogLoadError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="catalog-empty">
      <p role="alert">{catalogError(error)}</p>
      <button type="button" className="button-secondary" onClick={retry}>Try again</button>
    </div>
  );
}

export function useCatalogSave<T>(resource: CatalogResource<T>, id: number | undefined, saved: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: object) => resource.save(input, id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: resource.queryKey });
      saved();
    },
  });
}

export function CatalogDeleteDialog<T>({ resource, entity, record, close, removed }: {
  resource: CatalogResource<T>;
  entity: string;
  record: { id: number; name: string };
  close: () => void;
  removed: () => void;
}) {
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () => resource.remove(record.id),
    onSuccess: async () => {
      removed();
      await queryClient.invalidateQueries({ queryKey: resource.queryKey });
    },
  });
  return (
    <CatalogDialog title={'Delete ' + entity.toLowerCase()} close={close} busy={remove.isPending}>
      <p>Delete <strong>{record.name}</strong> from the catalog?</p>
      {remove.isError && <p role="alert" className="form-error">{catalogError(remove.error)}</p>}
      <div className="catalog-dialog-actions">
        <button type="button" className="button-secondary" disabled={remove.isPending} onClick={close}>Cancel</button>
        <button type="button" className="button-danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
          {remove.isPending ? 'Deleting…' : 'Delete'}
        </button>
      </div>
    </CatalogDialog>
  );
}
