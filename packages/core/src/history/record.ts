import type { IdFn } from '../editor/commands.js';
import type { Form } from '../format/types.js';
import type { Store, StoredRecord } from '../store/types.js';
import { nextEntry, type NextEntry } from './entry.js';
import { snapshotOf } from './snapshot.js';
import { entriesToDelete } from './retention.js';
import type { HistoryEntry, HistoryKind } from './types.js';

export interface RecordOptions {
  /** ISO time text. */
  now: string;
  ids: IdFn;
  version?: number;
  restoredFrom?: string;
  summary?: string[];
  /**
   * The form as stored before this write. When the form has no history yet (it was made before Part 2) this state is kept
   * as the first entry, so the write can be undone and its words name only the change.
   */
  before?: Form;
}

const PAGE = 1000;
const MAX_PAGES = 20;

async function write(store: Store, formId: string, latest: StoredRecord | undefined, next: NextEntry, ids: IdFn): Promise<HistoryEntry> {
  if (next.closes && latest) await store.replace('history', latest.id, latest.revision, next.closes);
  if (next.action === 'replace' && latest) {
    const done = await store.replace('history', latest.id, latest.revision, next.entry);
    if (done.ok) return next.entry;
    // Someone else changed or removed the open entry meanwhile. The state is kept in an entry of its own.
    const entry = { ...next.entry, id: ids() };
    await store.create('history', { id: entry.id, formId, doc: entry });
    return entry;
  }
  await store.create('history', { id: next.entry.id, formId, doc: next.entry });
  return next.entry;
}

async function prune(store: Store, formId: string): Promise<void> {
  const entries: HistoryEntry[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const got = await store.list('history', cursor === undefined ? { limit: PAGE, formId } : { limit: PAGE, formId, cursor });
    entries.push(...got.items.map((r) => r.doc as HistoryEntry));
    cursor = got.nextCursor;
    if (cursor === undefined) break;
  }
  for (const id of entriesToDelete(entries)) await store.delete('history', id);
}

/** The entry for a form that had no history: its stored state, closed, dated by its last save. */
function baseline(before: Form, formId: string, now: string, ids: IdFn): HistoryEntry {
  const at = before.updatedAt ?? before.createdAt ?? now;
  return { id: ids(), formId, kind: 'edit', startedAt: at, at, summary: ['State before the history began'], closed: true, form: snapshotOf(before) };
}

/**
 * Keeps the state of a form after a write (F-HIS-01): the one function both backends call (D-25).
 * Replaces the open edit entry or makes a new one, closes what must be closed, then removes entries beyond the retention.
 * A failure of the store rejects. The caller keeps the save and counts the failure (F-HIS-01 R5).
 */
export async function recordHistory(store: Store, formId: string, form: Form, kind: HistoryKind, options: RecordOptions): Promise<HistoryEntry> {
  const newest = await store.list('history', { limit: 2, formId });
  const [latest, before] = newest.items;
  let first: HistoryEntry | undefined;
  if (!latest && options.before) {
    first = baseline(options.before, formId, options.now, options.ids);
    await store.create('history', { id: first.id, formId, doc: first });
  }
  const input = { latest: (first ?? latest?.doc) as HistoryEntry | undefined, previous: before?.doc as HistoryEntry | undefined, form, now: options.now, kind, ids: options.ids };
  const next = nextEntry({ ...input, ...(options.version !== undefined && { version: options.version }), ...(options.restoredFrom !== undefined && { restoredFrom: options.restoredFrom }), ...(options.summary !== undefined && { summary: options.summary }) });
  const entry = await write(store, formId, latest, next, options.ids);
  // A replaced entry changes no count, so only a new entry can push the history over the retention.
  if (next.action === 'create' || entry.id !== next.entry.id || first) await prune(store, formId);
  return entry;
}
