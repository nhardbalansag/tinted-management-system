import type { WorkspaceSettings, OwnerIdentity } from '@tint/shared-types';
import { apiErrorSchema, ownerIdentitySchema, workspaceSettingsSchema } from '@tint/validation';

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export async function request(path: string, init?: RequestInit): Promise<unknown> {
  const headers = new Headers(init?.headers);
  headers.set('Accept', 'application/json');
  if (init?.body) headers.set('Content-Type', 'application/json');
  const response = await fetch('/api' + path, { ...init, headers });
  if (response.status === 204) return undefined;

  const body: unknown = await response.json().catch(() => undefined);
  if (!response.ok) {
    const error = apiErrorSchema.safeParse(body);
    throw new ApiError(response.status, error.success ? error.data.error : 'The workspace could not be reached.');
  }
  return body;
}

export const sessionKey = ['owner-session'] as const;
export const workspaceSettingsKey = ['workspace-settings'] as const;

export async function getOwnerSession(signal: AbortSignal): Promise<OwnerIdentity | null> {
  try {
    return ownerIdentitySchema.parse(await request('/auth/session', { signal }));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

export async function login(input: { email: string; password: string }): Promise<OwnerIdentity> {
  return ownerIdentitySchema.parse(await request('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  }));
}

export async function logout(): Promise<void> {
  await request('/auth/logout', { method: 'POST' });
}

export async function getWorkspaceSettings(signal: AbortSignal): Promise<WorkspaceSettings> {
  return workspaceSettingsSchema.parse(await request('/workspace/settings', { signal }));
}
