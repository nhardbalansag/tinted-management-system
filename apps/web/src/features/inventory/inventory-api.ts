import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CatalogPage, InventoryOptions, InventoryReceiptDetail, InventorySummary } from '@tint/shared-types';
import { ApiError, request } from '../../lib/api.js';

export const inventoryKey = ['inventory'] as const;
export const summaryKey = [...inventoryKey, 'summary'] as const;

export function getInventorySummary(signal: AbortSignal) {
  return request('/inventory/summary', { signal }) as Promise<InventorySummary>;
}

export function getInventoryOptions(signal: AbortSignal) {
  return request('/inventory/options', { signal }) as Promise<InventoryOptions>;
}

export function getReceipt(id: number, signal: AbortSignal) {
  return request('/inventory/purchases/' + id, { signal }) as Promise<InventoryReceiptDetail>;
}

export type InventorySection = 'stock' | 'lots' | 'remnants' | 'purchases' | 'movements' | 'reservations';
export type InventoryFilter = 'all' | 'low' | 'active' | 'finished';

export function listInventory<T>(section: InventorySection, page: number, q: string, filter: InventoryFilter, signal: AbortSignal) {
  const params = new URLSearchParams({ page: String(page), q, filter });
  return request('/inventory/' + section + '?' + params, { signal }) as Promise<CatalogPage<T>>;
}

export function inventoryError(error: unknown) {
  return error instanceof ApiError ? error.message : 'Couldn’t reach inventory. Try again.';
}

export function useInventoryWrite<T>(path: 'purchases' | 'movements' | 'reversals', saved: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: T) => request('/inventory/' + path, { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: inventoryKey }),
        queryClient.invalidateQueries({ queryKey: ['finances', 'reports'] }),
      ]);
      saved();
    },
  });
}
