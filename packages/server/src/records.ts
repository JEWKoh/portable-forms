import { ID_PATTERN, parseForm, type Form, type Store, type StoredRecord, type Version } from '@portable-forms/core';
import { fromCore, HttpProblem } from './problem.js';

export type Doc = Record<string, unknown>;

export function isRecord(value: unknown): value is Doc {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** An id in a path. One that cannot be an id has no record, so it is not found and no store is called. */
export function idParam(value: unknown, what: string): string {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) throw new HttpProblem('E_NOT_FOUND', `There is no such ${what}.`);
  return value;
}

export const versionId = (formId: string, version: number): string => `${formId}:${version}`;

/** A stored form, converted to the current format and checked. A newer format gives E_FORMAT_TOO_NEW. */
export function readForm(record: StoredRecord): Form {
  const parsed = parseForm(record.doc);
  if (!parsed.ok) throw fromCore(parsed.code, parsed.problems);
  return { ...parsed.value, revision: record.revision, createdAt: parsed.value.createdAt ?? record.createdAt };
}

export async function requireForm(store: Store, formId: string): Promise<StoredRecord> {
  const record = await store.get('forms', formId);
  if (!record) throw new HttpProblem('E_NOT_FOUND', 'There is no such form.');
  return record;
}

/** The revision of an If-Match header: a quoted number. Missing gives E_PRECONDITION_REQUIRED. */
export function expectedRevision(header: unknown): number {
  if (header === undefined) throw new HttpProblem('E_PRECONDITION_REQUIRED', 'Send the revision you based the change on in If-Match.');
  if (typeof header !== 'string' || !/^"\d{1,9}"$/.test(header)) throw new HttpProblem('E_BAD_REQUEST', 'If-Match must be a quoted number such as "3".');
  return Number(header.slice(1, -1));
}

/** Keys in the same order everywhere, so two documents with the same content give the same text. */
function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable(value[k])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function sameContent(a: unknown, b: unknown): boolean {
  return stable(a) === stable(b);
}

/** The part of a form the client owns. The server owns revision, status, published version and times. */
export function clientContent(form: Form | Doc): Doc {
  const rest: Doc = { ...form };
  for (const key of ['revision', 'status', 'publishedVersion', 'frozenNames', 'createdAt', 'updatedAt']) delete rest[key];
  return rest;
}

/** Deletes every record of a collection that belongs to one form. */
/** Removes every record of the form in one collection and returns how many there were. */
export async function deleteAllOfForm(store: Store, collection: 'answers' | 'versions', formId: string): Promise<number> {
  let removed = 0;
  for (;;) {
    const page = await store.list(collection, { limit: 500, formId });
    if (page.items.length === 0) return removed;
    for (const item of page.items) {
      await store.delete(collection, item.id);
      removed += 1;
    }
  }
}

/** The form of every published version up to the given number. */
export async function publishedForms(store: Store, formId: string, latest: number): Promise<Form[]> {
  const forms: Form[] = [];
  for (let number = 1; number <= latest; number += 1) {
    const record = await store.get('versions', versionId(formId, number));
    if (record) forms.push((record.doc as Version).form);
  }
  return forms;
}

export async function countAnswers(store: Store, formId: string): Promise<number> {
  let count = 0;
  let cursor: string | undefined;
  do {
    const page = await store.list('answers', cursor === undefined ? { limit: 1000, formId } : { limit: 1000, formId, cursor });
    count += page.items.length;
    cursor = page.nextCursor;
  } while (cursor !== undefined);
  return count;
}

export interface PageQuery {
  limit: number;
  cursor?: string;
}

/** `limit` 1 to 100 (default 25) and `cursor` up to 200 characters. Anything else is E_BAD_REQUEST. */
export function pageQuery(query: unknown): PageQuery {
  const q = isRecord(query) ? query : {};
  const bad = (message: string): HttpProblem => new HttpProblem('E_BAD_REQUEST', message);
  let limit = 25;
  if (q['limit'] !== undefined) {
    const raw = q['limit'];
    if (typeof raw !== 'string' || !/^\d{1,3}$/.test(raw) || Number(raw) < 1 || Number(raw) > 100) throw bad('The limit must be a whole number from 1 to 100.');
    limit = Number(raw);
  }
  const out: PageQuery = { limit };
  if (q['cursor'] !== undefined) {
    const raw = q['cursor'];
    if (typeof raw !== 'string' || raw.length === 0 || raw.length > 200) throw bad('The cursor is not valid.');
    out.cursor = raw;
  }
  return out;
}
