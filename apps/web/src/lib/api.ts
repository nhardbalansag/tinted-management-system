import type { WorkspaceSettings } from '@tint/shared-types';
import { apiErrorSchema, workspaceSettingsSchema } from '@tint/validation';

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

async function requestResponse(path: string, init?: RequestInit) {
  const { runWorkspaceCommand } = await import('../workspace/commands.js');
  const response = await runWorkspaceCommand(path, init);
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => undefined);
    const error = apiErrorSchema.safeParse(body);
    throw new ApiError(response.status, error.success ? error.data.error : 'Couldn’t complete this workspace action.');
  }
  return response;
}

export async function request(path: string, init?: RequestInit): Promise<unknown> {
  const response = await requestResponse(path, init);
  return response.status === 204 ? undefined : response.json().catch(() => undefined);
}

export const workspaceSettingsKey = ['workspace-settings'] as const;

export async function getWorkspaceDownload(path: string) {
  const response = await requestResponse(path);
  const disposition = response.headers.get('content-disposition') ?? '';
  const filename = /^attachment;\s*filename=([^;]+)$/i.exec(disposition)?.[1]?.replace(/^"(.*)"$/, '$1');
  if (!filename || !/^[a-z0-9][a-z0-9-]*\.(pdf|json|svg)$/i.test(filename)) {
    throw new ApiError(500, 'Couldn’t prepare the download.');
  }
  return { filename, file: await response.blob() };
}

export async function getWorkspaceSettings(signal: AbortSignal): Promise<WorkspaceSettings> {
  return workspaceSettingsSchema.parse(await request('/workspace/settings', { signal }));
}
