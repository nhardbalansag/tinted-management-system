import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { eq } from 'drizzle-orm';
import type { DatabaseConnection } from './connection.js';
import { inventoryOperations } from './inventory-schema.js';

type Db = DatabaseConnection['db'];
export type DatabaseTransaction = Parameters<Parameters<Db['transaction']>[0]>[0];

export class OperationConflict extends Error {
  readonly status = 409;

  constructor() { super('This request was already used with different details.'); }
}

export function recordOperation<T extends { requestId: string }>(
  db: Db, name: string, input: T, write: (tx: DatabaseTransaction) => number,
) {
  const digest = bytesToHex(sha256(new TextEncoder().encode(JSON.stringify([name, input]))));
  return db.transaction((tx) => {
    const existing = tx.select().from(inventoryOperations).where(eq(inventoryOperations.id, input.requestId)).get();
    if (existing) {
      if (existing.digest !== digest) throw new OperationConflict();
      return { id: existing.resultId, replayed: true };
    }
    const resultId = write(tx);
    tx.insert(inventoryOperations).values({ id: input.requestId, digest, resultId }).run();
    return { id: resultId, replayed: false };
  }, { behavior: 'immediate' });
}
