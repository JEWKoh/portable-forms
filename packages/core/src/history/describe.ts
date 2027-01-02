import type { Form } from '../format/types.js';
import { getQuestion } from '../format/access.js';
import { DEFAULT_COUNTRY, countryName } from '../inputs/countries.js';
import { diffForms, type ItemChange, type ItemRef } from './diff.js';

function count(list: ItemRef[], kind: ItemRef['kind'], word: string): string[] {
  const n = list.filter((x) => x.kind === kind).length;
  if (n === 0) return [];
  return [`${n} ${kind}${n === 1 ? '' : 's'} ${word}`];
}

function limitWords(changed: ItemChange[]): string[] {
  const limited = changed.filter((c) => c.fields.includes('limits'));
  if (limited.length === 0) return [];
  const [only] = limited;
  return [limited.length === 1 && only ? `Limits of "${only.label}" changed` : `Limits of ${limited.length} questions changed`];
}

/** `Start country of "Mobile" changed from Singapore to Malaysia.` for a phone and for an address (UIUX.md). */
function placeWords(before: Form | undefined, after: Form, changed: ItemChange[]): string[] {
  const out: string[] = [];
  for (const c of changed) {
    const was = before === undefined ? undefined : getQuestion(before, c.id);
    const now = getQuestion(after, c.id);
    if (!was || !now) continue;
    if (c.fields.includes('start country')) out.push(`Start country of "${c.label}" changed from ${countryName(was.country ?? DEFAULT_COUNTRY)} to ${countryName(now.country ?? DEFAULT_COUNTRY)}.`);
  }
  return out;
}

/**
 * The words of an entry: what was added, removed, moved and changed, then the settings (F-HIS-01 R2).
 * The order is fixed. With nothing different the list is empty.
 */
export function describeChanges(before: Form | undefined, after: Form): string[] {
  const diff = diffForms(before, after);
  return [
    ...count(diff.added, 'question', 'added'),
    ...count(diff.added, 'information text', 'added'),
    ...count(diff.added, 'section', 'added'),
    ...count(diff.added, 'page', 'added'),
    ...count(diff.added, 'stage', 'added'),
    ...count(diff.removed, 'question', 'removed'),
    ...count(diff.removed, 'information text', 'removed'),
    ...count(diff.removed, 'section', 'removed'),
    ...count(diff.removed, 'page', 'removed'),
    ...count(diff.removed, 'stage', 'removed'),
    ...(diff.moved.length > 0 ? [`${diff.moved.length} moved`] : []),
    ...(diff.changed.length > 0 ? [`${diff.changed.length} changed`] : []),
    ...limitWords(diff.changed),
    ...placeWords(before, after, diff.changed),
    ...diff.settings.map((name) => `${name} changed`),
  ];
}
