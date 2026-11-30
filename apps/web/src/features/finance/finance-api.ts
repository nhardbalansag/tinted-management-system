import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CashEntry, CashTotals, CatalogPage, JobAccount } from '@tint/shared-types';
import { expenseCategorySchema, expenseSchema, jobAccountSummarySchema } from '@tint/validation';
import { request } from '../../lib/api.js';
import { catalogResource } from '../materials/catalog-api.js';

const base = '/finances';
export const financeKey = ['finances'] as const;
export const accountResource = catalogResource(base + '/accounts', jobAccountSummarySchema, financeKey);
export const expenseResource = catalogResource(base + '/expenses', expenseSchema, financeKey);
export const expenseCategoryResource = catalogResource(base + '/categories', expenseCategorySchema, financeKey);

export function useJobAccount(id: number) {
  return useQuery({
    queryKey: [...financeKey, 'account', id],
    queryFn: ({ signal }) => request(base + '/jobs/' + id, { signal }) as Promise<JobAccount>,
    retry: false,
  });
}

export function useExpenseCategories() {
  return useQuery({
    queryKey: [...financeKey, 'category-options'],
    queryFn: async ({ signal }) => expenseCategorySchema.array().parse(await request(base + '/categories/options', { signal })),
    retry: false,
  });
}

export function useCashActivity(page: number, from: string, to: string) {
  return useQuery({
    queryKey: [...financeKey, 'cash', page, from, to],
    queryFn: ({ signal }) => {
      const query = new URLSearchParams({ page: String(page), ...(from && { from }), ...(to && { to }) });
      return request(base + '/cash?' + query, { signal }) as Promise<CatalogPage<CashEntry> & { summary: CashTotals }>;
    },
    retry: false,
  });
}

export function useFinanceWrite(path: string, saved: () => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: object) => request(base + path, { method: 'POST', body: JSON.stringify(input) }),
    gcTime: 0,
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: financeKey });
      saved();
    },
  });
}
