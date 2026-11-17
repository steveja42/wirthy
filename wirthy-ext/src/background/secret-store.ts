// Role: Background — key material store
// Description: Holds the PIN-encrypted account key and the NIP-46 client key in
//              the extension origin's IndexedDB. chrome.storage.local is readable
//              by every content script, i.e. from inside any page the overlay runs on.
// Access: IndexedDB (extension origin), chrome.storage.local (one-time migration)

import type { AuthState } from '@/shared/types';
import { STORAGE_KEYS } from '@/shared/types';

const DB_NAME = 'wirthy-secrets';
const STORE = 'kv';

export type SecretKey = typeof STORAGE_KEYS.NSEC_ENCRYPTED | typeof STORAGE_KEYS.NIP46_CLIENT_KEY;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => { req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const db = await openDb();
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = fn(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function getSecret(key: SecretKey): Promise<string | undefined> {
  const value = await run<unknown>('readonly', (s) => s.get(key));
  return typeof value === 'string' ? value : undefined;
}

export async function setSecret(key: SecretKey, value: string): Promise<void> {
  await run('readwrite', (s) => { s.put(value, key); });
}

export async function clearSecrets(): Promise<void> {
  await run('readwrite', (s) => { s.clear(); });
}

/** Move key material an older build left in chrome.storage.local. Safe to repeat. */
export async function migrateSecretsFromStorage(): Promise<void> {
  const stored = await chrome.storage.local.get([
    STORAGE_KEYS.AUTH_STATE, STORAGE_KEYS.NSEC_ENCRYPTED, STORAGE_KEYS.NIP46_CLIENT_KEY,
  ]);
  const auth = stored[STORAGE_KEYS.AUTH_STATE] as (AuthState & { ncryptsec?: string }) | undefined;
  const ncryptsec = (stored[STORAGE_KEYS.NSEC_ENCRYPTED] as string | undefined) ?? auth?.ncryptsec;
  const clientKey = stored[STORAGE_KEYS.NIP46_CLIENT_KEY] as string | undefined;

  // Write to IndexedDB first, so a failure leaves the old copy in place.
  if (ncryptsec) await setSecret(STORAGE_KEYS.NSEC_ENCRYPTED, ncryptsec);
  if (clientKey) await setSecret(STORAGE_KEYS.NIP46_CLIENT_KEY, clientKey);
  if (ncryptsec || clientKey) {
    await chrome.storage.local.remove([STORAGE_KEYS.NSEC_ENCRYPTED, STORAGE_KEYS.NIP46_CLIENT_KEY]);
  }
  if (auth?.ncryptsec !== undefined) {
    const { ncryptsec: _dropped, ...rest } = auth;
    void _dropped;
    await chrome.storage.local.set({ [STORAGE_KEYS.AUTH_STATE]: rest });
  }
}
