import { useQuery } from '@tanstack/react-query';
import { makeSchema, modelSchema, variantSchema, variantSummarySchema, vehicleOptionsSchema } from '@tint/validation';
import { request } from '../../lib/api.js';
import { catalogResource } from '../materials/catalog-api.js';

export const vehicleKey = ['vehicles'] as const;
export const vehicleMakeResource = catalogResource('/vehicles/makes', makeSchema, vehicleKey);
export const vehicleModelResource = catalogResource('/vehicles/models', modelSchema, vehicleKey);
export const vehicleTemplateResource = catalogResource('/vehicles/templates', variantSummarySchema, vehicleKey);

export function useVehicleOptions() {
  return useQuery({
    queryKey: [...vehicleKey, 'options'],
    queryFn: async ({ signal }) => vehicleOptionsSchema.parse(await request('/vehicles/options', { signal })),
    retry: false,
  });
}

export function useVehicleTemplate(id: number | undefined) {
  return useQuery({
    queryKey: [...vehicleKey, 'template', id],
    enabled: id !== undefined,
    queryFn: async ({ signal }) => variantSchema.parse(await request('/vehicles/templates/' + id, { signal })),
    retry: false,
  });
}
