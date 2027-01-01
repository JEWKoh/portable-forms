import { getQuestion, orderedQuestionIds, type Answers, type Form } from '@portable-forms/core';
import type { Value } from './store';

/** Values by data name to values by question id, for the answer store. A name that no question has is left out. */
export function namesToIds(form: Form, values: Answers): Map<string, Value> {
  const out = new Map<string, Value>();
  for (const id of orderedQuestionIds(form)) {
    const q = getQuestion(form, id);
    if (q && Object.hasOwn(values, q.dataName)) out.set(id, values[q.dataName] as Value);
  }
  return out;
}

/** Values by question id to values by data name, empty ones left out. Hidden questions are kept. */
export function idsToNames(form: Form, values: ReadonlyMap<string, Value>): Answers {
  const out: Answers = {};
  for (const id of orderedQuestionIds(form)) {
    const q = getQuestion(form, id);
    const value = values.get(id);
    if (q && value !== undefined && (typeof value === 'string' ? value !== '' : value.some((v) => v !== ''))) out[q.dataName] = value;
  }
  return out;
}
