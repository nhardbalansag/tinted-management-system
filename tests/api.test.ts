import { once } from 'node:events';
import { mkdtempDisposableSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { businessDefaults } from '@tint/shared-types';
import { createApp } from '../apps/api/src/app.js';
import { createOwner } from '../apps/api/src/auth.js';
import { openDatabase } from '../apps/api/src/database/connection.js';
import type { DatabaseConnection } from '../apps/api/src/database/connection.js';
import { applyMigrations } from '../apps/api/src/database/migrations.js';
import { sessions, settings, users } from '../apps/api/src/database/schema.js';

const origin = 'http://127.0.0.1:5173';
const credentials = { email: 'owner@example.test', password: 'a test-only passphrase' };
let directory: ReturnType<typeof mkdtempDisposableSync>;
let databasePath: string;
let connection: DatabaseConnection;
let server: Server | undefined;

beforeEach(() => {
  directory = mkdtempDisposableSync(join(tmpdir(), 'tint-api-test-'));
  databasePath = join(directory.path, 'fixture.sqlite');
  connection = openDatabase(databasePath, { create: true });
  applyMigrations(connection);
});

async function stopApi() {
  if (!server) return;
  const activeServer = server;
  await new Promise<void>((resolve, reject) => activeServer.close((error) => error ? reject(error) : resolve()));
  server = undefined;
}

afterEach(async () => {
  await stopApi();
  if (connection.sqlite.open) connection.sqlite.close();
  directory.remove();
});

async function startApi(browserOrigin = origin) {
  server = createApp({ connection, origin: browserOrigin }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Could not start the test API.');
  const base = 'http://127.0.0.1:' + address.port;
  return (path: string, init?: RequestInit) => fetch(base + '/api' + path, init);
}

function loginRequest(input = credentials, requestOrigin = origin) {
  return {
    method: 'POST',
    headers: { origin: requestOrigin, 'content-type': 'application/json' },
    body: JSON.stringify(input),
  };
}

describe('SQLite and the Express API', () => {
  it('reapplies migrations across reopen and enforces WAL, defaults and foreign keys', async () => {
    expect(connection.sqlite.pragma('journal_mode', { simple: true })).toBe('wal');
    expect(connection.sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
    expect(() => connection.db.insert(sessions).values({
      tokenDigest: 'orphan', userId: 123, expiresAt: 1,
    }).run()).toThrow(/FOREIGN KEY/);

    await createOwner(connection.db, credentials);
    connection.sqlite.close();
    connection = openDatabase(databasePath);
    applyMigrations(connection);
    expect(connection.db.select().from(settings).all()).toEqual([{ id: 1, ...businessDefaults }]);
    const owner = connection.db.select().from(users).get();
    expect(owner?.email).toBe(credentials.email);
    expect(owner?.passwordHash).toMatch(/^scrypt-v1:[a-f0-9]{32}:[a-f0-9]{128}$/);
    await expect(createOwner(connection.db, { ...credentials, email: 'second@example.test' }))
      .rejects.toThrow(/already exists/);
    expect(() => connection.sqlite.exec(
      "INSERT INTO users VALUES (2, 'third@example.test', 'test hash', 0)",
    )).toThrow(/CHECK/);
    const migrations = connection.sqlite.prepare('SELECT COUNT(*) AS count FROM __drizzle_migrations').get();
    expect(migrations).toEqual({ count: 1 });
  });

  it('reports readiness, denies anonymous access, and returns public JSON errors', async () => {
    const api = await startApi();
    const health = await api('/health');
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: 'ok', database: 'ready' });
    expect(await api('/workspace/settings').then((response) => response.status)).toBe(401);
    expect(await api('/missing').then((response) => response.json())).toEqual({ error: 'API route not found.' });
    expect(await api('/auth/login', { ...loginRequest(), body: '{' }).then((response) => response.status))
      .toBe(400);
    expect(await api('/auth/login', { method: 'POST' }).then((response) => response.status)).toBe(403);

    connection.db.delete(settings).run();
    const unavailable = await api('/health');
    expect(unavailable.status).toBe(503);
    expect(await unavailable.json()).toEqual({ status: 'unavailable', database: 'unavailable' });
  });

  it('authenticates, stores only a session digest and revokes the cookie at sign-out', async () => {
    await createOwner(connection.db, credentials);
    const api = await startApi();
    const badLogin = await api('/auth/login', loginRequest({ ...credentials, password: 'incorrect' }));
    expect(badLogin.status).toBe(401);
    expect(badLogin.headers.has('set-cookie')).toBe(false);
    const unknown = await api('/auth/login', loginRequest({ ...credentials, email: 'unknown@example.test' }));
    expect(await unknown.json()).toEqual(await badLogin.json());
    expect(await api('/auth/login', loginRequest(credentials, 'http://localhost:5173')).then((r) => r.status))
      .toBe(403);

    const accepted = await api('/auth/login', loginRequest());
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toEqual({ id: 1, email: credentials.email });
    const setCookie = accepted.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^tint_session=[A-Za-z0-9_-]{43};/);
    expect(setCookie).toContain('HttpOnly');
    expect(setCookie).toContain('SameSite=Strict');
    expect(setCookie).toContain('Max-Age=28800');
    const cookie = setCookie.split(';')[0] ?? '';
    const row = connection.db.select().from(sessions).get();
    expect(row?.tokenDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(row?.tokenDigest).not.toBe(cookie.split('=')[1]);

    const authenticated = await api('/workspace/settings', { headers: { cookie } });
    expect(authenticated.headers.get('cache-control')).toBe('no-store');
    expect(await authenticated.json()).toEqual(businessDefaults);

    await stopApi();
    connection.sqlite.close();
    connection = openDatabase(databasePath);
    const restarted = await startApi();
    expect(await restarted('/auth/session', { headers: { cookie } }).then((r) => r.status)).toBe(200);

    const signedOut = await restarted('/auth/logout', { method: 'POST', headers: { cookie, origin } });
    expect(signedOut.status).toBe(204);
    expect(signedOut.headers.get('set-cookie')).toMatch(/^tint_session=;/);
    expect(connection.db.select().from(sessions).all()).toEqual([]);
    expect(await restarted('/auth/session', { headers: { cookie } }).then((r) => r.status)).toBe(401);
  });

  it('limits repeated sign-in failures', async () => {
    const api = await startApi();
    const malformed = loginRequest({ email: 'invalid', password: 'example' });
    for (let attempt = 0; attempt < 10; attempt += 1) {
      expect(await api('/auth/login', malformed).then((r) => r.status)).toBe(400);
    }
    const limited = await api('/auth/login', malformed);
    expect(limited.status).toBe(429);
    expect(limited.headers.has('retry-after')).toBe(true);
  });

  it('rejects expired sessions and applies the secure cookie flags on HTTPS origins', async () => {
    await createOwner(connection.db, credentials);
    const httpsOrigin = 'https://tint.example';
    const api = await startApi(httpsOrigin);
    const login = await api('/auth/login', loginRequest(credentials, httpsOrigin));
    const setCookie = login.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^__Host-tint_session=/);
    expect(setCookie).toContain('; Secure');
    const cookie = setCookie.split(';')[0] ?? '';
    expect(await api('/auth/session', { headers: { cookie } }).then((r) => r.status)).toBe(200);
    connection.db.update(sessions).set({ expiresAt: Date.now() - 1 }).run();
    expect(await api('/auth/session', { headers: { cookie } }).then((r) => r.status)).toBe(401);
  });
});
