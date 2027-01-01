import { afterEach, describe, expect, it } from 'vitest';
import { editQuestion } from './editor/commands.js';
import type { Form, Question, Version } from './format/types.js';
import { checkForm } from './format/validate.js';
import { closeForm, publishForm, unfinished, unfinishedFields } from './publish.js';
import { emptyForm, formWithCount, NO, question, surveyForm, withQuestions } from './testing/fixtures.js';

const NOW = '2027-01-01T10:00:00.000Z';

function published(form: Form, at = NOW): { form: Form; version: Version } {
  const r = publishForm(form, at);
  if (!r.ok) throw new Error(`publish refused: ${r.code} ${JSON.stringify(r.problems)}`);
  return r.value;
}

describe('publish', () => {
  it.each([
    [['Yes', 'No'], undefined],
    [['Yes', 'Option 2'], 'Question 1 needs at least 2 options.'],
    [['Option 1', 'Option 2'], 'Question 1 needs at least 2 options.'],
    [['Yes'], 'Question 1 needs at least 2 options.'],
    [['Yes', 'No', 'Option 3'], 'Question 1 has an option without a text.'],
  ])('T-FRM-014: a choice with the options %j gives: %s', (labels, message) => {
    for (const type of ['radio', 'checkboxes'] as const) {
      const options = labels.map((label, i) => ({ id: `opt-x-000${i}`, value: `v${i}`, label }));
      const done = publishForm(withQuestions(emptyForm(), question('q-000001', { type, label: 'Will you come?', dataName: 'come', options })), '2027-01-02T10:00:00.000Z');
      expect(done.ok ? undefined : done.problems.map((p) => p.message).join()).toBe(message);
    }
  });

  it('T-FRM-013: a question without a text is named and nothing is published', () => {
    const form = withQuestions(emptyForm(), question('q-000001', { label: 'Your name', dataName: 'your_name' }), question('q-000002', { label: 'Untitled question', dataName: 'untitled_question' }));
    const done = publishForm(form, '2027-01-02T10:00:00.000Z');
    expect(done).toMatchObject({ ok: false, code: 'E_VALIDATION', problems: [{ path: 'q-000002', rule: 'unnamed', message: 'Question 2 has no text yet.' }] });
  });

  it('T-QST-021: unfinishedFields names each missing field of one question with its sentence', () => {
    const options = (...labels: string[]) => labels.map((label, i) => ({ id: `opt-x-000${i}`, value: `v${i}`, label }));
    const named = question('q-000001', { type: 'radio', label: 'Will you come?', dataName: 'come', options: options('Yes', 'No') });
    expect(unfinishedFields(named)).toEqual([]);

    const bare = question('q-000001', { label: 'Untitled question', dataName: 'untitled_question' });
    expect(unfinishedFields(bare)).toEqual([{ field: 'label', rule: 'unnamed', message: 'Give this question a text before you publish.' }]);

    // Two options: the empty one says that two are needed.
    const two = question('q-000001', { type: 'radio', label: 'Untitled question', dataName: 'untitled_question', options: options('Yes', 'Option 2') });
    expect(unfinishedFields(two)).toEqual([
      { field: 'label', rule: 'unnamed', message: 'Give this question a text before you publish.' },
      expect.objectContaining({ field: 'option:opt-x-0001', message: 'Fill in this option. At least 2 are needed.' }),
    ]);

    // More than two: the empty one may be removed, and every empty one is named.
    const three = question('q-000001', { type: 'checkboxes', label: 'Toppings', dataName: 'toppings', options: options('Option 1', 'Ham', 'Option 3') });
    expect(unfinishedFields(three)).toEqual([
      expect.objectContaining({ field: 'option:opt-x-0000', message: 'Fill in this option or remove it.' }),
      expect.objectContaining({ field: 'option:opt-x-0002', message: 'Fill in this option or remove it.' }),
    ]);

    // Fewer than two options: one entry for the whole list.
    const few = question('q-000001', { type: 'dropdown', label: 'Country', dataName: 'country', options: options('Peru') });
    expect(unfinishedFields(few)).toEqual([{ field: 'options', rule: 'options-few', message: 'Add at least 2 options.' }]);
  });

  it('T-QST-021: unfinished(form) gives the same rules and sentences as before, and the same places', () => {
    const options = (...labels: string[]) => labels.map((label, i) => ({ id: `opt-x-000${i}`, value: `v${i}`, label }));
    const form = withQuestions(
      emptyForm(),
      question('q-000001', { label: 'Untitled question', dataName: 'untitled_question' }),
      question('q-000002', { type: 'radio', label: 'Will you come?', dataName: 'come', options: options('Yes', 'Option 2') }),
      question('q-000003', { type: 'checkboxes', label: 'Toppings', dataName: 'toppings', options: options('Cheese', 'Ham', 'Option 3') }),
      question('q-000004', { label: 'Your name', dataName: 'your_name' }),
    );
    expect(unfinished(form)).toEqual([
      { path: 'q-000001', rule: 'unnamed', message: 'Question 1 has no text yet.' },
      { path: 'q-000002', rule: 'options-few', message: 'Question 2 needs at least 2 options.' },
      { path: 'q-000003', rule: 'options-unnamed', message: 'Question 3 has an option without a text.' },
    ]);
  });

  it('freezes a version: number 1, a copy of the form, a schema', () => {
    const r = publishForm(surveyForm(), NOW);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const { form, version } = r.value;
    expect(form).toMatchObject({ status: 'published', publishedVersion: 1 });
    expect(version).toMatchObject({ formId: 'form-000001', version: 1, publishedAt: NOW });
    const copy: Partial<Form> = { ...form };
    delete copy.frozenNames;
    expect(version.form).toEqual(copy);
    expect(version.form).not.toHaveProperty('frozenNames');
    expect(version.form).not.toBe(form);
    expect(version.answerSchema['$schema']).toBe('https://json-schema.org/draft/2020-12/schema');
  });

  it('T-FRM-010: the data name stays when the label changes after the first publish', () => {
    const first = published(withQuestions(emptyForm(), question('q-000001', { label: 'Your name', dataName: 'your_name' })));
    const renamed = editQuestion(first.form, 'q-000001', { label: 'Given name' });
    if (!renamed.ok) throw new Error('setup');
    expect((renamed.value.items['q-000001'] as Question).dataName).toBe('your_name');
    const again = published(renamed.value);
    expect(again.version.form.items['q-000001']).toMatchObject({ label: 'Given name', dataName: 'your_name' });
    expect(again.version.version).toBe(2);
  });

  it('T-FRM-010: publishing twice gives versions 1 and 2 and version 1 is unchanged', () => {
    const one = published(surveyForm());
    const frozen = JSON.stringify(one.version);
    const changed = editQuestion(one.form, 'q-000005', { label: 'Your email address' });
    if (!changed.ok) throw new Error('setup');
    const two = published(changed.value, '2027-01-02T10:00:00.000Z');
    expect(two.version.version).toBe(2);
    expect(two.form.publishedVersion).toBe(2);
    expect(JSON.stringify(one.version)).toBe(frozen);
    // changing the live form afterwards does not reach the frozen copy
    expect((one.version.form.items['q-000005'] as Question).label).toBe('Email');
  });

  it('is refused while a condition is broken, naming the question', () => {
    const form = surveyForm();
    const broken: Form = { ...form, items: { ...form.items, 'q-000002': { ...(form.items['q-000002'] as Question), condition: { questionId: 'q-000009', op: 'given' } } } };
    const r = publishForm(broken, NOW);
    expect(!r.ok && r.code).toBe('E_VALIDATION');
    expect(!r.ok && r.problems[0]?.message).toContain("'What went wrong?'");
  });

  it('is refused when the form breaks a rule, and at 101 questions with E_LIMIT', () => {
    const r1 = publishForm({ ...surveyForm(), title: '' }, NOW);
    expect(!r1.ok && r1.code).toBe('E_VALIDATION');
    const r2 = publishForm(formWithCount(101), NOW);
    expect(!r2.ok && r2.code).toBe('E_LIMIT');
  });

  it('a closed form can be published again, and the input is not changed', () => {
    const form = { ...surveyForm(), status: 'closed' as const, publishedVersion: 3 };
    const before = JSON.stringify(form);
    const r = publishForm(form, NOW);
    expect(r.ok && r.value.form).toMatchObject({ status: 'published', publishedVersion: 4 });
    expect(JSON.stringify(form)).toBe(before);
  });

  it('close: a published form closes, a draft does not (E_FORM_NOT_PUBLISHED)', () => {
    const open = published(surveyForm()).form;
    const closed = closeForm(open);
    expect(closed.ok && closed.value.status).toBe('closed');
    const draft = closeForm(surveyForm());
    expect(!draft.ok && draft.code).toBe('E_FORM_NOT_PUBLISHED');
    const again = closeForm(closed.ok ? closed.value : open);
    expect(!again.ok && again.code).toBe('E_FORM_NOT_PUBLISHED');
  });

  it('a condition value of NO keeps meaning (options are ids, not labels)', () => {
    expect(NO).toBe('opt-no-001');
  });

  it('T-FRM-004: a form with the stored frozenNames is refused when a question has another data name than the published one, a removed question is no problem', () => {
    const first = published(withQuestions(emptyForm(), question('q-000001', { label: 'Your name', dataName: 'your_name' }), question('q-000002', { label: 'Mail', dataName: 'mail' })));
    const renamed = { ...first.form, items: { ...first.form.items, 'q-000001': question('q-000001', { label: 'Your name', dataName: 'full_name' }) } };
    expect(checkForm(first.form).ok).toBe(true);
    const refused = checkForm(renamed);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.problems).toEqual([expect.objectContaining({ path: 'items.q-000001.dataName', rule: 'frozen' })]);
    const rest = Object.fromEntries(Object.entries(first.form.items).filter(([id]) => id !== 'q-000002'));
    const root = first.form.items[first.form.root];
    if (root?.kind !== 'container') throw new Error('container expected');
    rest[first.form.root] = { ...root, children: ['q-000001'] };
    expect(checkForm({ ...first.form, items: rest }).ok).toBe(true);
  });

  it('T-FRM-004: the frozenNames keep the name of a question that was removed in a later version, no older version is needed', () => {
    const one = published(withQuestions(emptyForm(), question('q-000001', { label: 'Your name', dataName: 'your_name' }), question('q-000002', { label: 'Mail', dataName: 'mail' })));
    const rest = Object.fromEntries(Object.entries(one.form.items).filter(([id]) => id !== 'q-000002'));
    const root = one.form.items[one.form.root];
    if (root?.kind !== 'container') throw new Error('container expected');
    rest[one.form.root] = { ...root, children: ['q-000001'] };
    const two = published({ ...one.form, items: rest });
    expect(two.form.frozenNames?.['q-000002']).toEqual({ dataName: 'mail' });
    const list = { ...root, children: ['q-000001', 'q-000002'] };
    const back = { ...two.form, items: { ...two.form.items, [one.form.root]: list, 'q-000002': question('q-000002', { label: 'Mail', dataName: 'email_address' }) } };
    const refused = checkForm(back);
    expect(refused.ok).toBe(false);
    if (!refused.ok) expect(refused.problems).toEqual([expect.objectContaining({ path: 'items.q-000002.dataName', rule: 'frozen' })]);
    expect(checkForm({ ...back, items: { ...back.items, 'q-000002': question('q-000002', { label: 'Mail', dataName: 'mail' }) } }).ok).toBe(true);
  });

  it('T-FRM-011: publishing writes frozenNames for every question and option, and not into the version', () => {
    const first = published(surveyForm());
    expect(first.form.frozenNames).toEqual({
      'q-000001': { dataName: 'enjoy', options: { 'opt-yes-01': 'yes', 'opt-no-001': 'no' } },
      'q-000002': { dataName: 'wrong' },
      'q-000003': { dataName: 'more' },
      'q-000004': { dataName: 'toppings', options: { 'opt-a-0001': 'cheese', 'opt-b-0001': 'olives' } },
      'q-000005': { dataName: 'mail' },
    });
    expect(first.version.form).not.toHaveProperty('frozenNames');
    expect(surveyForm()).not.toHaveProperty('frozenNames');
  });

  it('T-FRM-011: a later publish keeps the names of deleted questions and options, and the input is not changed', () => {
    const first = published(surveyForm());
    const without = Object.fromEntries(Object.entries(first.form.items).filter(([id]) => id !== 'q-000005'));
    const root = first.form.items[first.form.root];
    if (root?.kind !== 'container') throw new Error('container expected');
    without[first.form.root] = { ...root, children: root.children.filter((id) => id !== 'q-000005') };
    const fewer = editQuestion({ ...first.form, items: without }, 'q-000004', { options: [{ id: 'opt-a-0001', label: 'Cheese' }, { id: 'opt-c-0001', label: 'Ham' }] });
    if (!fewer.ok) throw new Error('setup');
    const before = JSON.stringify(fewer.value);
    const second = published(fewer.value);
    expect(JSON.stringify(fewer.value)).toBe(before);
    expect(second.form.frozenNames?.['q-000005']).toEqual({ dataName: 'mail' });
    expect(second.form.frozenNames?.['q-000004']?.options).toEqual({ 'opt-a-0001': 'cheese', 'opt-b-0001': 'olives', 'opt-c-0001': 'ham' });
    expect(second.version.form).not.toHaveProperty('frozenNames');
  });

  it('T-FRM-011: publishing is refused when a question has another name than the one frozen for it', () => {
    const first = published(surveyForm());
    const items = { ...first.form.items, 'q-000005': question('q-000005', { label: 'Email', dataName: 'contact' }) };
    const r = publishForm({ ...first.form, items }, NOW);
    expect(!r.ok && r.code).toBe('E_VALIDATION');
    expect(!r.ok && r.problems).toEqual([expect.objectContaining({ path: 'items.q-000005.dataName', rule: 'frozen' })]);
  });
});

/** A function that every object inherits. A frozen name must never be written onto it. */
const inherited = Reflect.get(Object.prototype, 'toString') as object;

describe('publishing keeps the name of every question', () => {
  // Before the fix a question with the id __proto__ made publishing write into Object.prototype. Keep that from reaching the other tests.
  afterEach(() => {
    delete (Object.prototype as { options?: unknown }).options;
    delete (inherited as { dataName?: unknown }).dataName;
    delete (inherited as { options?: unknown }).options;
    delete (Object as { options?: unknown }).options;
    delete (Object as { dataName?: unknown }).dataName;
  });

  it('T-FMT-001: a question with the id __proto__ is refused, and publishing never writes into Object.prototype', () => {
    const form = JSON.parse(JSON.stringify(surveyForm()).replaceAll('"q-000001"', '"__proto__"')) as Form;
    let result: ReturnType<typeof publishForm> | undefined;
    try {
      result = publishForm(form, NOW);
    } catch {
      // Before the fix this threw, after it had already changed Object.prototype.
    }
    expect(Object.hasOwn(Object.prototype, 'options')).toBe(false);
    expect(result && !result.ok && result.code).toBe('E_VALIDATION');
  });

  it('T-FMT-001: a question id that is the name of an inherited property (toString, constructor) gets its own frozen name and changes no shared object', () => {
    const form = JSON.parse(JSON.stringify(surveyForm()).replaceAll('"q-000001"', '"toString"').replaceAll('"q-000004"', '"constructor"')) as Form;
    const { form: live } = published(form);
    expect(Object.hasOwn(live.frozenNames ?? {}, 'toString')).toBe(true);
    expect(Object.hasOwn(live.frozenNames ?? {}, 'constructor')).toBe(true);
    expect(Object.entries(live.frozenNames ?? {}).find(([id]) => id === 'toString')?.[1]).toEqual({ dataName: 'enjoy', options: { 'opt-yes-01': 'yes', 'opt-no-001': 'no' } });
    expect(Object.hasOwn(inherited, 'dataName')).toBe(false);
    expect(Object.hasOwn(Object, 'options')).toBe(false);
  });

  it('T-FMT-001: every question of a published form has its frozen name', () => {
    const { form } = published(surveyForm());
    const ids = Object.values(form.items).filter((i) => i.kind === 'question').map((i) => i.id);
    expect(Object.keys(form.frozenNames ?? {}).sort()).toEqual([...ids].sort());
  });

  it('T-CLS-006: the closing date and the response limit stay on the live form and are not in the copy of the version (D-32)', () => {
    const form = { ...surveyForm(), closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 20 };
    const done = publishForm(form, '2027-01-01T10:00:00.000Z');
    if (!done.ok) throw new Error('setup');
    expect(done.value.form).toMatchObject({ closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 20 });
    expect('closesAt' in done.value.version.form || 'maxAnswers' in done.value.version.form).toBe(false);
  });
});
