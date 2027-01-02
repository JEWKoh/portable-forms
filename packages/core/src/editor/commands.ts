import { deriveDataName, deriveOptionValue } from '../dataName.js';
import { fail, ok, type Result } from '../errors.js';
import { findParent, getContainer, getQuestion } from '../format/access.js';
import { MAX_CLOSING, MAX_QUESTIONS, questionCount, textLimitProblem } from '../format/limits.js';
import { holdsOptions, inputSettingsProblem } from '../format/inputLimits.js';
import { choiceLimitProblem, isValidClosesAt, isValidMaxAnswers } from '../format/rules.js';
import { isInputType, UNNAMED_QUESTION, type Condition, type Form, type InputType, type Item, type Option, type Question } from '../format/types.js';
import { newId } from '../ids.js';
import type { Purpose } from '../inputs/purpose.js';
import { moveItem } from './move.js';

/**
 * Editing commands. Each is a pure function: it gets a form and returns a new one, or a problem.
 * Items that did not change are the same objects as before. The revision is never touched (the store owns it).
 * `ids` makes ids for new questions and options. The default is newId, tests give a counter.
 */
export type IdFn = () => string;

const MAX_LABEL = 200;
const MAX_HELP = 500;
const MAX_OPTIONS = 50;

function isChoice(type: InputType): boolean {
  return holdsOptions(type);
}

/** The names a question may not take: those of the other questions and those frozen for other question ids (D-21). */
export function usedNames(form: Form, except?: string): Set<string> {
  const names = new Set<string>();
  for (const item of Object.values(form.items)) if (item.kind === 'question' && item.id !== except) names.add(item.dataName);
  for (const [id, frozen] of Object.entries(form.frozenNames ?? {})) if (id !== except) names.add(frozen.dataName);
  return names;
}

/**
 * Options with their values. A frozen option keeps its value. The others get a value from their label, unique in the question
 * and different from every frozen value of it, also those of deleted options.
 */
export function withValues(options: { id: string; label: string }[], frozen: Record<string, string> | undefined): Option[] {
  const taken = new Set(Object.values(frozen ?? {}));
  return options.map((o) => {
    const kept = frozen !== undefined && Object.hasOwn(frozen, o.id) ? frozen[o.id] : undefined;
    if (kept !== undefined) return { id: o.id, label: o.label, value: kept };
    const value = deriveOptionValue(o.label, taken);
    taken.add(value);
    return { id: o.id, label: o.label, value };
  });
}

function withItems(form: Form, changes: Record<string, Item>, removed: string[] = []): Form {
  const items = { ...form.items, ...changes };
  for (const id of removed) delete items[id];
  return { ...form, items };
}

function insertAfter(form: Form, question: Question, afterId: string | undefined): Result<Form> {
  let parent = getContainer(form, form.root);
  if (afterId !== undefined) {
    parent = findParent(form, afterId);
    if (!parent || !getQuestion(form, afterId)) return fail('E_NOT_FOUND', afterId, 'exists', 'The question to add after does not exist.');
  }
  if (!parent) return fail('E_VALIDATION', 'root', 'exists', 'The form has no top container.');
  const at = afterId === undefined ? parent.children.length : parent.children.indexOf(afterId) + 1;
  const children = [...parent.children.slice(0, at), question.id, ...parent.children.slice(at)];
  return ok(withItems(form, { [question.id]: question, [parent.id]: { ...parent, children } }));
}

function limitReached(form: Form): Result<never> | undefined {
  if (questionCount(form) >= MAX_QUESTIONS) return fail('E_LIMIT', '', 'max-questions', `A form has at most ${MAX_QUESTIONS} questions.`);
  return undefined;
}

export interface AddQuestionInput {
  type: string;
  id?: string;
  label?: string;
  afterId?: string;
}

export function addQuestion(form: Form, input: AddQuestionInput, ids: IdFn = newId): Result<{ form: Form; id: string }> {
  if (!isInputType(input.type)) return fail('E_VALIDATION', 'type', 'enum', 'This kind of question does not exist.');
  const limit = limitReached(form);
  if (limit) return limit;
  const id = input.id ?? ids();
  if (Object.hasOwn(form.items, id)) return fail('E_VALIDATION', id, 'unique', 'This id is already used.');
  const label = input.label?.trim() || UNNAMED_QUESTION;
  const question: Question = { id, kind: 'question', type: input.type, label, required: false, dataName: deriveDataName(label, usedNames(form, id)) };
  if (isChoice(input.type)) question.options = withValues([1, 2].map((n) => ({ id: ids(), label: `Option ${n}` })), form.frozenNames?.[id]?.options);
  const inserted = insertAfter(form, question, input.afterId);
  return inserted.ok ? ok({ form: inserted.value, id }) : inserted;
}

export interface QuestionPatch {
  label?: string;
  /** null or an empty text removes the help. */
  help?: string | null;
  required?: boolean;
  options?: { id?: string; label: string }[];
  /** null removes the condition. */
  condition?: Condition | null;
  /** Checkboxes only. null removes the limit. */
  minChoices?: number | null;
  maxChoices?: number | null;
}

/** Fewest and most choices cannot be more than the options that are left. */
function lowerChoiceLimits(q: Question): void {
  const count = q.options?.length ?? 0;
  if (q.minChoices !== undefined && q.minChoices > count) q.minChoices = Math.max(count, 1);
  if (q.maxChoices !== undefined && q.maxChoices > count) q.maxChoices = Math.max(count, 1);
}

function setOrClear(q: Question, key: 'minChoices' | 'maxChoices', value: number | null | undefined): void {
  if (value === undefined) return;
  if (value === null) delete q[key];
  else q[key] = value;
}

function applyChoiceLimits(next: Question, patch: QuestionPatch): Result<never> | undefined {
  if (patch.minChoices === undefined && patch.maxChoices === undefined) return undefined;
  setOrClear(next, 'minChoices', patch.minChoices);
  setOrClear(next, 'maxChoices', patch.maxChoices);
  const message = choiceLimitProblem(next.type, next.minChoices, next.maxChoices, next.options?.length ?? 0);
  return message === undefined ? undefined : fail('E_VALIDATION', next.id, 'choiceLimits', message);
}

/** The options of a choice question after a patch: ids made where missing, values kept where frozen (D-21). */
function editedOptions(form: Form, current: Question, patch: NonNullable<QuestionPatch['options']>, ids: IdFn): Result<Option[]> {
  const id = current.id;
  if (!isChoice(current.type)) return fail('E_VALIDATION', id, 'options', 'Only choice questions have options.');
  if (patch.length > MAX_OPTIONS) return fail('E_VALIDATION', id, 'options', `A question has at most ${MAX_OPTIONS} options.`);
  const seen = new Set<string>();
  const listed: { id: string; label: string }[] = [];
  for (const o of patch) {
    const label = o.label.trim();
    const optionId = o.id ?? ids();
    if (label === '' || label.length > MAX_LABEL) return fail('E_VALIDATION', id, 'options', `Each option label needs 1 to ${MAX_LABEL} characters.`);
    if (seen.has(optionId)) return fail('E_VALIDATION', id, 'options', 'Two options have the same id.');
    seen.add(optionId);
    listed.push({ id: optionId, label });
  }
  return ok(withValues(listed, form.frozenNames?.[id]?.options));
}

export function editQuestion(form: Form, id: string, patch: QuestionPatch, ids: IdFn = newId): Result<Form> {
  const current = getQuestion(form, id);
  if (!current) return fail('E_NOT_FOUND', id, 'exists', 'The question does not exist.');
  const next: Question = { ...current };
  if (patch.label !== undefined) {
    const label = patch.label.trim();
    if (label === '' || label.length > MAX_LABEL) return fail('E_VALIDATION', id, 'label', `The label needs 1 to ${MAX_LABEL} characters.`);
    next.label = label;
    // The data name follows the label until this question is published. After that it is frozen (D-04, D-21).
    if (!Object.hasOwn(form.frozenNames ?? {}, id)) next.dataName = deriveDataName(label, usedNames(form, id));
  }
  if (patch.help !== undefined) {
    if (patch.help === null || patch.help === '') delete next.help;
    else if (patch.help.length > MAX_HELP) return fail('E_VALIDATION', id, 'help', `The help text has at most ${MAX_HELP} characters.`);
    else next.help = patch.help;
  }
  if (patch.required !== undefined) next.required = patch.required;
  if (patch.options !== undefined) {
    const options = editedOptions(form, current, patch.options, ids);
    if (!options.ok) return options;
    next.options = options.value;
    lowerChoiceLimits(next);
  }
  const limits = applyChoiceLimits(next, patch);
  if (limits) return limits;
  if (patch.condition !== undefined) {
    if (patch.condition === null) delete next.condition;
    else next.condition = patch.condition;
  }
  return ok(withItems(form, { [id]: next }));
}

export function copyQuestion(form: Form, id: string, ids: IdFn = newId): Result<{ form: Form; id: string }> {
  const original = getQuestion(form, id);
  if (!original) return fail('E_NOT_FOUND', id, 'exists', 'The question does not exist.');
  const limit = limitReached(form);
  if (limit) return limit;
  const copyId = ids();
  const copy: Question = { ...original, id: copyId, dataName: deriveDataName(original.label, usedNames(form)) };
  if (original.options) copy.options = withValues(original.options.map((o) => ({ id: ids(), label: o.label })), undefined);
  const inserted = insertAfter(form, copy, id);
  return inserted.ok ? ok({ form: inserted.value, id: copyId }) : inserted;
}

/** Deletes the question. Questions that depended on it stay, and findProblems reports them. */
export function deleteQuestion(form: Form, id: string): Result<Form> {
  const parent = findParent(form, id);
  if (!getQuestion(form, id) || !parent) return fail('E_NOT_FOUND', id, 'exists', 'The question does not exist.');
  const children = parent.children.filter((c) => c !== id);
  return ok(withItems(form, { [parent.id]: { ...parent, children } }, [id]));
}

/** One id moves to position `toIndex` of its list. Nothing else changes. A thin call of moveItem (D-23). */
export function moveQuestion(form: Form, id: string, toIndex: number): Result<Form> {
  const parent = findParent(form, id);
  if (!getQuestion(form, id) || !parent) return fail('E_NOT_FOUND', id, 'exists', 'The question does not exist.');
  if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= parent.children.length) {
    return fail('E_VALIDATION', id, 'index', 'The question cannot move there.');
  }
  return moveItem(form, id, { containerId: parent.id, index: toIndex });
}

export interface FormPatch {
  title?: string;
  /** null or an empty text removes the description. */
  description?: string | null;
  /** ISO time text in UTC. null removes the closing date. */
  closesAt?: string | null;
  /** 1 to 10,000. null removes the limit. */
  maxAnswers?: number | null;
  /** The words after a send, 1 to 2000 characters. null or an empty text goes back to "Your answer was sent." (D-84). */
  closing?: string | null;
  /** The Page to check answers of a Wizard. true removes the setting, because true is the default (D-86). */
  review?: boolean;
}

export function editForm(form: Form, patch: FormPatch): Result<Form> {
  const next: Form = { ...form };
  if (patch.title !== undefined) {
    const title = patch.title.trim();
    if (title === '' || title.length > MAX_LABEL) return fail('E_VALIDATION', 'title', 'title', `The title needs 1 to ${MAX_LABEL} characters.`);
    next.title = title;
  }
  if (patch.description !== undefined) {
    if (patch.description === null || patch.description === '') delete next.description;
    else if (patch.description.length > 2000) return fail('E_VALIDATION', 'description', 'max', 'The description has at most 2000 characters.');
    else next.description = patch.description;
  }
  return editSettings(next, patch);
}

function editSettings(next: Form, patch: FormPatch): Result<Form> {
  if (patch.closesAt !== undefined) {
    if (patch.closesAt === null) delete next.closesAt;
    else if (!isValidClosesAt(patch.closesAt)) return fail('E_VALIDATION', 'closesAt', 'closesAt', 'The closing date must be a UTC time from the year 2000 to 2100.');
    else next.closesAt = patch.closesAt;
  }
  if (patch.maxAnswers !== undefined) {
    if (patch.maxAnswers === null) delete next.maxAnswers;
    else if (!isValidMaxAnswers(patch.maxAnswers)) return fail('E_VALIDATION', 'maxAnswers', 'maxAnswers', 'The response limit must be a whole number from 1 to 10,000.');
    else next.maxAnswers = patch.maxAnswers;
  }
  return editWords(next, patch);
}

/** The closing text and the switch of the Page to check answers. What is the default is not stored (D-84, D-86). */
function editWords(next: Form, patch: FormPatch): Result<Form> {
  if (patch.closing !== undefined) {
    const closing = patch.closing?.trim() ?? '';
    if (closing === '') delete next.closing;
    else if (closing.length > MAX_CLOSING) return fail('E_VALIDATION', 'closing', 'closing', `The closing text needs 1 to ${MAX_CLOSING} characters.`);
    else next.closing = closing;
  }
  if (patch.review !== undefined) {
    if (patch.review) delete next.review;
    else next.review = false;
  }
  return ok(next);
}

export interface QuestionLimits {
  /** A number sets the limit, null removes it, a missing key leaves it as it was. */
  minLength?: number | null;
  maxLength?: number | null;
  minChoices?: number | null;
  maxChoices?: number | null;
  /** Number: unit, smallest and largest (decimal texts) and places. Rating: stars. */
  unit?: string | null;
  min?: string | null;
  max?: string | null;
  decimals?: number | null;
  stars?: number | null;
  /** Slider and range slider: the step. Date, time and date and time: earliest and latest. */
  step?: string | null;
  earliest?: string | null;
  latest?: string | null;
  /** Phone and address: the start country. */
  country?: string | null;
  /** Short text: what the browser may fill in. */
  purpose?: Purpose | null;
  /** No longer written (D-52). Only `null` is taken, to remove an old value. */
  addressKind?: 'sg' | 'any' | null;
}

type LimitKey = 'minLength' | 'maxLength' | 'minChoices' | 'maxChoices';
const LIMIT_KEYS: readonly LimitKey[] = ['minLength', 'maxLength', 'minChoices', 'maxChoices'];
const SETTING_KEYS = ['unit', 'min', 'max', 'decimals', 'stars', 'step', 'earliest', 'latest', 'country', 'purpose'] as const;

/** The one sentence for a limit that cannot be met, in the words of the editor (F-LIM-04). */
function limitSentence(q: Question): string | undefined {
  if (q.type === 'checkboxes') {
    const count = q.options?.length ?? 0;
    const { minChoices: min, maxChoices: max } = q;
    if ((min !== undefined && !Number.isInteger(min)) || (max !== undefined && !Number.isInteger(max))) return choiceLimitProblem(q.type, min, max, count);
    if (max !== undefined && max < 1) return 'The most must be at least 1.';
    if (min !== undefined && min < 1) return 'The fewest must be at least 1.';
    if (max !== undefined && max > count) return `The most cannot be above the number of options (${count}).`;
    if (min !== undefined && min > count) return `The fewest cannot be above the number of options (${count}).`;
    if (min !== undefined && max !== undefined && min > max) return 'The fewest cannot be above the most.';
    return undefined;
  }
  return choiceLimitProblem(q.type, q.minChoices, q.maxChoices, 0) ?? textLimitProblem(q.type, q.minLength, q.maxLength) ?? inputSettingsProblem(q.type, q as unknown as Record<string, unknown>);
}

/** Sets or removes limits of one question. Refuses a limit that nobody could meet and changes nothing then (F-LIM-04). */
export function setQuestionLimits(form: Form, id: string, limits: QuestionLimits): Result<Form> {
  const current = getQuestion(form, id);
  if (!current) return fail('E_NOT_FOUND', id, 'exists', 'The question does not exist.');
  if (limits.addressKind !== undefined && limits.addressKind !== null) return fail('E_VALIDATION', id, 'limits', 'An address has no kind. Choose a start country.');
  const next: Question = { ...current };
  if (limits.addressKind === null) delete next.addressKind;
  for (const key of LIMIT_KEYS) {
    const value = limits[key];
    if (value === undefined) continue;
    if (value === null) delete next[key];
    else next[key] = value;
  }
  for (const key of SETTING_KEYS) {
    const value = limits[key];
    if (value === undefined) continue;
    if (value === null) delete next[key];
    else (next as unknown as Record<string, unknown>)[key] = value;
  }
  const problem = limitSentence(next);
  if (problem !== undefined) return fail('E_VALIDATION', id, 'limits', problem);
  return ok(withItems(form, { [id]: next }));
}
