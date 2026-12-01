export const businessDefaults = { currency: 'PHP', timezone: 'Asia/Manila' } as const;

export interface WorkspaceSettings {
  currency: string;
  timezone: string;
}

export interface OwnerIdentity {
  id: 1;
  email: string;
}

export interface HealthStatus {
  status: 'ok' | 'unavailable';
  database: 'ready' | 'unavailable';
}

export interface ApiErrorBody {
  error: string;
}

export * from './materials.js';

export * from './inventory.js';

export * from './vehicles.js';

export * from './calculator.js';

export * from './services.js';

export * from './customers.js';

export * from './quotations.js';

export * from './jobs.js';

export * from './finance.js';

export * from './reports.js';

export * from './forecast.js';

export * from './audit.js';

export * from './cnc.js';
