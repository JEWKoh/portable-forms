import type { Value } from '../formpage/store';
import { progressKey } from './progress';

const PREFIX = 'pf-draft';

export function draftKey(formId: string, version: number): string {
  return `${PREFIX}:${formId}:${version}`;
}

/** Reads what was kept for this form and version. Anything odd is ignored, never trusted (it is only data). */
export function loadDraft(storage: Storage, formId: string, version: number, questionIds: ReadonlySet<string>): Map<string, Value> {
  const out = new Map<string, Value>();
  let raw: string | null;
  try {
    raw = storage.getItem(draftKey(formId, version));
  } catch {
    return out;
  }
  if (raw === null) return out;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return out;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return out;
  for (const [id, value] of Object.entries(parsed)) {
    if (!questionIds.has(id)) continue;
    if (typeof value === 'string') out.set(id, value);
    else if (Array.isArray(value) && value.every((v): v is string => typeof v === 'string')) out.set(id, value);
    // The parts of an address: only texts are kept, under the names they had.
    else if (typeof value === 'object' && value !== null) out.set(id, Object.fromEntries(Object.entries(value as Record<string, unknown>).filter((entry): entry is [string, string] => typeof entry[1] === 'string')));
  }
  return out;
}

/** Keeps the values. A full or blocked storage is not an error for the person: the page still works. */
export function saveDraft(storage: Storage, formId: string, version: number, values: ReadonlyMap<string, Value>): void {
  try {
    const plain: Record<string, Value> = {};
    for (const [id, value] of values) if (typeof value === 'string' ? value !== '' : Object.keys(value).length > 0) plain[id] = value;
    if (Object.keys(plain).length === 0) storage.removeItem(draftKey(formId, version));
    else storage.setItem(draftKey(formId, version), JSON.stringify(plain));
  } catch {
    // Storage is full or blocked. Typing goes on.
  }
}

const pendingKey = (formId: string, version: number): string => `${draftKey(formId, version)}:pending`;

export interface PendingSend {
  /** The answer id made for this send. */
  id: string;
  /** The values that were sent, as JSON text. The id is reused only for the same values. */
  key: string;
}

/** The answer id of a send that may have reached the server without an answer coming back. Anything odd is ignored. */
export function loadPending(storage: Storage, formId: string, version: number): PendingSend | undefined {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(pendingKey(formId, version)) ?? 'null');
    if (typeof parsed !== 'object' || parsed === null) return undefined;
    const { id, key } = parsed as Record<string, unknown>;
    return typeof id === 'string' && typeof key === 'string' ? { id, key } : undefined;
  } catch {
    return undefined;
  }
}

export function savePending(storage: Storage, formId: string, version: number, pending: PendingSend): void {
  try {
    storage.setItem(pendingKey(formId, version), JSON.stringify(pending));
  } catch {
    // Storage is full or blocked. The id then lives only until the page is closed.
  }
}

/** Removes the values, the pending id and the progress of a Wizard, after the answer was sent. */
export function clearDraft(storage: Storage, formId: string, version: number): void {
  try {
    storage.removeItem(draftKey(formId, version));
    storage.removeItem(pendingKey(formId, version));
    storage.removeItem(progressKey(formId, version));
  } catch {
    // Nothing to do.
  }
}
