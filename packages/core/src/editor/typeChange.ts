import { fail, ok, type Result } from '../errors.js';
import { getQuestion } from '../format/access.js';
import type { Form, InputType, Question } from '../format/types.js';
import { TEXT_CAPS } from '../format/limits.js';

/** The pairs a question may change between (D-24). Part 3 adds rows. */
export const TYPE_CHANGES: readonly { from: InputType; to: InputType }[] = [
  { from: 'radio', to: 'checkboxes' },
  { from: 'checkboxes', to: 'radio' },
  { from: 'shortText', to: 'longText' },
  { from: 'longText', to: 'shortText' },
  { from: 'email', to: 'shortText' },
];

/** A rule that stops protecting future answers after a change. It is said before, and the designer confirms it. */
export type Loss = { kind: 'choiceLimits'; min?: number; max?: number } | { kind: 'textLimit'; from: number; to: number } | { kind: 'textRange'; min?: number; max?: number } | { kind: 'emailCheck' };

function allowed(from: InputType, to: unknown): to is InputType {
  return TYPE_CHANGES.some((row) => row.from === from && row.to === to);
}

/** The types this question can change to. */
export function possibleTypes(form: Form, id: string): InputType[] {
  const q = getQuestion(form, id);
  return q ? TYPE_CHANGES.filter((row) => row.from === q.type).map((row) => row.to) : [];
}

/** Limits on characters that the short text cannot hold (above its cap). */
function rangeLoss(q: Question): Loss[] {
  const cap = TEXT_CAPS.shortText;
  const loss: { kind: 'textRange'; min?: number; max?: number } = { kind: 'textRange' };
  if (q.minLength !== undefined && q.minLength > cap) loss.min = q.minLength;
  if (q.maxLength !== undefined && q.maxLength > cap) loss.max = q.maxLength;
  return loss.min === undefined && loss.max === undefined ? [] : [loss];
}

function lossesOf(q: Question, to: InputType): Loss[] {
  if (q.type === 'checkboxes' && to === 'radio') {
    if (q.minChoices === undefined && q.maxChoices === undefined) return [];
    const loss: Loss = { kind: 'choiceLimits' };
    if (q.minChoices !== undefined) loss.min = q.minChoices;
    if (q.maxChoices !== undefined) loss.max = q.maxChoices;
    return [loss];
  }
  if (q.type === 'longText' && to === 'shortText') return [{ kind: 'textLimit', from: TEXT_CAPS.longText, to: TEXT_CAPS.shortText }, ...rangeLoss(q)];
  if (q.type === 'email' && to === 'shortText') return [{ kind: 'emailCheck' }];
  return [];
}

function check(form: Form, id: string, to: unknown): Result<{ question: Question; to: InputType }> {
  const q = getQuestion(form, id);
  if (!q) return fail('E_NOT_FOUND', id, 'exists', 'The question does not exist.');
  if (!allowed(q.type, to)) return fail('E_VALIDATION', id, 'type-change', 'A question of this kind cannot change to that kind.');
  return ok({ question: q, to });
}

/** What the change would lose. Nothing is changed. */
export function typeChangeLosses(form: Form, id: string, to: InputType): Result<Loss[]> {
  const checked = check(form, id, to);
  return checked.ok ? ok(lossesOf(checked.value.question, to)) : checked;
}

/** Changes the kind of a question. A change with losses is refused until `confirmed` is true. */
export function changeType(form: Form, id: string, to: InputType, options: { confirmed: boolean }): Result<{ form: Form; losses: Loss[] }> {
  const checked = check(form, id, to);
  if (!checked.ok) return checked;
  const { question } = checked.value;
  const losses = lossesOf(question, to);
  if (losses.length > 0 && !options.confirmed) return fail('E_VALIDATION', id, 'confirm', 'This change loses a rule. Confirm it first.');
  const next: Question = { ...question, type: to };
  if (to !== 'checkboxes') {
    delete next.minChoices;
    delete next.maxChoices;
  }
  if (to === 'shortText') {
    const drop = losses.find((l) => l.kind === 'textRange');
    if (drop?.kind === 'textRange') {
      if (drop.min !== undefined) delete next.minLength;
      if (drop.max !== undefined) delete next.maxLength;
    }
  }
  return ok({ form: { ...form, items: { ...form.items, [id]: next } }, losses });
}
