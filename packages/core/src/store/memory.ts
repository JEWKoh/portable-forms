import { CoreError } from '../errors.js';
import type { Collection, CreateInput, ListOptions, Page, ReplaceResult, Store, StoredRecord } from './types.js';

interface Entry {
  seq: number;
  record: StoredRecord;
}

const MAX_LIMIT = 1000;

function copy<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function bad(message: string): CoreError {
  return new CoreError('E_BAD_REQUEST', [{ path: 'cursor', rule: 'list', message }]);
}

/** Cursor = "<seq>:<id>". Order is by creation sequence, newest first, so it is stable while records come and go. */
function parseCursor(cursor: string): number {
  const match = /^(\d+):/.exec(cursor);
  if (!match?.[1]) throw bad('The cursor is not valid.');
  return Number(match[1]);
}

/** Runs a step now and gives its result as a promise. A throw becomes a rejection, like in a real store. */
function run<T>(step: () => T): Promise<T> {
  try {
    return Promise.resolve(step());
  } catch (error) {
    return Promise.reject(error instanceof Error ? error : new Error('store failed'));
  }
}

/**
 * A store in memory, for tests, for device mode before IndexedDB, and as the reference of the contract.
 * Each call works on plain data and finishes before the next starts, so replace and create are atomic.
 */
export function createMemoryStore(options: { now?: () => Date } = {}): Store {
  const now = options.now ?? ((): Date => new Date());
  const data: Record<Collection, Map<string, Entry>> = { forms: new Map(), versions: new Map(), answers: new Map(), history: new Map() };
  let seq = 0;

  return {
    get: (collection, id) =>
      run(() => {
        const entry = data[collection].get(id);
        return entry ? copy(entry.record) : undefined;
      }),

    create: (collection, input: CreateInput) =>
      run(() => {
        const map = data[collection];
        const existing = map.get(input.id);
        if (existing) return { created: false, record: copy(existing.record) };
        const record: StoredRecord = { id: input.id, revision: 1, doc: copy(input.doc), createdAt: now().toISOString() };
        if (input.formId !== undefined) record.formId = input.formId;
        map.set(input.id, { seq: ++seq, record });
        return { created: true, record: copy(record) };
      }),

    replace: (collection, id, expectedRevision, doc) =>
      run((): ReplaceResult => {
        const entry = data[collection].get(id);
        if (!entry) return { ok: false, reason: 'not-found' };
        if (entry.record.revision !== expectedRevision) return { ok: false, reason: 'conflict' };
        entry.record = { ...entry.record, revision: entry.record.revision + 1, doc: copy(doc) };
        return { ok: true, record: copy(entry.record) };
      }),

    delete: (collection, id) => run(() => data[collection].delete(id)),

    list: (collection, { limit, cursor, formId }: ListOptions) =>
      run((): Page => {
        if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw bad(`The limit must be a whole number from 1 to ${MAX_LIMIT}.`);
        const before = cursor === undefined ? Infinity : parseCursor(cursor);
        const entries = [...data[collection].values()]
          .filter((e) => e.seq < before && (formId === undefined || e.record.formId === formId))
          .sort((a, b) => b.seq - a.seq);
        const items = entries.slice(0, limit);
        const last = items[items.length - 1];
        const page: Page = { items: items.map((e) => copy(e.record)) };
        if (entries.length > limit && last) page.nextCursor = `${last.seq}:${last.record.id}`;
        return page;
      }),
  };
}
