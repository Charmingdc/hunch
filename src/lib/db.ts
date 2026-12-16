/* Minimal IndexedDB wrapper for Hunch: conversations, discoveries, saved items. */
import type { ChatMessage, Discovery } from "../types";

const DB_NAME = "hunch";
const DB_VERSION = 1;
const STORES = ["messages", "discoveries", "meta"] as const;

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const name of STORES) {
        if (!db.objectStoreNames.contains(name)) {
          const store = db.createObjectStore(name, { keyPath: "id" });
          if (name === "messages") store.createIndex("at", "at");
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function tx<T>(store: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const t = db.transaction(store, mode);
        const req = run(t.objectStore(store));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      })
  );
}

export async function getAllMessages(): Promise<ChatMessage[]> {
  const rows = await tx<ChatMessage[]>("messages", "readonly", (s) => s.getAll());
  return rows.sort((a, b) => a.at.localeCompare(b.at));
}

export function putMessage(msg: ChatMessage): Promise<IDBValidKey> {
  return tx("messages", "readwrite", (s) => s.put(msg));
}

export function deleteAllMessages(): Promise<undefined> {
  return tx("messages", "readwrite", (s) => s.clear());
}

export async function getAllDiscoveries(): Promise<Discovery[]> {
  const rows = await tx<Discovery[]>("discoveries", "readonly", (s) => s.getAll());
  return rows.sort((a, b) => b.score - a.score);
}

export function putDiscoveries(items: Discovery[]): Promise<void> {
  if (!items.length) return Promise.resolve();
  return openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const t = db.transaction("discoveries", "readwrite");
        const store = t.objectStore("discoveries");
        for (const d of items) store.put(d);
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      })
  );
}

export function deleteDiscovery(id: string): Promise<undefined> {
  return tx("discoveries", "readwrite", (s) => s.delete(id));
}

/** Replace the cached findings with a fresh, exact list (no stale leftovers). */
export function replaceDiscoveries(items: Discovery[]): Promise<void> {
  return openDb().then(
    (db) =>
      new Promise<void>((resolve, reject) => {
        const t = db.transaction("discoveries", "readwrite");
        const store = t.objectStore("discoveries");
        store.clear();
        for (const d of items) store.put(d);
        t.oncomplete = () => resolve();
        t.onerror = () => reject(t.error);
      })
  );
}

export function putMeta(key: string, value: unknown): Promise<IDBValidKey> {
  return tx("meta", "readwrite", (s) => s.put({ id: key, value }));
}

export async function getMeta<T>(key: string): Promise<T | null> {
  const row = await tx<{ id: string; value: T } | undefined>("meta", "readonly", (s) => s.get(key));
  return row ? row.value : null;
}

export async function clearAllLocalData(): Promise<void> {
  const db = await openDb();
  await Promise.all(
    STORES.map(
      (name) =>
        new Promise<void>((resolve, reject) => {
          const t = db.transaction(name, "readwrite");
          t.objectStore(name).clear();
          t.oncomplete = () => resolve();
          t.onerror = () => reject(t.error);
        })
    )
  );
}

export async function exportAllLocalData(): Promise<{ prefs: unknown; messages: ChatMessage[]; discoveries: Discovery[] }> {
  return {
    prefs: JSON.parse(localStorage.getItem("hunch.prefs.v1") || "null"),
    messages: await getAllMessages(),
    discoveries: await getAllDiscoveries(),
  };
}
