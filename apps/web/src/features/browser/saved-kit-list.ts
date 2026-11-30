export const kitOptions = [
  { id: 'audio', label: 'Audio kit' },
  { id: 'display', label: 'Display kit' },
  { id: 'network', label: 'Network kit' },
] as const;

export type KitId = (typeof kitOptions)[number]['id'];
export type KitSnapshot = KitId[] | null | 'invalid';

const databaseName = `jl-portfolio:${import.meta.env.BASE_URL}:saved-kit-list`;
export const savedKitUpdatesChannel = `${databaseName}:updates`;
const storeName = 'lists';
const listKey = 'workshop';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error('The database could not open while another connection is active.'));
    };
    request.onupgradeneeded = () => {
      if (blocked) {
        request.transaction?.abort();
      } else {
        request.result.createObjectStore(storeName);
      }
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      if (blocked) {
        database.close();
        return;
      }
      database.onversionchange = () => database.close();
      resolve(database);
    };
  });
}

async function transact<T>(
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore, setResult: (value: T) => void) => void,
): Promise<T> {
  const database = await openDatabase();
  try {
    const transaction = database.transaction(storeName, mode);
    return await new Promise((resolve, reject) => {
      transaction.oncomplete = () => reject(new Error('The transaction returned no result.'));
      transaction.onabort = () =>
        reject(transaction.error ?? new Error('The transaction was aborted.'));
      operation(transaction.objectStore(storeName), (value) => {
        transaction.oncomplete = () => resolve(value);
      });
    });
  } finally {
    database.close();
  }
}

function isKitId(value: unknown): value is KitId {
  return kitOptions.some(({ id }) => id === value);
}

function readSnapshot(value: unknown): KitSnapshot {
  if (value === undefined) return null;
  if (!Array.isArray(value) || value.length > kitOptions.length) return 'invalid';
  const ids: unknown[] = Array.from(value);
  if (!ids.every(isKitId) || new Set(ids).size !== ids.length) {
    return 'invalid';
  }
  return ids;
}

export function readSavedKitList(): Promise<KitSnapshot> {
  return transact('readonly', (store, setResult) => {
    const request = store.get(listKey);
    request.onsuccess = () => setResult(readSnapshot(request.result));
  });
}

export function sameKitSnapshot(first: KitSnapshot, second: KitSnapshot): boolean {
  return (
    first === second ||
    (Array.isArray(first) &&
      Array.isArray(second) &&
      first.length === second.length &&
      first.every((id, index) => id === second[index]))
  );
}

export function replaceSavedKitList(expected: KitSnapshot, next: KitId[] | null): Promise<boolean> {
  return transact('readwrite', (store, setResult) => {
    const request = store.get(listKey);
    request.onsuccess = () => {
      const matches = sameKitSnapshot(readSnapshot(request.result), expected);
      if (matches) {
        // Queue the write while this same read-write transaction is active.
        if (next === null) store.delete(listKey);
        else store.put(next, listKey);
      }
      setResult(matches);
    };
  });
}
