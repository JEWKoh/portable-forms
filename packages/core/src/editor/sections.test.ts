import { describe, expect, it } from 'vitest';
import { questionCount } from '../format/limits.js';
import type { Container, Form, Question } from '../format/types.js';
import { findProblems } from '../conditions.js';
import { counter, emptyForm, question, ROOT_ID, withQuestions, withSection } from '../testing/fixtures.js';
import { addQuestion, editForm, editQuestion } from './commands.js';
import { addSection, deleteSection, renameSection } from './sections.js';

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.value;
}

const rootList = (form: Form): string[] => (form.items[form.root] as Container).children;

describe('add a section', () => {
  it('T-SCT-001: a section is added at the end of the top container, with its title', () => {
    const base = withQuestions(emptyForm(), question('q-000001'));
    const added = must(addSection(base, { id: 'sect-000001', title: 'About you' }));
    expect(rootList(added.form)).toEqual(['q-000001', 'sect-000001']);
    expect(added.form.items['sect-000001']).toEqual({ id: 'sect-000001', kind: 'container', title: 'About you', children: [] });
    expect(added.id).toBe('sect-000001');
  });

  it('T-SCT-001: the title is optional and trimmed, an empty one is left out', () => {
    const none = must(addSection(emptyForm(), { id: 'sect-000001' }));
    expect('title' in (none.form.items['sect-000001'] as Container)).toBe(false);
    const trimmed = must(addSection(emptyForm(), { id: 'sect-000001', title: '  Trim  ' }));
    expect((trimmed.form.items['sect-000001'] as Container).title).toBe('Trim');
    const blank = must(addSection(emptyForm(), { id: 'sect-000001', title: '   ' }));
    expect('title' in (blank.form.items['sect-000001'] as Container)).toBe(false);
  });

  it('T-SCT-001: a section goes after a chosen item of the top container', () => {
    const base = withQuestions(emptyForm(), question('q-000001'), question('q-000002'));
    const added = must(addSection(base, { id: 'sect-000001', afterId: 'q-000001' }));
    expect(rootList(added.form)).toEqual(['q-000001', 'sect-000001', 'q-000002']);
  });

  it('T-SCT-001: after a question inside a section the new section goes behind that section', () => {
    const base = withSection(withQuestions(emptyForm(), question('q-000001')), 'sect-000001', 'A', question('q-000002'));
    const added = must(addSection(base, { id: 'sect-000002', afterId: 'q-000002' }));
    expect(rootList(added.form)).toEqual(['q-000001', 'sect-000001', 'sect-000002']);
  });

  it('T-SCT-001: an unknown place, a used id and a title over 200 characters are refused', () => {
    expect(addSection(emptyForm(), { afterId: 'nope-000001' })).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
    const base = withQuestions(emptyForm(), question('q-000001'));
    expect(addSection(base, { id: 'q-000001' })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(addSection(emptyForm(), { title: 'x'.repeat(201) })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
  });

  it('T-SCT-001: a made id comes from the id function', () => {
    const added = must(addSection(emptyForm(), {}, counter('sect')));
    expect(added.id).toBe('sect-000001');
  });

  it('T-SCT-001: the 51st section is E_LIMIT', () => {
    let form = emptyForm();
    const ids = counter('sect');
    for (let i = 0; i < 50; i++) form = must(addSection(form, {}, ids)).form;
    expect(addSection(form, {}, ids)).toMatchObject({ ok: false, code: 'E_LIMIT' });
  });

  it('T-SCT-001: the items that did not change are the same objects', () => {
    const base = withQuestions(emptyForm(), question('q-000001'));
    const added = must(addSection(base, { id: 'sect-000001' }));
    expect(added.form.items['q-000001']).toBe(base.items['q-000001']);
    expect(added.form.items[ROOT_ID]).not.toBe(base.items[ROOT_ID]);
  });

  it('T-SCT-001: a question can be added after a question that sits in a section', () => {
    const base = withSection(emptyForm(), 'sect-000001', 'A', question('q-000001'));
    const added = must(addQuestion(base, { type: 'email', id: 'q-000002', afterId: 'q-000001' }));
    expect((added.form.items['sect-000001'] as Container).children).toEqual(['q-000001', 'q-000002']);
  });
});

describe('choice limits and form settings', () => {
  const boxes = (): Form =>
    withQuestions(emptyForm(), question('q-000001', { type: 'checkboxes', options: [1, 2, 3].map((n) => ({ id: `opt-${n}-0001`, label: `O${n}`, value: `o${n}` })) }));
  const q = (form: Form): Question => form.items['q-000001'] as Question;

  it('T-TYP-003: min and max choices are set and removed with null', () => {
    const set = must(editQuestion(boxes(), 'q-000001', { minChoices: 1, maxChoices: 2 }));
    expect([q(set).minChoices, q(set).maxChoices]).toEqual([1, 2]);
    const cleared = must(editQuestion(set, 'q-000001', { minChoices: null, maxChoices: null }));
    expect('minChoices' in q(cleared) || 'maxChoices' in q(cleared)).toBe(false);
  });

  it('T-TYP-003: limits outside the options, min above max and limits on a radio are refused', () => {
    for (const patch of [{ minChoices: 0 }, { maxChoices: 4 }, { minChoices: 3, maxChoices: 2 }, { minChoices: 1.5 }]) {
      expect(editQuestion(boxes(), 'q-000001', patch)).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    }
    const radio = withQuestions(emptyForm(), question('q-000001', { type: 'radio', options: [{ id: 'opt-1-0001', label: 'A', value: 'a' }] }));
    expect(editQuestion(radio, 'q-000001', { maxChoices: 1 })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
  });

  it('T-TYP-003: taking an option away lowers a limit that is now too high', () => {
    const set = must(editQuestion(boxes(), 'q-000001', { minChoices: 2, maxChoices: 3 }));
    const fewer = must(editQuestion(set, 'q-000001', { options: [{ id: 'opt-1-0001', label: 'O1' }] }));
    expect([q(fewer).minChoices, q(fewer).maxChoices]).toEqual([1, 1]);
  });

  it('T-CLS-006: closing date and response limit are set, changed and removed with null', () => {
    const set = must(editForm(emptyForm(), { closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 200 }));
    expect([set.closesAt, set.maxAnswers]).toEqual(['2028-03-01T17:00:00.000Z', 200]);
    const cleared = must(editForm(set, { closesAt: null, maxAnswers: null }));
    expect('closesAt' in cleared || 'maxAnswers' in cleared).toBe(false);
  });

  it('T-CLS-006: a bad date or limit is refused', () => {
    for (const patch of [{ closesAt: 'tomorrow' }, { closesAt: '2101-01-01T00:00:00.000Z' }, { maxAnswers: 0 }, { maxAnswers: 10001 }, { maxAnswers: 2.5 }]) {
      expect(editForm(emptyForm(), patch)).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    }
  });

  it('T-SCT-001: questionCount counts questions in sections', () => {
    expect(questionCount(withSection(emptyForm(), 'sect-000001', 'A', question('q-000001'), question('q-000002')))).toBe(2);
  });
});

describe('rename and delete a section', () => {
  const sectioned = (): Form => withQuestions(withSection(withQuestions(emptyForm(), question('q-000001')), 'sect-000001', 'About', question('q-000002'), question('q-000003')), question('q-000004'));

  it('T-SCT-003: a new title is stored, trimmed, and an empty one removes the title', () => {
    const renamed = must(renameSection(sectioned(), 'sect-000001', '  Who you are  '));
    expect((renamed.items['sect-000001'] as Container).title).toBe('Who you are');
    const cleared = must(renameSection(renamed, 'sect-000001', ''));
    expect('title' in (cleared.items['sect-000001'] as Container)).toBe(false);
  });

  it('T-SCT-003: rename refuses a long title, a question and an unknown id', () => {
    expect(renameSection(sectioned(), 'sect-000001', 'x'.repeat(201))).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(renameSection(sectioned(), 'q-000001', 'Name')).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
    expect(renameSection(sectioned(), ROOT_ID, 'Name')).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
    expect(renameSection(sectioned(), 'nope-000001', 'Name')).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
  });

  it('T-SCT-003: deleting without its questions puts them into the top container in the place of the section, in order', () => {
    const base = sectioned();
    const done = must(deleteSection(base, 'sect-000001', { withQuestions: false }));
    expect(rootList(done)).toEqual(['q-000001', 'q-000002', 'q-000003', 'q-000004']);
    expect('sect-000001' in done.items).toBe(false);
    expect(done.items['q-000002']).toBe(base.items['q-000002']);
  });

  it('T-SCT-003: deleting with its questions removes them too', () => {
    const done = must(deleteSection(sectioned(), 'sect-000001', { withQuestions: true }));
    expect(rootList(done)).toEqual(['q-000001', 'q-000004']);
    expect(Object.keys(done.items).sort()).toEqual([ROOT_ID, 'q-000001', 'q-000004'].sort());
  });

  it('T-SCT-003: a question that depended on a deleted question stays, and findProblems reports it', () => {
    const base = withQuestions(sectioned(), question('q-000005', { condition: { questionId: 'q-000002', op: 'given' } }));
    const done = must(deleteSection(base, 'sect-000001', { withQuestions: true }));
    expect(done.items['q-000005']).toBeDefined();
    expect(findProblems(done).map((p) => p.rule)).toEqual(['condition-deleted']);
  });

  it('T-SCT-003: an empty section goes either way, and unknown ids are not found', () => {
    const empty = must(addSection(emptyForm(), { id: 'sect-000001' })).form;
    expect(rootList(must(deleteSection(empty, 'sect-000001', { withQuestions: false })))).toEqual([]);
    expect(deleteSection(empty, 'q-000001', { withQuestions: true })).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
    expect(deleteSection(empty, ROOT_ID, { withQuestions: true })).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
  });

  it('T-SCT-003: the frozen names of deleted questions stay in the form', () => {
    const base = { ...sectioned(), frozenNames: { 'q-000002': { dataName: 'kept' } } };
    expect(must(deleteSection(base, 'sect-000001', { withQuestions: true })).frozenNames).toEqual(base.frozenNames);
  });
});
