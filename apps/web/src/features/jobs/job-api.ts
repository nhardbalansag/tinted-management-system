import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { JobDetail, JobStockOption } from '@tint/shared-types';
import { cutPlanSchema, jobSummarySchema } from '@tint/validation';
import { request } from '../../lib/api.js';
import { inventoryKey } from '../inventory/inventory-api.js';
import { catalogResource } from '../materials/catalog-api.js';

const base = '/job-orders';
const jobKey = ['job-orders'] as const;
export const jobResource = catalogResource(base, jobSummarySchema, jobKey);

export function useJob(id: number) {
  return useQuery({
    queryKey: [...jobKey, 'detail', id],
    queryFn: ({ signal }) => request(base + '/' + id, { signal }) as Promise<JobDetail>,
    retry: false,
  });
}

export function useJobCutPlan(id: number) {
  return useQuery({
    queryKey: [...jobKey, 'cut-plan', id],
    queryFn: async ({ signal }) => cutPlanSchema.nullable().parse(await request(base + '/' + id + '/cut-plan', { signal })),
    retry: false,
  });
}

export function useJobStock(id: number) {
  return useQuery({
    queryKey: [...jobKey, 'stock', id],
    queryFn: ({ signal }) => request(base + '/' + id + '/stock', { signal }) as Promise<JobStockOption[]>,
    retry: false,
  });
}

export function useJobForQuotation(quotationId: number) {
  return useQuery({
    queryKey: [...jobKey, 'quotation', quotationId],
    queryFn: ({ signal }) => request(base + '/for-quotation/' + quotationId, { signal }) as Promise<{ id: number } | null>,
    retry: false,
  });
}

function useJobWrite<T, Result>(send: (input: T) => Promise<Result>, saved?: (value: Result) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: send,
    gcTime: 0,
    onSuccess: async (value) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: jobKey }),
        queryClient.invalidateQueries({ queryKey: inventoryKey }),
        queryClient.invalidateQueries({ queryKey: ['finances'] }),
        queryClient.invalidateQueries({ queryKey: ['calculator'] }),
        queryClient.invalidateQueries({ queryKey: ['services', 'preview'] }),
        queryClient.invalidateQueries({ queryKey: ['quotations', 'preview'] }),
      ]);
      saved?.(value);
    },
  });
}

export function useConvertQuotation(saved: (value: { id: number }) => void) {
  return useJobWrite((quotationId: number) => request(base + '/from-quotation', {
    method: 'POST', body: JSON.stringify({ quotationId }),
  }) as Promise<{ id: number }>, saved);
}

type JobAction = 'start' | 'cancel' | 'schedule' | 'replan' | 'complete' | 'reverse';

export function useJobAction(id: number, saved?: () => void) {
  return useJobWrite(({ action, input }: { action: JobAction; input: object }) => request(base + '/' + id + '/' + action, {
    method: 'POST', body: JSON.stringify(input),
  }), saved);
}
