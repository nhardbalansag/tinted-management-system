import { z } from 'zod';
import type { ApiErrorBody, OwnerIdentity, WorkspaceSettings } from '@tint/shared-types';

const email = z.string().trim().toLowerCase().pipe(z.email().max(254));
const password = z.string().min(1).max(128);

export const signInSchema = z.strictObject({ email, password });
export const createOwnerSchema = signInSchema.extend({ password: password.min(12) });
export const ownerIdentitySchema = z.object({ id: z.literal(1), email }) satisfies z.ZodType<OwnerIdentity>;
export const workspaceSettingsSchema = z.object({
  currency: z.string().regex(/^[A-Z]{3}$/),
  timezone: z.string().min(1),
}) satisfies z.ZodType<WorkspaceSettings>;
export const apiErrorSchema = z.object({ error: z.string() }) satisfies z.ZodType<ApiErrorBody>;

export * from './materials.js';

export * from './inventory.js';

export * from './vehicles.js';

export * from './calculator.js';

export * from './services.js';

export * from './customers.js';

export * from './quotations.js';

export * from './jobs.js';

export * from './finance.js';

export * from './forecast.js';

export * from './audit.js';

export * from './cnc.js';
