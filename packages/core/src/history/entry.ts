import type { IdFn } from '../editor/commands.js';
import type { Form } from '../format/types.js';
import { describeChanges } from './describe.js';
import { snapshotOf } from './snapshot.js';
import { COALESCE_MS, type HistoryEntry, type HistoryKind } from './types.js';

export interface NextEntryInput {
  /** The newest entry of the form. */
  latest?: HistoryEntry | undefined;
  /** The entry before `latest`. The words of a replaced entry are made against it. */
  previous?: HistoryEntry | undefined;
  form: Form;
  /** ISO time text. The core reads no clock. */
  now: string;
  kind: HistoryKind;
  ids: IdFn;
  version?: number;
  restoredFrom?: string;
  /** Words for the kinds that do not compare (copy, import). */
  summary?: string[];
}

export interface NextEntry {
  action: 'create' | 'replace';
  entry: HistoryEntry;
  /** The open edit entry, now closed, when this entry ends it. */
  closes?: HistoryEntry;
}

const DEFAULT_WORDS: Record<Exclude<HistoryKind, 'edit' | 'publish'>, string> = {
  create: 'Form created',
  copy: 'Copied from another form',
  import: 'Imported from a file',
  restore: 'Restored an older state',
};

function wordsFor(input: NextEntryInput, against: Form | undefined): string[] {
  if (input.summary) return input.summary;
  if (input.kind === 'publish') return [`Published version ${input.version ?? 0}`];
  if (input.kind !== 'edit') return [DEFAULT_WORDS[input.kind]];
  const words = describeChanges(against, input.form);
  return words.length > 0 ? words : ['No changes'];
}

function takesChanges(latest: HistoryEntry | undefined, input: NextEntryInput): boolean {
  if (input.kind !== 'edit' || latest?.kind !== 'edit' || latest.closed) return false;
  return Date.parse(input.now) - Date.parse(latest.at) < COALESCE_MS;
}

/**
 * Decides what one save does to the history (D-25): replace the open edit entry when the last change is under 10 minutes old,
 * otherwise make a new entry. Any other kind of entry closes an open edit.
 */
export function nextEntry(input: NextEntryInput): NextEntry {
  const { latest, form, now, kind } = input;
  const open = takesChanges(latest, input) ? latest : undefined;
  const entry: HistoryEntry = {
    id: open ? open.id : input.ids(),
    formId: form.id,
    kind,
    startedAt: open ? open.startedAt : now,
    at: now,
    summary: wordsFor(input, open ? input.previous?.form : latest?.form),
    closed: kind !== 'edit',
    form: snapshotOf(form),
  };
  if (input.version !== undefined) entry.version = input.version;
  if (input.restoredFrom !== undefined) entry.restoredFrom = input.restoredFrom;
  const result: NextEntry = { action: open ? 'replace' : 'create', entry };
  if (kind !== 'edit' && latest?.kind === 'edit' && !latest.closed) result.closes = { ...latest, closed: true };
  return result;
}
