// Minimal IndexedDB wrapper. Falls back to memory when IndexedDB is unavailable (private mode, tests).

export type StoreName = "projects" | "library" | "sizing_runs" | "audit_events" | "backups";
const STORES: StoreName[] = ["projects", "library", "sizing_runs", "audit_events", "backups"];
const DB_NAME = "pathitz";
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;
const memory = new Map<StoreName, Map<string, unknown>>(STORES.map((s) => [s, new Map()]));

function open(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === "undefined") return resolve(null);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function tx<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return open().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        if (!db) return reject(new Error("no-idb"));
        const t = db.transaction(store, mode);
        const req = fn(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export async function dbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  try {
    return await tx<T>(store, "readonly", (s) => s.get(key));
  } catch {
    return memory.get(store)!.get(key) as T | undefined;
  }
}

export async function dbPut(store: StoreName, key: string, value: unknown): Promise<void> {
  try {
    await tx(store, "readwrite", (s) => s.put(value, key));
  } catch {
    memory.get(store)!.set(key, value);
  }
}

export async function dbDelete(store: StoreName, key: string): Promise<void> {
  try {
    await tx(store, "readwrite", (s) => s.delete(key));
  } catch {
    memory.get(store)!.delete(key);
  }
}

export async function dbAll<T>(store: StoreName): Promise<T[]> {
  try {
    return await tx<T[]>(store, "readonly", (s) => s.getAll() as IDBRequest<T[]>);
  } catch {
    return [...memory.get(store)!.values()] as T[];
  }
}
