import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CashEntry, CashTotals, CatalogPage, FinancialReport, JobAccount, PurchaseAccount, ReportRange } from '@tint/shared-types';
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

export function usePurchaseAccount(id: number) {
  return useQuery({
    queryKey: [...financeKey, 'purchase', id],
    queryFn: ({ signal }) => request(base + '/purchases/' + id, { signal }) as Promise<PurchaseAccount>,
    retry: false,
  });
}

export function useFinancialReport({ from, to, period }: ReportRange) {
  return useQuery({
    queryKey: [...financeKey, 'reports', from, to, period],
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ from, to, period });
      return request(base + '/reports?' + params, { signal }) as Promise<FinancialReport>;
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
