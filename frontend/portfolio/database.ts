/** Portfolio-only database. No application import, network or server credentials. */
export const DATABASE_NAME = 'kirinet-portfolio-v1';
let connection: Promise<IDBDatabase> | undefined;
export function database(): Promise<IDBDatabase> {
  return connection ||= new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, 1);
    request.onupgradeneeded = () => {
      for (const name of ['world', 'preferences', 'blobs']) request.result.createObjectStore(name);
    };
    request.onerror = () => { connection = undefined; reject(request.error); };
    request.onblocked = () => reject(new Error('Close other KiriNet demo tabs before updating local storage.'));
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); connection = undefined; }; resolve(request.result); };
  });
}
export async function read<T>(store: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readonly');
    const request = transaction.objectStore(store).get(key);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
export async function write(store: string, key: IDBValidKey, value: unknown, guard: () => boolean = () => true): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite');
    if (!guard()) { transaction.abort(); reject(new Error('Demo account changed')); return; }
    transaction.objectStore(store).put(value, key);
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error('Local storage transaction aborted'));
    transaction.onerror = () => reject(transaction.error);
  });
}
export async function remove(store: string, key: IDBValidKey): Promise<void> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(store, 'readwrite'); transaction.objectStore(store).delete(key);
    transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error);
  });
}
// Callback is synchronous. Events and other side effects happen only AFTER commit.
export async function change<T, R>(initial: () => T, work: (world: T) => R): Promise<R> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('world', 'readwrite');
    const store = transaction.objectStore('world'), request = store.get('active');
    let result: R, failure: unknown;
    request.onsuccess = () => {
      try { const world = request.result ?? initial(); result = work(world); store.put(world, 'active'); }
      catch (error) { failure = error; transaction.abort(); }
    };
    transaction.oncomplete = () => resolve(result);
    transaction.onabort = () => reject(failure || transaction.error || new Error('Local storage transaction aborted'));
    transaction.onerror = () => reject(failure || transaction.error);
  });
}
export async function all<T>(store: string): Promise<T[]> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const request = db.transaction(store, 'readonly').objectStore(store).getAll();
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
}
export async function resetDatabase() {
  const db = await database();
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(['world', 'preferences', 'blobs'], 'readwrite');
    for (const name of ['world', 'preferences', 'blobs']) transaction.objectStore(name).clear();
    transaction.oncomplete = () => resolve(); transaction.onabort = () => reject(transaction.error);
  });
}
