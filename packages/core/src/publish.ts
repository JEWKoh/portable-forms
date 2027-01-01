import { fail, failWith, ok, type Problem, type Result } from './errors.js';
import { findProblems } from './conditions.js';
import { checkForm } from './format/validate.js';
import { getQuestion, orderedQuestionIds } from './format/access.js';
import type { Form, FrozenName, Version } from './format/types.js';
import { jsonSchemaFor } from './answer.js';

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

/** The names kept so far plus those of every question and option of the form now. What was frozen is never changed. */
function freezeNames(form: Form): Record<string, FrozenName> {
  const frozen = clone(form.frozenNames ?? {});
  for (const id of orderedQuestionIds(form)) {
    const q = getQuestion(form, id);
    if (!q) continue;
    const entry: FrozenName = frozen[id] ?? { dataName: q.dataName };
    if (q.options) {
      const options = { ...entry.options };
      for (const o of q.options) options[o.id] ??= o.value;
      entry.options = options;
    }
    frozen[id] = entry;
  }
  return frozen;
}

/**
 * Publishing freezes a version (D-08): an immutable copy of the form with its number and its answer schema.
 * Refused while the form breaks a rule or a condition is broken. The same function runs on the server and on the device.
 * `now` is an ISO time text, given by the caller so the core does no clock reading.
 */
export function publishForm(form: Form, now: string): Result<{ form: Form; version: Version }> {
  const checked = checkForm(form);
  if (!checked.ok) return checked;
  const problems = findProblems(form);
  if (problems.length > 0) return failWith('E_VALIDATION', problems);
  const number = (form.publishedVersion ?? 0) + 1;
  const live: Form = { ...clone(form), status: 'published', publishedVersion: number, frozenNames: freezeNames(form) };
  // The names belong to the store and to the live form, not to the frozen copy (D-21).
  const frozen = clone(live);
  delete frozen.frozenNames;
  return ok({
    form: live,
    version: { formId: form.id, version: number, publishedAt: now, form: frozen, answerSchema: jsonSchemaFor(frozen) },
  });
}

/** Closing needs a published form. */
export function closeForm(form: Form): Result<Form> {
  if (form.status !== 'published') return fail('E_FORM_NOT_PUBLISHED', '', 'status', 'Only a published form can be closed.');
  return ok({ ...form, status: 'closed' });
}

/**
 * The data name of a question of a published version never changes (D-08). Lists every question that is in both forms
 * with a different data name. A question that is gone, or new, is not a problem.
 */
export function frozenNameProblems(published: Form, sent: Form): Problem[] {
  const problems: Problem[] = [];
  for (const [id, item] of Object.entries(published.items)) {
    const next = sent.items[id];
    if (item.kind !== 'question' || next?.kind !== 'question' || next.dataName === item.dataName) continue;
    problems.push({ path: `items.${id}.dataName`, rule: 'frozen', message: 'The data name of a published question cannot change.' });
  }
  return problems;
}

/** The same check against every published version of a form, so a question removed and re-added cannot get a new name. */
export function frozenNameProblemsOf(published: readonly Form[], sent: Form): Problem[] {
  const seen = new Set<string>();
  const problems: Problem[] = [];
  for (const form of published) {
    for (const problem of frozenNameProblems(form, sent)) {
      if (seen.has(problem.path)) continue;
      seen.add(problem.path);
      problems.push(problem);
    }
  }
  return problems;
}
