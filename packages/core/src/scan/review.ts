import { fail, type Result } from '../errors.js';
import { addQuestion, editQuestion, type IdFn } from '../editor/commands.js';
import { MAX_QUESTIONS, MAX_SECTIONS } from '../format/limits.js';
import { holdsOptions } from '../format/inputLimits.js';
import { FORMAT_VERSION } from '../format/migrate.js';
import { MAX_SECTION_TITLE } from '../format/rules.js';
import { checkForm } from '../format/validate.js';
import { MIN_OPTIONS, type Container, type Form, type InputType, type Question } from '../format/types.js';
import { CHECK } from './recognise.js';
import { around } from './segments.js';
import type { Box, Scan, ScanField, ScanTable, UnusedText } from './types.js';

/** A question of the review: what was found, and whether a person looked at it. */
export interface Reviewed extends ScanField {
  id: string;
  checked: boolean;
}

export interface Review {
  title: string;
  fields: Reviewed[];
  tables: (ScanTable & { checked: boolean })[];
  unused: UnusedText[];
}

const MAX_TEXT = 200;

export function startReview(scan: Scan, ids: IdFn): Review {
  return {
    title: scan.title.slice(0, MAX_TEXT),
    fields: scan.fields.map((f) => ({ ...f, id: ids(), checked: f.checks.length === 0 && problemOf(f) === undefined })),
    tables: scan.tables.map((t) => ({ ...t, checked: false })),
    unused: scan.unused,
  };
}

/** Why a question cannot go into the form yet, as a sentence. */
export function problemOf(field: Pick<ScanField, 'label' | 'type' | 'options'>): string | undefined {
  if (field.label.trim() === '') return 'Give this question a text before you go on';
  if (field.label.trim().length > MAX_TEXT) return `Make the text shorter, at most ${MAX_TEXT} characters`;
  if (!holdsOptions(field.type)) return undefined;
  const options = (field.options ?? []).map((o) => o.trim());
  if (options.some((o) => o === '')) return 'Give each option a text, or remove its line';
  if (options.length < MIN_OPTIONS) return `Add at least ${MIN_OPTIONS} options, one on each line`;
  if (options.length > 50) return 'Keep at most 50 options for one question';
  return options.some((o) => o.length > MAX_TEXT) ? `Make each option shorter, at most ${MAX_TEXT} characters` : undefined;
}

/** What still waits for a person, the questions and the tables. */
export const openChecks = (review: Review): number => review.fields.filter((f) => !f.checked).length + review.tables.filter((t, i) => !t.checked && review.fields.some((f) => f.table === i)).length;

const change = (review: Review, id: string, edit: (f: Reviewed) => Reviewed): Review => ({ ...review, fields: review.fields.map((f) => (f.id === id ? edit(f) : f)) });

export type ReviewPatch = Partial<Pick<ScanField, 'label' | 'type' | 'options' | 'required'>>;

/** A change by hand. The question has to be looked at again until it is marked as right. */
export function changeField(review: Review, id: string, patch: ReviewPatch): Review {
  return change(review, id, (f) => {
    const next = { ...f, ...patch };
    if (patch.type !== undefined && !holdsOptions(patch.type)) delete next.options;
    return { ...next, checked: f.checked && problemOf(next) === undefined };
  });
}

/** Marks a question as looked at. It stays open when something is missing. */
export const acceptField = (review: Review, id: string): Review => change(review, id, (f) => ({ ...f, checked: problemOf(f) === undefined }));

export const acceptTable = (review: Review, table: number): Review => ({ ...review, tables: review.tables.map((t, i) => (i === table ? { ...t, checked: true } : t)) });

export const removeField = (review: Review, id: string): Review => ({ ...review, fields: review.fields.filter((f) => f.id !== id) });

export const removeTable = (review: Review, table: number): Review => ({ ...review, fields: review.fields.filter((f) => f.table !== table) });

/** One question out of this one and the next. Two halves of a name become "Name" (F-SCN-04). */
export function mergeWithNext(review: Review, id: string): Review {
  const at = review.fields.findIndex((f) => f.id === id);
  const first = review.fields[at];
  const second = review.fields[at + 1];
  if (!first || !second) return review;
  const options = [...new Set([...(first.options ?? []), ...(second.options ?? [])])];
  const { nameWithNext, ...rest } = first;
  const merged: Reviewed = {
    ...rest,
    label: nameWithNext ? 'Name' : `${first.label} ${second.label}`.trim().slice(0, MAX_TEXT),
    box: first.page === second.page ? around([first.box, second.box]) : first.box,
    required: first.required || second.required,
    checks: first.checks.filter((c) => c !== CHECK.name),
    checked: false,
  };
  if (holdsOptions(first.type)) merged.options = options;
  return { ...review, fields: [...review.fields.slice(0, at), merged, ...review.fields.slice(at + 2)] };
}

/** Two questions out of one. The second half of the options goes to the new one, which still needs a text. */
export function splitField(review: Review, id: string, newId: string): Review {
  const at = review.fields.findIndex((f) => f.id === id);
  const field = review.fields[at];
  if (!field) return review;
  const options = field.options ?? [];
  const half = options.length >= 2 * MIN_OPTIONS ? Math.ceil(options.length / 2) : options.length;
  const first: Reviewed = { ...field, checked: false };
  delete first.nameWithNext;
  const second: Reviewed = { ...first, id: newId, label: '', checks: [CHECK.noLabel], checked: false };
  if (field.options) {
    first.options = options.slice(0, half);
    second.options = options.slice(half === options.length ? 0 : half);
  }
  return { ...review, fields: [...review.fields.slice(0, at), first, second, ...review.fields.slice(at + 1)] };
}

/** A question that the page missed. It goes where it stands on the paper, into the section of the question before it. */
export function addField(review: Review, id: string, page: number, box: Box): Review {
  let at = review.fields.findIndex((f) => f.page > page || (f.page === page && f.box.y > box.y));
  if (at === -1) at = review.fields.length;
  const section = review.fields[at - 1]?.section;
  const field: Reviewed = { id, page, box, type: 'shortText', label: '', required: false, checks: [CHECK.noLabel], checked: false, ...(section === undefined ? {} : { section }) };
  return { ...review, fields: [...review.fields.slice(0, at), field, ...review.fields.slice(at)] };
}

const KEEPS: Partial<Record<InputType, (q: Question, f: Reviewed) => void>> = {
  rating: (q, f) => {
    if (f.stars !== undefined) q.stars = f.stars;
  },
  number: (q, f) => {
    if (f.unit !== undefined) q.unit = f.unit;
  },
};

/** The form of a review that has nothing open. Sections follow the headings of the paper, on one long page. */
export function reviewToForm(review: Review, title: string, ids: IdFn): Result<Form> {
  if (review.fields.length > MAX_QUESTIONS) return fail('E_LIMIT', '', 'max-questions', `A form has at most ${MAX_QUESTIONS} questions. Remove ${review.fields.length - MAX_QUESTIONS}.`);
  const root = ids();
  let form: Form = { formatVersion: FORMAT_VERSION, id: ids(), revision: 0, title: title.trim(), status: 'draft', root, items: { [root]: { id: root, kind: 'container', children: [] } } };
  const parts: { title: string | undefined; children: string[] }[] = [];
  for (const field of review.fields) {
    const added = addQuestion(form, { type: field.type, label: field.label }, ids);
    if (!added.ok) return added;
    const { id } = added.value;
    const edited = editQuestion(added.value.form, id, { required: field.required, ...(field.help === undefined ? {} : { help: field.help }), ...(holdsOptions(field.type) ? { options: (field.options ?? []).map((label) => ({ label })) } : {}) }, ids);
    if (!edited.ok) return edited;
    form = edited.value;
    const question = { ...(form.items[id] as Question) };
    KEEPS[field.type]?.(question, field);
    form = { ...form, items: { ...form.items, [id]: question } };
    const last = parts[parts.length - 1];
    if (last && last.title === field.section) last.children.push(id);
    else parts.push({ title: field.section, children: [id] });
  }
  const children: string[] = [];
  const sections: Record<string, Container> = {};
  for (const part of parts) {
    if (part.title === undefined || Object.keys(sections).length >= MAX_SECTIONS) children.push(...part.children);
    else {
      const id = ids();
      sections[id] = { id, kind: 'container', title: part.title.slice(0, MAX_SECTION_TITLE), children: part.children };
      children.push(id);
    }
  }
  form = { ...form, items: { ...form.items, ...sections, [root]: { id: root, kind: 'container', children } } };
  return checkForm(form);
}
