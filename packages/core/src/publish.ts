import { fail, failWith, ok, type Result } from './errors.js';
import { findProblems } from './conditions.js';
import { checkForm } from './format/validate.js';
import { getQuestion, orderedQuestionIds } from './format/access.js';
import type { Problem } from './errors.js';
import { isUnnamedOption, MIN_OPTIONS, UNNAMED_QUESTION, type Form, type FrozenName, type Question, type Version } from './format/types.js';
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
    // An own key only: an id such as `toString` must not find a function of Object.prototype.
    const entry: FrozenName = (Object.hasOwn(frozen, id) ? frozen[id] : undefined) ?? { dataName: q.dataName };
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
  const problems = [...findProblems(form), ...unfinished(form)];
  if (problems.length > 0) return failWith('E_VALIDATION', problems);
  const number = (form.publishedVersion ?? 0) + 1;
  const live: Form = { ...clone(form), status: 'published', publishedVersion: number, frozenNames: freezeNames(form) };
  // The names belong to the store and to the live form, not to the frozen copy (D-21).
  const frozen = clone(live);
  delete frozen.frozenNames;
  // The closing date and the response limit are settings of the live form. They change without publishing again (D-32).
  delete frozen.closesAt;
  delete frozen.maxAnswers;
  return ok({
    form: live,
    version: { formId: form.id, version: number, publishedAt: now, form: frozen, answerSchema: jsonSchemaFor(frozen) },
  });
}

export interface UnfinishedField {
  /** `label`, `option:<option id>` or `options` (fewer than two options). */
  field: string;
  rule: 'unnamed' | 'options-few' | 'options-unnamed';
  message: string;
}

/**
 * What is not filled in yet in one question, field by field, with the sentence for the field (F-QST-09). A question without a
 * text would freeze its data name as untitled_question (D-04). A choice needs two options with a text. The draft may have it.
 */
export function unfinishedFields(question: Question): UnfinishedField[] {
  const found: UnfinishedField[] = [];
  if (question.label === UNNAMED_QUESTION) found.push({ field: 'label', rule: 'unnamed', message: 'Give this question a text before you publish.' });
  const options = question.options;
  if (options) {
    if (options.length < MIN_OPTIONS) {
      found.push({ field: 'options', rule: 'options-few', message: `Add at least ${MIN_OPTIONS} options.` });
    } else {
      const message = options.length > MIN_OPTIONS ? 'Fill in this option or remove it.' : `Fill in this option. At least ${MIN_OPTIONS} are needed.`;
      for (const o of options) if (isUnnamedOption(o.label)) found.push({ field: `option:${o.id}`, rule: 'options-unnamed', message });
    }
  }
  return found;
}

/**
 * What nobody filled in yet: a question without a text, whose data name would be frozen as untitled_question (D-04), and a
 * choice with fewer than two options or with an option without a text. Publish waits for it. The draft may have it.
 */
export function unfinished(form: Form): Problem[] {
  return orderedQuestionIds(form).flatMap((id, i) => {
    const q = getQuestion(form, id);
    const found: Problem[] = [];
    if (!q) return found;
    const fields = unfinishedFields(q);
    if (fields.some((f) => f.rule === 'unnamed')) found.push({ path: id, rule: 'unnamed', message: `Question ${i + 1} has no text yet.` });
    const empty = fields.filter((f) => f.field.startsWith('option')).length;
    if (empty > 0) {
      const filled = (q.options?.length ?? 0) - fields.filter((f) => f.rule === 'options-unnamed').length;
      if (filled < MIN_OPTIONS) found.push({ path: id, rule: 'options-few', message: `Question ${i + 1} needs at least ${MIN_OPTIONS} options.` });
      else found.push({ path: id, rule: 'options-unnamed', message: `Question ${i + 1} has an option without a text.` });
    }
    return found;
  });
}

/** Closing needs a published form. */
export function closeForm(form: Form): Result<Form> {
  if (form.status !== 'published') return fail('E_FORM_NOT_PUBLISHED', '', 'status', 'Only a published form can be closed.');
  return ok({ ...form, status: 'closed' });
}
