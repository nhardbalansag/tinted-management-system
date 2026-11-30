import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { z } from 'zod';

const originSchema = z.url({ protocol: /^https?$/ }).refine(
  (value) => value === URL.parse(value)?.origin,
  'Use an HTTP(S) origin with no path or trailing slash.',
);

const envSchema = z.object({
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  DEV_WEB_ORIGIN: originSchema.refine((value) => value.startsWith('http://'), 'Use HTTP for Vite development.')
    .default('http://127.0.0.1:5173'),
  PUBLIC_ORIGIN: originSchema.optional(),
  DATABASE_PATH: z.string().trim().min(1).optional(),
  LOCALAPPDATA: z.string().min(1).optional(),
  XDG_DATA_HOME: z.string().min(1).optional(),
});

export function loadConfig(env: NodeJS.ProcessEnv = process.env) {
  const config = envSchema.parse(env);
  const localData = process.platform === 'win32'
    ? (config.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'))
    : (config.XDG_DATA_HOME ?? join(homedir(), '.local', 'share'));

  return {
    host: config.HOST,
    port: config.PORT,
    devWebOrigin: config.DEV_WEB_ORIGIN,
    publicOrigin: config.PUBLIC_ORIGIN ?? new URL(`http://127.0.0.1:${config.PORT}`).origin,
    databasePath: resolve(config.DATABASE_PATH ?? join(localData, 'Tint Shop', 'tint.sqlite')),
  };
}
