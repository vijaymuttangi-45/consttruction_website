import type { OfflinePunchDraft } from '@/types/advancedConstruction';

const databaseName = 'buildtrack-offline';
const storeName = 'punch-drafts';
const databaseVersion = 1;

function openDatabase(): Promise<IDBDatabase> {
  if (!('indexedDB' in window)) return Promise.reject(new Error('Offline storage is not available in this browser.'));
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(databaseName, databaseVersion);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(storeName)) {
        database.createObjectStore(storeName, { keyPath: 'idempotencyKey' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Unable to open offline storage.'));
  });
}

function transact<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDatabase().then((database) => new Promise<T>((resolve, reject) => {
    const transaction = database.transaction(storeName, mode);
    const request = operation(transaction.objectStore(storeName));
    let result: T;
    let requestSucceeded = false;
    let settled = false;
    request.onsuccess = () => {
      result = request.result;
      requestSucceeded = true;
    };
    request.onerror = () => {
      if (settled) return;
      settled = true;
      reject(request.error || new Error('Offline storage operation failed.'));
    };
    transaction.oncomplete = () => {
      database.close();
      if (settled) return;
      settled = true;
      if (requestSucceeded) resolve(result);
      else reject(new Error('Offline storage transaction completed without a result.'));
    };
    transaction.onerror = () => {
      database.close();
      if (settled) return;
      settled = true;
      reject(transaction.error || new Error('Offline storage transaction failed.'));
    };
    transaction.onabort = () => {
      database.close();
      if (settled) return;
      settled = true;
      reject(transaction.error || new Error('Offline storage transaction was aborted.'));
    };
  }));
}

export const offlinePunchStore = {
  async list(userId: string, companyId: string): Promise<OfflinePunchDraft[]> {
    const drafts = await transact<OfflinePunchDraft[]>('readonly', (store) => store.getAll());
    return drafts
      .filter((draft) => draft.userId === userId && draft.companyId === companyId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  },

  async save(draft: OfflinePunchDraft): Promise<void> {
    await transact<IDBValidKey>('readwrite', (store) => store.put(draft));
  },

  async remove(idempotencyKey: string): Promise<void> {
    await transact<undefined>('readwrite', (store) => store.delete(idempotencyKey));
  },
};
