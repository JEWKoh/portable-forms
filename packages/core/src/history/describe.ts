import type { Form } from '../format/types.js';
import { diffForms, type ItemRef } from './diff.js';

function count(list: ItemRef[], kind: ItemRef['kind'], word: string): string[] {
  const n = list.filter((x) => x.kind === kind).length;
  if (n === 0) return [];
  return [`${n} ${kind}${n === 1 ? '' : 's'} ${word}`];
}

/**
 * The words of an entry: what was added, removed, moved and changed, then the settings (F-HIS-01 R2).
 * The order is fixed. With nothing different the list is empty.
 */
export function describeChanges(before: Form | undefined, after: Form): string[] {
  const diff = diffForms(before, after);
  return [
    ...count(diff.added, 'question', 'added'),
    ...count(diff.added, 'section', 'added'),
    ...count(diff.removed, 'question', 'removed'),
    ...count(diff.removed, 'section', 'removed'),
    ...(diff.moved.length > 0 ? [`${diff.moved.length} moved`] : []),
    ...(diff.changed.length > 0 ? [`${diff.changed.length} changed`] : []),
    ...diff.settings.map((name) => `${name} changed`),
  ];
}
