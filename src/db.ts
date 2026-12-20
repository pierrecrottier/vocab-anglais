const DB_NAME = 'vocab-anglais';
const DB_VERSION = 1;

export type StoreName = 'cards' | 'exercises' | 'reviews' | 'settings' | 'favorites';

let dbPromise: Promise<IDBDatabase> | null = null;

export function openDb(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('cards', { keyPath: 'id' });
      db.createObjectStore('exercises', { keyPath: 'id' }).createIndex('cardId', 'cardId');
      db.createObjectStore('reviews', { keyPath: 'rid', autoIncrement: true }).createIndex('exerciseId', 'exerciseId');
      db.createObjectStore('settings', { keyPath: 'key' });
      db.createObjectStore('favorites', { keyPath: 'name' });
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return wrap(db.transaction(store).objectStore(store).getAll()) as Promise<T[]>;
}

/** Écrit plusieurs enregistrements dans une seule transaction (tout ou rien). */
export async function putMany(writes: { store: StoreName; items: unknown[] }[]): Promise<void> {
  const db = await openDb();
  const stores = [...new Set(writes.map((w) => w.store))];
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    for (const w of writes) {
      const os = tx.objectStore(w.store);
      for (const it of w.items) os.put(it);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getSetting<T>(key: string): Promise<T | undefined> {
  const db = await openDb();
  const rec = await wrap(db.transaction('settings').objectStore('settings').get(key));
  return (rec as { key: string; value: T } | undefined)?.value;
}

export function setSetting(key: string, value: unknown): Promise<void> {
  return putMany([{ store: 'settings', items: [{ key, value }] }]);
}

/** Enregistre une réponse : l'exercice et la révision dans la même transaction. Renvoie l'id de la révision. */
export async function commitAnswer(exercises: unknown[], review: unknown): Promise<number> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['exercises', 'reviews'], 'readwrite');
    for (const e of exercises) tx.objectStore('exercises').put(e);
    const req = tx.objectStore('reviews').add(review);
    tx.oncomplete = () => resolve(req.result as number);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Annule une réponse : restaure l'exercice et supprime la révision. */
export async function revertAnswer(exercises: unknown[], rid: number | undefined): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(['exercises', 'reviews'], 'readwrite');
    for (const e of exercises) tx.objectStore('exercises').put(e);
    if (rid !== undefined) tx.objectStore('reviews').delete(rid);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function deleteKey(store: StoreName, key: IDBValidKey): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

/** Remplace tout le contenu des magasins donnés (restauration), en une seule transaction. */
export async function replaceAll(data: Partial<Record<StoreName, unknown[]>>): Promise<void> {
  const db = await openDb();
  const stores = Object.keys(data) as StoreName[];
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(stores, 'readwrite');
    for (const st of stores) {
      const os = tx.objectStore(st);
      os.clear();
      for (const it of data[st] ?? []) os.put(it);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export function putReview(review: unknown): Promise<void> {
  return putMany([{ store: 'reviews', items: [review] }]);
}
