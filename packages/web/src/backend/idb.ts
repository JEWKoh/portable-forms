import { CoreError, type Collection, type CreateInput, type ListOptions, type Page, type ReplaceResult, type Store, type StoredRecord } from '@portable-forms/core';

const DB_NAME = 'portable-forms';
/** 2 adds the history store. An existing database keeps its three stores and gets the new one. */
const DB_VERSION = 2;
const MAX_LIMIT = 1000;
/** The same names as the server tables and collections. */
const STORES: Record<Collection, string> = { forms: 'pf_forms', versions: 'pf_versions', answers: 'pf_answers', history: 'pf_history' };

/** What is kept: the record and a number that grows with each creation, which orders the list. */
interface Row extends StoredRecord {
  seq: number;
}

function request<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error('The browser storage failed.'));
  });
}

function finished(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('The browser storage failed.'));
    tx.onabort = () => reject(tx.error ?? new Error('The browser storage was stopped.'));
  });
}

function bad(message: string): CoreError {
  return new CoreError('E_BAD_REQUEST', [{ path: 'cursor', rule: 'list', message }]);
}

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function record(row: Row): StoredRecord {
  const out: StoredRecord = { id: row.id, revision: row.revision, doc: row.doc, createdAt: row.createdAt };
  if (row.formId !== undefined) out.formId = row.formId;
  return out;
}

/** Cursor = "<seq>:<id>", the same shape as the memory store. Order is by creation sequence, newest first. */
function parseCursor(cursor: string): number {
  const match = /^(\d+):/.exec(cursor);
  if (!match?.[1]) throw bad('The cursor is not valid.');
  return Number(match[1]);
}

function open(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const opening = factory.open(name, DB_VERSION);
    opening.onupgradeneeded = () => {
      const db = opening.result;
      for (const store of Object.values(STORES)) {
        if (db.objectStoreNames.contains(store)) continue;
        const made = db.createObjectStore(store, { keyPath: 'id' });
        made.createIndex('seq', 'seq', { unique: true });
        // Records without a form id are not in this index, which is right: they belong to no form.
        made.createIndex('formSeq', ['formId', 'seq'], { unique: true });
      }
    };
    opening.onsuccess = () => resolve(opening.result);
    opening.onerror = () => reject(opening.error ?? new Error('The browser storage could not be opened.'));
    opening.onblocked = () => reject(new Error('The browser storage is in use by another tab.'));
  });
}

/**
 * The store of device mode (D-18): IndexedDB used directly, one object store per collection, no package.
 * Each call is one transaction, so create and replace are atomic even with two tabs open.
 */
export async function openIdbStore(factory: IDBFactory = indexedDB, name: string = DB_NAME): Promise<Store> {
  const db = await open(factory, name);

  return {
    async get(collection: Collection, id: string) {
      const tx = db.transaction(STORES[collection], 'readonly');
      const row = (await request(tx.objectStore(STORES[collection]).get(id))) as Row | undefined;
      return row ? record(row) : undefined;
    },

    async create(collection: Collection, input: CreateInput) {
      const tx = db.transaction(STORES[collection], 'readwrite');
      const objects = tx.objectStore(STORES[collection]);
      const existing = (await request(objects.get(input.id))) as Row | undefined;
      if (existing) return { created: false, record: record(existing) };
      const last = await request(objects.index('seq').openKeyCursor(null, 'prev'));
      const seq = typeof last?.key === 'number' ? last.key + 1 : 1;
      const row: Row = { id: input.id, revision: 1, doc: copy(input.doc), createdAt: new Date().toISOString(), seq };
      if (input.formId !== undefined) row.formId = input.formId;
      await request(objects.add(row));
      await finished(tx);
      return { created: true, record: record(row) };
    },

    async replace(collection: Collection, id: string, expectedRevision: number, doc: unknown): Promise<ReplaceResult> {
      const tx = db.transaction(STORES[collection], 'readwrite');
      const objects = tx.objectStore(STORES[collection]);
      const row = (await request(objects.get(id))) as Row | undefined;
      if (!row) return { ok: false, reason: 'not-found' };
      if (row.revision !== expectedRevision) return { ok: false, reason: 'conflict' };
      const next: Row = { ...row, revision: row.revision + 1, doc: copy(doc) };
      await request(objects.put(next));
      await finished(tx);
      return { ok: true, record: record(next) };
    },

    async delete(collection: Collection, id: string) {
      const tx = db.transaction(STORES[collection], 'readwrite');
      const objects = tx.objectStore(STORES[collection]);
      const existing = await request(objects.getKey(id));
      if (existing === undefined) return false;
      await request(objects.delete(id));
      await finished(tx);
      return true;
    },

    async list(collection: Collection, { limit, cursor, formId }: ListOptions): Promise<Page> {
      if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw bad(`The limit must be a whole number from 1 to ${MAX_LIMIT}.`);
      const before = cursor === undefined ? Number.MAX_SAFE_INTEGER : parseCursor(cursor);
      const tx = db.transaction(STORES[collection], 'readonly');
      const objects = tx.objectStore(STORES[collection]);
      const range =
        formId === undefined ? IDBKeyRange.upperBound(before, true) : IDBKeyRange.bound([formId, 0], [formId, before], false, true);
      const source = formId === undefined ? objects.index('seq') : objects.index('formSeq');
      const rows: Row[] = [];
      await new Promise<void>((resolve, reject) => {
        const opening = source.openCursor(range, 'prev');
        opening.onerror = () => reject(opening.error ?? new Error('The browser storage failed.'));
        opening.onsuccess = () => {
          const at = opening.result;
          if (!at || rows.length > limit) return resolve();
          rows.push(at.value as Row);
          at.continue();
        };
      });
      const items = rows.slice(0, limit);
      const last = items[items.length - 1];
      const page: Page = { items: items.map(record) };
      if (rows.length > limit && last) page.nextCursor = `${last.seq}:${last.id}`;
      return page;
    },
  };
}
