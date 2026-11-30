import { useQuery } from '@tanstack/react-query';
import type { ServiceOptions, ServicePreview } from '@tint/shared-types';
import { laborRateSchema, pricingDefaultsSchema, servicePackageSchema, serviceSummarySchema } from '@tint/validation';
import { request } from '../../lib/api.js';
import { catalogResource } from '../materials/catalog-api.js';

export const serviceKey = ['services'] as const;
export const serviceResource = catalogResource('/services/packages', serviceSummarySchema, serviceKey);
export const laborResource = catalogResource('/services/labor-rates', laborRateSchema, serviceKey);

export function useServiceOptions() {
  return useQuery({
    queryKey: [...serviceKey, 'options'],
    queryFn: ({ signal }) => request('/services/options', { signal }) as Promise<ServiceOptions>,
    retry: false,
  });
}

export function usePricingDefaults() {
  return useQuery({
    queryKey: [...serviceKey, 'defaults'],
    queryFn: async ({ signal }) => pricingDefaultsSchema.parse(await request('/services/defaults', { signal })),
    retry: false,
  });
}

export function useServicePackage(id?: number) {
  return useQuery({
    queryKey: [...serviceKey, 'package', id],
    enabled: id !== undefined,
    queryFn: async ({ signal }) => servicePackageSchema.parse(await request('/services/packages/' + id, { signal })),
    retry: false,
  });
}

export function useServicePreview(payload: string | null) {
  return useQuery({
    queryKey: [...serviceKey, 'preview', payload],
    enabled: payload !== null,
    queryFn: ({ signal }) => request('/services/preview', { method: 'POST', body: payload, signal }) as Promise<ServicePreview>,
    gcTime: 0,
    retry: false,
  });
}
