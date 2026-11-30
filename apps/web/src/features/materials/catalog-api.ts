import type { ZodType } from 'zod';
import type { CatalogPage, MaterialKind } from '@tint/shared-types';
import {
  catalogOptionsSchema, catalogPageSchema, categorySchema, materialSchema, supplierSchema,
} from '@tint/validation';
import { request } from '../../lib/api.js';

export const catalogKey = ['materials-catalog'] as const;

const createdRecord = (body: unknown) => {
  if (typeof body !== 'object' || !body || !('id' in body) || typeof body.id !== 'number') {
    throw new Error('The catalog did not return a record ID.');
  }
};

interface ListParameters {
  q: string;
  page: number;
  kind?: MaterialKind;
}

export interface CatalogResource<T> {
  path: string;
  list(params: ListParameters, signal: AbortSignal): Promise<CatalogPage<T>>;
  save(input: object, id?: number): Promise<void>;
  remove(id: number): Promise<void>;
}

function resource<T>(path: string, schema: ZodType<T>): CatalogResource<T> {
  const pageSchema = catalogPageSchema(schema);
  return {
    path,
    async list({ q, page, kind }, signal) {
      const params = new URLSearchParams({ q, page: String(page) });
      if (kind) params.set('kind', kind);
      return pageSchema.parse(await request(path + '?' + params, { signal }));
    },
    async save(input, id) {
      const body = JSON.stringify(input);
      if (id !== undefined) {
        await request(path + '/' + id, { method: 'PUT', body });
      } else {
        createdRecord(await request(path, { method: 'POST', body }));
      }
    },
    async remove(id) {
      await request(path + '/' + id, { method: 'DELETE' });
    },
  };
}

export const materialResource = resource('/materials', materialSchema);
export const categoryResource = resource('/materials/categories', categorySchema);
export const supplierResource = resource('/materials/suppliers', supplierSchema);

export async function loadCatalogOptions(signal: AbortSignal) {
  return catalogOptionsSchema.parse(await request('/materials/options', { signal }));
}
