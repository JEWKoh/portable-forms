import type { Value } from './store';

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
  }
  return out;
}

/** Keeps the values. A full or blocked storage is not an error for the person: the page still works. */
export function saveDraft(storage: Storage, formId: string, version: number, values: ReadonlyMap<string, Value>): void {
  try {
    const plain: Record<string, Value> = {};
    for (const [id, value] of values) if (typeof value === 'string' ? value !== '' : value.length > 0) plain[id] = value;
    if (Object.keys(plain).length === 0) storage.removeItem(draftKey(formId, version));
    else storage.setItem(draftKey(formId, version), JSON.stringify(plain));
  } catch {
    // Storage is full or blocked. Typing goes on.
  }
}

export function clearDraft(storage: Storage, formId: string, version: number): void {
  try {
    storage.removeItem(draftKey(formId, version));
  } catch {
    // Nothing to do.
  }
}
