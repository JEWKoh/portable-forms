import { FORMAT_VERSION } from '../format/migrate.js';
import type { Container, Form, Question } from '../format/types.js';

/** Ids that are the same on every run: `id-000001`, `id-000002`, ... (at least 8 characters, as the id pattern needs). */
export function counter(prefix = 'id'): () => string {
  let n = 0;
  return () => `${prefix}-${String(++n).padStart(6, '0')}`;
}

export const ROOT_ID = 'root-000001';

export function emptyForm(): Form {
  return {
    formatVersion: FORMAT_VERSION,
    id: 'form-000001',
    revision: 1,
    title: 'Lunch order',
    status: 'draft',
    root: ROOT_ID,
    items: { [ROOT_ID]: { id: ROOT_ID, kind: 'container', children: [] } },
  };
}

export function question(id: string, overrides: Partial<Question> = {}): Question {
  return { id, kind: 'question', type: 'shortText', label: `Label of ${id}`, required: false, dataName: `name_${id.replace(/-/g, '_')}`, ...overrides };
}

/** A copy of the form with the questions appended to the top container in the given order. */
export function withQuestions(form: Form, ...questions: Question[]): Form {
  const root = form.items[form.root];
  if (root?.kind !== 'container') throw new Error('fixture form has no root container');
  const items = { ...form.items, [root.id]: { ...root, children: [...root.children, ...questions.map((q) => q.id)] } };
  for (const q of questions) items[q.id] = q;
  return { ...form, items };
}

/** A copy of the form with a section appended to the top container. The questions are put into the section. */
export function withSection(form: Form, id: string, title: string | undefined, ...questions: Question[]): Form {
  const root = form.items[form.root];
  if (root?.kind !== 'container') throw new Error('fixture form has no root container');
  const section: Container = { id, kind: 'container', children: questions.map((q) => q.id) };
  if (title !== undefined) section.title = title;
  const items = { ...form.items, [root.id]: { ...root, children: [...root.children, id] }, [id]: section };
  for (const q of questions) items[q.id] = q;
  return { ...form, items };
}

/** A form with n short text questions q-000001 ... */
export function formWithCount(n: number): Form {
  const questions: Question[] = [];
  for (let i = 1; i <= n; i++) questions.push(question(`q-${String(i).padStart(6, '0')}`, { dataName: `question_${i}` }));
  return withQuestions(emptyForm(), ...questions);
}

export const YES = 'opt-yes-01';
export const NO = 'opt-no-001';
export const TOP_A = 'opt-a-0001';
export const TOP_B = 'opt-b-0001';
/** The values of the options above. Answers hold values, conditions hold ids. */
export const YES_VALUE = 'yes';
export const NO_VALUE = 'no';
export const TOP_A_VALUE = 'cheese';
export const TOP_B_VALUE = 'olives';

/**
 * A small survey that uses every kind of input and a chain of conditions:
 * enjoy (radio) -> wrong (shown when No, required) -> more (shown when wrong is given). Also toppings and mail.
 */
export function surveyForm(): Form {
  return withQuestions(
    emptyForm(),
    question('q-000001', { type: 'radio', label: 'Did you enjoy it?', dataName: 'enjoy', required: true, options: [{ id: YES, label: 'Yes', value: YES_VALUE }, { id: NO, label: 'No', value: NO_VALUE }] }),
    question('q-000002', { label: 'What went wrong?', dataName: 'wrong', required: true, condition: { questionId: 'q-000001', op: 'oneOf', values: [NO] } }),
    question('q-000003', { type: 'longText', label: 'Tell us more', dataName: 'more', condition: { questionId: 'q-000002', op: 'given' } }),
    question('q-000004', { type: 'checkboxes', label: 'Toppings', dataName: 'toppings', options: [{ id: TOP_A, label: 'Cheese', value: TOP_A_VALUE }, { id: TOP_B, label: 'Olives', value: TOP_B_VALUE }] }),
    question('q-000005', { type: 'email', label: 'Email', dataName: 'mail' }),
  );
}
