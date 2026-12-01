type Snapshot = { revision: number; bytes: Uint8Array<ArrayBuffer> };

export class WorkspaceConflict extends Error {
  constructor() { super('The workspace changed in another action or tab. Refresh these records and try again.'); }
}

const storeName = 'snapshots';
const snapshotId = 'active';
let storagePromise: Promise<IDBDatabase> | undefined;

function openStorage() {
  if (!storagePromise) {
    storagePromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('tint-shop-workspace', 1);
      request.onupgradeneeded = () => { request.result.createObjectStore(storeName); };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const storage = request.result;
        storage.onversionchange = () => {
          storage.close();
          storagePromise = undefined;
        };
        resolve(storage);
      };
    }).catch((error: unknown) => {
      storagePromise = undefined;
      throw error;
    });
  }
  return storagePromise;
}

export async function readSnapshot() {
  const storage = await openStorage();
  return new Promise<Snapshot | undefined>((resolve, reject) => {
    const request = storage.transaction(storeName).objectStore(storeName).get(snapshotId);
    request.onsuccess = () => resolve(request.result as Snapshot | undefined);
    request.onerror = () => reject(request.error);
  });
}

export async function saveSnapshot(expectedRevision: number, bytes: Uint8Array<ArrayBuffer>) {
  const storage = await openStorage();
  return new Promise<void>((resolve, reject) => {
    const transaction = storage.transaction(storeName, 'readwrite');
    const store = transaction.objectStore(storeName);
    const request = store.get(snapshotId);
    let conflict = false;
    request.onsuccess = () => {
      const current = request.result as Snapshot | undefined;
      if ((current?.revision ?? 0) !== expectedRevision) {
        conflict = true;
        transaction.abort();
        return;
      }
      store.put({ bytes, revision: expectedRevision + 1 }, snapshotId);
    };
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(conflict ? new WorkspaceConflict() : transaction.error);
  });
}
