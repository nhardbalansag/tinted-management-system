import type { WorkspaceSettings, OwnerIdentity } from '@tint/shared-types';
import { apiErrorSchema, ownerIdentitySchema, workspaceSettingsSchema } from '@tint/validation';

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export const sessionExpiredEvent = 'tint:session-expired';

async function requestResponse(path: string, init?: RequestInit, accept = 'application/json') {
  const headers = new Headers(init?.headers);
  headers.set('Accept', accept);
  if (init?.body) headers.set('Content-Type', 'application/json');
  const response = await fetch('/api' + path, { ...init, headers });
  if (response.status === 401 && path !== '/auth/session' && path !== '/auth/login') {
    window.dispatchEvent(new Event(sessionExpiredEvent));
  }
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => undefined);
    const error = apiErrorSchema.safeParse(body);
    throw new ApiError(response.status, error.success ? error.data.error : 'The workspace could not be reached.');
  }
  return response;
}

export async function request(path: string, init?: RequestInit): Promise<unknown> {
  const response = await requestResponse(path, init);
  return response.status === 204 ? undefined : response.json().catch(() => undefined);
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

export async function downloadBackup(password: string) {
  const response = await requestResponse('/workspace/backup', {
    method: 'POST', body: JSON.stringify({ password }),
  }, 'application/vnd.sqlite3, application/json');
  const disposition = response.headers.get('content-disposition') ?? '';
  const filename = /^attachment;\s*filename=([^;]+)$/i.exec(disposition)?.[1]?.replace(/^"(.*)"$/, '$1');
  if (!filename || !/^tint-shop-[\dTZ-]+\.sqlite$/.test(filename) || response.headers.get('content-type') !== 'application/vnd.sqlite3') {
    throw new ApiError(500, 'The server did not send a database backup.');
  }
  return { filename, file: await response.blob() };
}

export async function getWorkspaceSettings(signal: AbortSignal): Promise<WorkspaceSettings> {
  return workspaceSettingsSchema.parse(await request('/workspace/settings', { signal }));
}
