import { assertCleanText, CoreError, type Collection, type ListOptions } from '@portable-forms/core';

export const MAX_LIMIT = 1000;

const bad = (message: string): CoreError => new CoreError('E_BAD_REQUEST', [{ path: 'cursor', rule: 'list', message }]);

/** The same checks as the memory store, so every store refuses the same input. */
export function checkList(options: ListOptions): { limit: number; seq?: number; id?: string } {
  const { limit, cursor } = options;
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw bad(`The limit must be a whole number from 1 to ${MAX_LIMIT}.`);
  if (cursor === undefined) return { limit };
  const match = /^(\d{1,17}):([\s\S]*)$/.exec(cursor);
  if (!match?.[1]) throw bad('The cursor is not valid.');
  return { limit, seq: Number(match[1]), id: match[2] ?? '' };
}

/** A string that reaches a database as an id: a real string, with no NUL and no lone surrogate. */
export function checkId(id: unknown): string {
  if (typeof id !== 'string') throw new CoreError('E_BAD_REQUEST', [{ path: 'id', rule: 'type', message: 'An id must be text.' }]);
  assertCleanText(id);
  return id;
}

export const COLLECTIONS: readonly Collection[] = ['forms', 'versions', 'answers', 'history'];

export function checkCollection(collection: unknown): Collection {
  if (!COLLECTIONS.includes(collection as Collection)) throw new Error('Unknown collection.');
  return collection as Collection;
}
