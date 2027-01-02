import { fail, ok, type Result } from '../errors.js';
import { getQuestion } from '../format/access.js';
import type { Condition, Form, InputType, Item, Option, Question } from '../format/types.js';
import { inputSettingsProblem } from '../format/inputLimits.js';
import { TEXT_CAPS } from '../format/limits.js';
import { newId } from '../ids.js';
import { withValues, type IdFn } from './commands.js';

/** The pairs a question may change between (D-24). Part 3 adds rows. */
export const TYPE_CHANGES: readonly { from: InputType; to: InputType }[] = [
  { from: 'radio', to: 'checkboxes' },
  { from: 'checkboxes', to: 'radio' },
  { from: 'shortText', to: 'longText' },
  { from: 'longText', to: 'shortText' },
  { from: 'email', to: 'shortText' },
  { from: 'phone', to: 'shortText' },
  { from: 'address', to: 'longText' },
  { from: 'radio', to: 'dropdown' },
  { from: 'dropdown', to: 'radio' },
  { from: 'radio', to: 'yesNo' },
  { from: 'dropdown', to: 'yesNo' },
  { from: 'yesNo', to: 'radio' },
  { from: 'yesNo', to: 'dropdown' },
  { from: 'number', to: 'rating' },
  { from: 'rating', to: 'number' },
  { from: 'slider', to: 'number' },
  { from: 'number', to: 'slider' },
  { from: 'slider', to: 'rating' },
  { from: 'rating', to: 'slider' },
  { from: 'date', to: 'datetime' },
];

/** A rule that stops protecting future answers after a change. It is said before, and the designer confirms it. */
export type Loss = { kind: 'choiceLimits'; min?: number; max?: number } | { kind: 'textLimit'; from: number; to: number } | { kind: 'textRange'; min?: number; max?: number } | { kind: 'emailCheck' }
  | { kind: 'phoneCheck'; country?: string }
  | { kind: 'addressParts' }
  | { kind: 'yesNoTexts'; first: string; second: string }
  | { kind: 'numberSettings'; unit?: string; min?: string; max?: string; decimals?: number; step?: string }
  | { kind: 'stars'; stars: number }
  | { kind: 'dayLimits'; earliest?: string; latest?: string };

function allowed(from: InputType, to: unknown): to is InputType {
  return TYPE_CHANGES.some((row) => row.from === from && row.to === to);
}

/** The types this question can change to. */
export function possibleTypes(form: Form, id: string): InputType[] {
  const q = getQuestion(form, id);
  return q ? TYPE_CHANGES.filter((row) => row.from === q.type && fits(q, row.to)).map((row) => row.to) : [];
}

/** Yes/no has two answers, so only a question with exactly two options can become one (F-TYP-04). */
function fits(q: Question, to: InputType): boolean {
  return to !== 'yesNo' || q.options?.length === 2;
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
  if (q.type === 'phone' && to === 'shortText') return [q.country === undefined ? { kind: 'phoneCheck' } : { kind: 'phoneCheck', country: q.country }];
  if (q.type === 'address' && to === 'longText') return [{ kind: 'addressParts' }];
  if (to === 'yesNo') return [{ kind: 'yesNoTexts', first: q.options?.[0]?.label ?? '', second: q.options?.[1]?.label ?? '' }];
  if (q.type === 'date' && to === 'datetime') {
    const loss: Loss = { kind: 'dayLimits' };
    if (q.earliest !== undefined) loss.earliest = q.earliest;
    if (q.latest !== undefined) loss.latest = q.latest;
    return loss.earliest === undefined && loss.latest === undefined ? [] : [loss];
  }
  return numberFamilyLosses(q, to);
}

/** The settings of a number, a slider and a rating. Each type keeps what it has and loses the rest. */
const SETTINGS_OF: Partial<Record<InputType, readonly NumberKey[]>> = {
  number: ['unit', 'min', 'max', 'decimals'],
  slider: ['min', 'max', 'step'],
  rating: ['stars'],
};
type NumberKey = 'unit' | 'min' | 'max' | 'decimals' | 'step' | 'stars';
const NUMBER_KEYS: readonly NumberKey[] = ['unit', 'min', 'max', 'decimals', 'step', 'stars'];

/** The question as the other type of the number family, with the settings that do not fit left out. */
function carry(q: Question, to: InputType): Question {
  const keep = SETTINGS_OF[to] ?? [];
  const next: Question = { ...q, type: to };
  for (const key of NUMBER_KEYS) if (!keep.includes(key)) delete next[key];
  // A smallest and a largest that the slider could not meet with its step (a slider needs whole steps) go too.
  if (to === 'slider' && inputSettingsProblem(to, next as unknown as Record<string, unknown>) !== undefined) {
    delete next.min;
    delete next.max;
  }
  return next;
}

function numberFamilyLosses(q: Question, to: InputType): Loss[] {
  if (!(q.type in SETTINGS_OF) || !(to in SETTINGS_OF)) return [];
  const next = carry(q, to);
  const lost = NUMBER_KEYS.filter((key) => q[key] !== undefined && next[key] === undefined);
  const out: Loss[] = [];
  const plain = lost.filter((key) => key !== 'stars');
  if (plain.length > 0) {
    const loss: Loss = { kind: 'numberSettings' };
    for (const key of plain) (loss as Record<string, unknown>)[key] = q[key];
    out.push(loss);
  }
  if (lost.includes('stars') && q.stars !== undefined) out.push({ kind: 'stars', stars: q.stars });
  return out;
}

function check(form: Form, id: string, to: unknown): Result<{ question: Question; to: InputType }> {
  const q = getQuestion(form, id);
  if (!q) return fail('E_NOT_FOUND', id, 'exists', 'The question does not exist.');
  if (!allowed(q.type, to)) return fail('E_VALIDATION', id, 'type-change', 'A question of this kind cannot change to that kind.');
  if (!fits(q, to)) return fail('E_VALIDATION', id, 'type-change', 'Yes/no needs exactly two options. Change the options first.');
  return ok({ question: q, to });
}

/** What the change would lose. Nothing is changed. */
export function typeChangeLosses(form: Form, id: string, to: InputType): Result<Loss[]> {
  const checked = check(form, id, to);
  return checked.ok ? ok(lossesOf(checked.value.question, to)) : checked;
}

/** Conditions of other questions name option ids of this one. They follow when the options get new ids. */
function renameInConditions(form: Form, id: string, ids: Map<string, string>): Record<string, Item> {
  const out: Record<string, Item> = {};
  for (const [key, item] of Object.entries(form.items)) {
    const c = item.kind === 'question' ? item.condition : undefined;
    if (item.kind !== 'question' || !c || c.questionId !== id || !c.values) continue;
    const condition: Condition = { ...c, values: c.values.map((v) => ids.get(v) ?? v) };
    out[key] = { ...item, condition };
  }
  return out;
}

/** The options a question gets from yes/no (Yes, No) or gives to it (the first two ids are its yes and no). */
function optionsFromYesNo(form: Form, q: Question, ids: IdFn): { options: Option[]; rename: Map<string, string> } {
  const listed = [{ id: ids(), label: 'Yes' }, { id: ids(), label: 'No' }];
  const options = withValues(listed, form.frozenNames?.[q.id]?.options);
  return { options, rename: new Map([['yes', options[0]?.id ?? 'yes'], ['no', options[1]?.id ?? 'no']]) };
}

/** Changes the kind of a question. A change with losses is refused until `confirmed` is true. `ids` makes the option ids of a yes/no that becomes a choice. */
export function changeType(form: Form, id: string, to: InputType, options: { confirmed: boolean }, ids: IdFn = newId): Result<{ form: Form; losses: Loss[] }> {
  const checked = check(form, id, to);
  if (!checked.ok) return checked;
  const { question } = checked.value;
  const losses = lossesOf(question, to);
  if (losses.length > 0 && !options.confirmed) return fail('E_VALIDATION', id, 'confirm', 'This change loses a rule. Confirm it first.');
  const next: Question = question.type in SETTINGS_OF && to in SETTINGS_OF ? carry(question, to) : { ...question, type: to };
  if (question.type === 'date' && to === 'datetime') {
    delete next.earliest;
    delete next.latest;
  }
  delete next.country;
  delete next.addressKind;
  delete next.purpose;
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
  let changes: Record<string, Item> = { [id]: next };
  if (to === 'yesNo') {
    const rename = new Map((question.options ?? []).map((o, i) => [o.id, i === 0 ? 'yes' : 'no']));
    delete next.options;
    changes = { ...renameInConditions(form, id, rename), [id]: next };
  } else if (question.type === 'yesNo') {
    const made = optionsFromYesNo(form, question, ids);
    next.options = made.options;
    changes = { ...renameInConditions(form, id, made.rename), [id]: next };
  }
  return ok({ form: { ...form, items: { ...form.items, ...changes } }, losses });
}
