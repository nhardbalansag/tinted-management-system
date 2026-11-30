import { z } from 'zod';
import { vehicleLimits } from '@tint/shared-types';
import type {
  CustomerInput, CustomerProfile, CustomerServiceEntry, CustomerServiceInput, CustomerSummary, CustomerVehicle, CustomerVehicleInput,
} from '@tint/shared-types';
import { catalogIdSchema, catalogQuerySchema } from './materials.js';

const phone = z.string().trim().max(40).refine((value) => value === ''
  || (/^[0-9+(). -]+$/.test(value) && /[0-9]/.test(value)), 'Enter a phone number using digits and standard separators.');
const email = z.string().trim().toLowerCase().pipe(z.union([z.literal(''), z.email('Enter a valid email address.').max(254)]));
const plate = z.string().trim().max(40).toUpperCase().transform((value) => value.replace(/[ -]/g, ''))
  .pipe(z.string().regex(/^[A-Z0-9]{2,16}$/, 'Enter a plate with 2–16 letters or digits.')).nullable();
const make = z.string().trim().min(1, 'Enter the vehicle make.').max(100);
const model = z.string().trim().min(1, 'Enter the vehicle model.').max(100);

export const customerInputSchema = z.strictObject({
  name: z.string().trim().min(1, 'Enter the customer name.').max(120),
  phone,
  email,
  address: z.string().trim().max(500),
  notes: z.string().trim().max(1500),
}) satisfies z.ZodType<CustomerInput>;

export const customerUpdateSchema = customerInputSchema.extend({ revision: catalogIdSchema });
export const customerSummarySchema = customerInputSchema.pick({ name: true, email: true, phone: true }).extend({
  id: catalogIdSchema,
  vehicleCount: z.number().int().nonnegative(),
}) satisfies z.ZodType<CustomerSummary>;

export const customerVehicleInputSchema = z.strictObject({
  make,
  model,
  year: z.number().int().min(vehicleLimits.firstYear).max(vehicleLimits.lastYear).nullable(),
  plate,
  color: z.string().trim().max(80),
  variantId: catalogIdSchema.nullable(),
  notes: z.string().trim().max(1000),
}) satisfies z.ZodType<CustomerVehicleInput>;

export const customerVehicleUpdateSchema = customerVehicleInputSchema.extend({ revision: catalogIdSchema });
const customerVehicleSchema = customerVehicleUpdateSchema.extend({ id: catalogIdSchema }) satisfies z.ZodType<CustomerVehicle>;

export const customerProfileSchema = customerUpdateSchema.extend({
  id: catalogIdSchema,
  vehicles: z.array(customerVehicleSchema),
}) satisfies z.ZodType<CustomerProfile>;

export const customerServiceInputSchema = z.strictObject({
  vehicleId: catalogIdSchema.nullable(),
  serviceDate: z.iso.date('Enter a valid service date.'),
  service: z.string().trim().min(1, 'Enter the service performed.').max(120),
  reference: z.string().trim().max(100),
  notes: z.string().trim().max(1500),
}) satisfies z.ZodType<CustomerServiceInput>;

export const customerServiceEntrySchema = customerServiceInputSchema.omit({ vehicleId: true }).extend({
  id: catalogIdSchema,
  vehicle: z.object({ id: catalogIdSchema, make, model, plate }).nullable(),
}) satisfies z.ZodType<CustomerServiceEntry>;

export const customerHistoryQuerySchema = catalogQuerySchema.extend({
  vehicleId: z.string().regex(/^\d+$/).transform(Number).pipe(catalogIdSchema).optional(),
});
