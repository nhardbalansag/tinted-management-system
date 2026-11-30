import { skipToken, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CustomerInput, CustomerServiceInput, CustomerVehicleInput } from '@tint/shared-types';
import { catalogIdSchema, catalogPageSchema, customerProfileSchema, customerServiceEntrySchema, customerSummarySchema } from '@tint/validation';
import { request } from '../../lib/api.js';
import { catalogResource } from '../materials/catalog-api.js';

const customerKey = ['customers'] as const;
const historyPage = catalogPageSchema(customerServiceEntrySchema);
const profilePath = (id: number) => '/customers/' + id;
const profileKey = (id: number | undefined) => [...customerKey, 'profile', id] as const;
const historyKey = (id: number) => [...customerKey, 'history', id] as const;
export const customerResource = catalogResource('/customers', customerSummarySchema, customerKey);

export function useCustomer(id: number | undefined) {
  return useQuery({
    queryKey: profileKey(id),
    queryFn: id === undefined ? skipToken : async ({ signal }) => customerProfileSchema.parse(await request(profilePath(id), { signal })),
    retry: false,
  });
}

export function useCustomerHistory(id: number, vehicleId: string, page: number) {
  return useQuery({
    queryKey: [...historyKey(id), vehicleId, page],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ page: String(page) });
      if (vehicleId) params.set('vehicleId', vehicleId);
      return historyPage.parse(await request(profilePath(id) + '/history?' + params, { signal }));
    },
    retry: false,
  });
}

async function createCustomer(input: CustomerInput) {
  const result = await request('/customers', { method: 'POST', body: JSON.stringify(input) });
  const id = typeof result === 'object' && result && 'id' in result ? result.id : undefined;
  return catalogIdSchema.parse(id);
}

export function useSaveCustomer(onSaved: (id: number) => void, editing?: { id: number; revision: number }) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CustomerInput) => {
      if (!editing) return await createCustomer(input);
      await request(profilePath(editing.id), {
        method: 'PUT', body: JSON.stringify({ ...input, revision: editing.revision }),
      });
      return editing.id;
    },
    gcTime: 0,
    onSuccess: async (id) => {
      await queryClient.invalidateQueries({ queryKey: customerKey });
      onSaved(id);
    },
  });
}

export function useSaveCustomerVehicle(id: number, onSaved: () => void, editing?: { id: number; revision: number }) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CustomerVehicleInput) => {
      const path = profilePath(id) + '/vehicles';
      if (!editing) return request(path, { method: 'POST', body: JSON.stringify(input) });
      return request(path + '/' + editing.id, {
        method: 'PUT', body: JSON.stringify({ ...input, revision: editing.revision }),
      });
    },
    gcTime: 0,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: customerKey });
      onSaved();
    },
  });
}

export function useRecordService(id: number, onSaved: () => void) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CustomerServiceInput) => request(profilePath(id) + '/history', {
      method: 'POST', body: JSON.stringify(input),
    }),
    gcTime: 0,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: historyKey(id) });
      onSaved();
    },
  });
}
