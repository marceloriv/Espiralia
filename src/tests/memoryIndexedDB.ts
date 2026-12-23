/** Fallo que simula el doble en `put`: aborto asíncrono por cuota, o excepción síncrona de la petición. */
export interface MemoryIdbFaults {
  put?: 'abort' | 'throw';
}

type RecordVal = Record<string, unknown>;

/** IndexedDB en memoria para jsdom. Como el real, una transacción abortada deshace todo lo que escribió. */
export function createMemoryIndexedDB(faults: MemoryIdbFaults = {}): IDBFactory {
  const dbs = new Map<string, Map<string, Map<string, RecordVal>>>();

  return {
    open(name: string) {
      const isNew = !dbs.has(name);
      if (isNew) dbs.set(name, new Map());
      const stores = dbs.get(name)!;

      const db = {
        createObjectStore(storeName: string) {
          if (!stores.has(storeName)) stores.set(storeName, new Map());
          return { createIndex: () => ({}) };
        },
        transaction(storeName: string) {
          const map = stores.get(storeName)!;
          const snapshot = new Map(map);
          let pending = 0;
          let aborted = false;

          const complete = () => {
            if (pending === 0 && !aborted) tx.oncomplete?.();
          };
          const abort = (error: DOMException | null) => {
            if (aborted) return;
            aborted = true;
            tx.error = error;
            map.clear();
            snapshot.forEach((value, key) => map.set(key, value));
            queueMicrotask(() => tx.onabort?.());
          };
          const makeReq = <T>(compute: () => T) => {
            pending++;
            const req = { result: undefined as T | undefined, error: null, onsuccess: null as null | (() => void), onerror: null };
            queueMicrotask(() => {
              if (aborted) return;
              req.result = compute();
              req.onsuccess?.();
              pending--;
              if (pending === 0) queueMicrotask(complete);
            });
            return req as unknown as IDBRequest<T>;
          };

          const tx = {
            error: null as DOMException | null,
            oncomplete: null as null | (() => void),
            onerror: null as null | (() => void),
            onabort: null as null | (() => void),
            abort: () => abort(null),
            objectStore() {
              queueMicrotask(complete);
              return {
                put(val: RecordVal) {
                  if (faults.put === 'throw') throw new DOMException('dato inválido', 'DataError');
                  return makeReq(() => {
                    if (faults.put === 'abort') abort(new DOMException('lleno', 'QuotaExceededError'));
                    else map.set(String(val.id), val);
                    return val.id;
                  });
                },
                get: (id: string) => makeReq(() => map.get(id)),
                delete: (id: string) =>
                  makeReq(() => {
                    map.delete(id);
                  }),
                index: (field: string) => ({
                  getAll: (val: string) => makeReq(() => Array.from(map.values()).filter(r => r[field] === val)),
                }),
              };
            },
          };
          return tx;
        },
      };

      const openReq = {
        result: db,
        error: null,
        onupgradeneeded: null as null | (() => void),
        onsuccess: null as null | (() => void),
        onerror: null as null | (() => void),
      };
      queueMicrotask(() => {
        if (isNew) openReq.onupgradeneeded?.();
        openReq.onsuccess?.();
      });
      return openReq as unknown as IDBOpenDBRequest;
    },
  } as unknown as IDBFactory;
}
