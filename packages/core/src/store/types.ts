/** The smallest database interface (D-05, F-STO-03). Memory, browser storage, PostgreSQL and MongoDB all follow it. */

export type Collection = 'forms' | 'versions' | 'answers' | 'history';

/** One record: a JSON document and the few fields a store needs to order and check it. */
export interface StoredRecord<D = unknown> {
  id: string;
  /** The form a version or an answer belongs to. */
  formId?: string;
  /** Starts at 1. Rises by one with each replace. */
  revision: number;
  doc: D;
  /** ISO time text. */
  createdAt: string;
}

export interface CreateInput {
  id: string;
  formId?: string;
  doc: unknown;
}

export type ReplaceResult = { ok: true; record: StoredRecord } | { ok: false; reason: 'not-found' | 'conflict' };

export interface ListOptions {
  /** 1 to 1000. */
  limit: number;
  /** The nextCursor of the page before. Opaque. */
  cursor?: string;
  formId?: string;
}

export interface Page {
  items: StoredRecord[];
  /** Present when more records follow. */
  nextCursor?: string;
}

export interface Store {
  get(collection: Collection, id: string): Promise<StoredRecord | undefined>;
  /** Stores the record unless the id exists. `created` is false then, and the record is the one already there. */
  create(collection: Collection, input: CreateInput): Promise<{ created: boolean; record: StoredRecord }>;
  /** Replaces the document only if the stored revision equals `expectedRevision`. */
  replace(collection: Collection, id: string, expectedRevision: number, doc: unknown): Promise<ReplaceResult>;
  /** True if a record was removed. */
  delete(collection: Collection, id: string): Promise<boolean>;
  /** Newest created first. Bad limit or cursor: rejects with a CoreError E_BAD_REQUEST. */
  list(collection: Collection, options: ListOptions): Promise<Page>;
}
