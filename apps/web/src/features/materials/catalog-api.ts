import type { ZodType } from 'zod';
import type { CatalogPage } from '@tint/shared-types';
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
  filters?: Record<string, string>;
}

export interface CatalogResource<T> {
  path: string;
  queryKey: readonly string[];
  list(params: ListParameters, signal: AbortSignal): Promise<CatalogPage<T>>;
  save(input: object, id?: number): Promise<void>;
  remove(id: number): Promise<void>;
}

export function catalogResource<T>(path: string, schema: ZodType<T>, queryKey: readonly string[] = catalogKey): CatalogResource<T> {
  const pageSchema = catalogPageSchema(schema);
  return {
    path,
    queryKey,
    async list({ q, page, filters }, signal) {
      const params = new URLSearchParams({ ...filters, q, page: String(page) });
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

export const materialResource = catalogResource('/materials', materialSchema);
export const categoryResource = catalogResource('/materials/categories', categorySchema);
export const supplierResource = catalogResource('/materials/suppliers', supplierSchema);

export async function loadCatalogOptions(signal: AbortSignal) {
  return catalogOptionsSchema.parse(await request('/materials/options', { signal }));
}
