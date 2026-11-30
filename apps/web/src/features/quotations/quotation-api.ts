import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { QuotationDetail, QuotationEstimate, QuotationInput, QuotationVersion } from '@tint/shared-types';
import { catalogIdSchema, quotationSummarySchema } from '@tint/validation';
import { request } from '../../lib/api.js';
import { catalogResource } from '../materials/catalog-api.js';

const base = '/quotations';
const quotationKey = ['quotations'] as const;
export const quotationResource = catalogResource(base, quotationSummarySchema, quotationKey);

export function useQuotation(id: number) {
  return useQuery({
    queryKey: [...quotationKey, 'detail', id],
    queryFn: ({ signal }) => request(base + '/' + id, { signal }) as Promise<QuotationDetail>,
    retry: false,
  });
}

export function useQuotationVersion(id: number, version: number) {
  return useQuery({
    queryKey: [...quotationKey, 'version', id, version],
    queryFn: ({ signal }) => request(base + '/' + id + '/versions/' + version, { signal }) as Promise<QuotationVersion>,
    retry: false,
  });
}

export function useQuotationPackages() {
  return useQuery({
    queryKey: [...quotationKey, 'packages'],
    queryFn: ({ signal }) => request(base + '/packages', { signal }) as Promise<{ id: number; name: string }[]>,
    retry: false,
  });
}

export function useQuotationEstimate(payload: string | null) {
  return useQuery({
    queryKey: [...quotationKey, 'preview', payload],
    enabled: payload !== null,
    queryFn: ({ signal }) => request(base + '/preview', { method: 'POST', body: payload, signal }) as Promise<QuotationEstimate>,
    gcTime: 0,
    retry: false,
  });
}

export function useSaveQuotation(source: QuotationDetail | undefined, onSaved: (id: number) => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: QuotationInput) => {
      const path = source ? base + '/' + source.id : base;
      const result = await request(path, {
        method: source ? 'PUT' : 'POST',
        body: JSON.stringify(source ? { ...input, revision: source.revision } : input),
      });
      return catalogIdSchema.parse(typeof result === 'object' && result && 'id' in result ? result.id : undefined);
    },
    gcTime: 0,
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: quotationKey });
      onSaved(id);
    },
  });
}

export function useQuotationAction(id: number, onSuccess?: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ action, input }: { action: 'issue' | 'revise' | 'decision/approved' | 'decision/declined'; input: object }) =>
      request(base + '/' + id + '/' + action, { method: 'POST', body: JSON.stringify(input) }),
    gcTime: 0,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: quotationKey }),
        queryClient.invalidateQueries({ queryKey: ['finances', 'reports'] }),
      ]);
      onSuccess?.();
    },
  });
}

export function quotationPdfHref(id: number, version: number, audience: 'owner' | 'customer') {
  return '/api' + base + '/' + id + '/versions/' + version + '/pdf/' + audience;
}
