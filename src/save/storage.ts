import type { Store } from './save';

const PREFIX = 'deep-empire:';

/** IndexedDB with a localStorage fallback and an in-memory last resort (private windows). */
export function browserStore(): Store {
  const memory = new Map<string, string>();
  let db: Promise<IDBDatabase> | null = null;
  const open = () => db ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('deep-empire', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('saves');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    setTimeout(() => reject(new Error('storage timeout')), 3000);
  });
  const run = async <T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
    const handle = await open();
    return new Promise<T>((resolve, reject) => {
      const tx = handle.transaction('saves', mode);
      const req = op(tx.objectStore('saves'));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = tx.onabort = () => reject(tx.error);
    });
  };
  return {
    async get(key) {
      try { const v = await run('readonly', (s) => s.get(key)); if (typeof v === 'string') return v; } catch { /* fall through */ }
      try { const v = localStorage.getItem(PREFIX + key); if (v) return v; } catch { /* storage blocked */ }
      return memory.get(key) ?? null;
    },
    async set(key, value) {
      try {
        await run('readwrite', (s) => s.put(value, key));
        try { localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
        return;
      } catch { /* fall through */ }
      try { localStorage.setItem(PREFIX + key, value); return; } catch { /* quota or blocked */ }
      memory.set(key, value);
      throw new Error('This browser blocked storage. The save will be lost when the page closes.');
    },
    async remove(key) {
      try { await run('readwrite', (s) => s.delete(key)); } catch { /* ignore */ }
      try { localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
      memory.delete(key);
    },
  };
}
