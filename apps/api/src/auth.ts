import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { OwnerIdentity } from '@tint/shared-types';
import { createOwnerSchema } from '@tint/validation';
import type { DatabaseConnection } from './database/connection.js';
import { sessions, users } from './database/schema.js';

export const SESSION_DURATION_MS = 8 * 60 * 60 * 1000;

const hashVersion = 'scrypt-v1';
const keyLength = 64;

function deriveKey(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 ** 2 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await deriveKey(password, salt);
  return [hashVersion, salt.toString('hex'), key.toString('hex')].join(':');
}

async function verifyPassword(password: string, hash?: string) {
  const [version, salt, key] = hash?.split(':') ?? [];
  const validHash = version === hashVersion && !!salt && !!key
    && /^[a-f0-9]{32}$/.test(salt) && /^[a-f0-9]{128}$/.test(key);
  const candidate = await deriveKey(password, validHash ? Buffer.from(salt, 'hex') : Buffer.alloc(16));
  return validHash && timingSafeEqual(candidate, Buffer.from(key, 'hex'));
}

function digest(token: string) {
  return createHash('sha256').update(token).digest('hex');
}

export async function createOwner(db: DatabaseConnection['db'], input: unknown): Promise<OwnerIdentity> {
  const { email, password } = createOwnerSchema.parse(input);
  const passwordHash = await hashPassword(password);
  const result = db.insert(users).values({ id: 1, email, passwordHash, createdAt: Date.now() })
    .onConflictDoNothing()
    .run();
  if (!result.changes) throw new Error('An owner account already exists.');
  return { id: 1, email };
}

export async function signInOwner(
  db: DatabaseConnection['db'], email: string, password: string, previousToken?: string,
) {
  const owner = db.select().from(users).where(eq(users.email, email)).get();
  if (!(await verifyPassword(password, owner?.passwordHash)) || !owner) return null;

  const token = randomBytes(32).toString('base64url');
  const now = Date.now();
  db.transaction((transaction) => {
    revokeSession(transaction, previousToken);
    transaction.delete(sessions).where(lte(sessions.expiresAt, now)).run();
    transaction.insert(sessions).values({
      tokenDigest: digest(token),
      userId: owner.id,
      expiresAt: now + SESSION_DURATION_MS,
    }).run();
  });
  return { token, owner: { id: owner.id, email: owner.email } };
}

export function getSessionOwner(db: DatabaseConnection['db'], token: string | undefined) {
  if (!token) return undefined;
  return db.select({ id: users.id, email: users.email })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenDigest, digest(token)), gt(sessions.expiresAt, Date.now())))
    .get();
}

export function revokeSession(db: Pick<DatabaseConnection['db'], 'delete'>, token: string | undefined) {
  if (token) db.delete(sessions).where(eq(sessions.tokenDigest, digest(token))).run();
}
