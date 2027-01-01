import { describe, expect, it } from 'vitest';
import { countLabel, questionCount } from '../format/limits.js';
import type { Form, Question } from '../format/types.js';
import { publishForm } from '../publish.js';
import { counter, emptyForm, formWithCount, question, ROOT_ID, withQuestions } from '../testing/fixtures.js';
import { addQuestion, copyQuestion, deleteQuestion, editForm, editQuestion, moveQuestion } from './commands.js';

function order(form: { items: Record<string, unknown> }, rootId = ROOT_ID): string[] {
  const root = form.items[rootId] as { children: string[] };
  return root.children;
}

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.value;
}

describe('editor commands', () => {
  it('T-QST-001: each of the five types can be added and gets a data name', () => {
    const ids = counter('new');
    let form = emptyForm();
    for (const type of ['shortText', 'longText', 'email', 'radio', 'checkboxes']) {
      const added = must(addQuestion(form, { type }, ids));
      form = added.form;
      const q = form.items[added.id] as Question;
      expect(q.type).toBe(type);
      expect(q.dataName).toMatch(/^[a-z][a-z0-9_]{0,63}$/);
    }
    expect(order(form)).toHaveLength(5);
    expect(questionCount(form)).toBe(5);
  });

  it('T-QST-001: a sixth type is refused with E_VALIDATION', () => {
    const result = addQuestion(emptyForm(), { type: 'signature' });
    expect(!result.ok && result.code).toBe('E_VALIDATION');
  });

  it('T-QST-001: choice questions start with two options that have ids', () => {
    const added = must(addQuestion(emptyForm(), { type: 'radio' }, counter('new')));
    const q = added.form.items[added.id] as Question;
    expect(q.options).toHaveLength(2);
    expect(new Set(q.options?.map((o) => o.id)).size).toBe(2);
  });

  it('T-QST-001: a question can be added after a given question', () => {
    const base = withQuestions(emptyForm(), question('q-000001'), question('q-000002'));
    const added = must(addQuestion(base, { type: 'email', id: 'q-000003', afterId: 'q-000001' }));
    expect(order(added.form)).toEqual(['q-000001', 'q-000003', 'q-000002']);
    expect(addQuestion(base, { type: 'email', afterId: 'nope-000001' }).ok).toBe(false);
  });

  it('T-QST-002: label, help, required and options change, option ids stay', () => {
    const ids = counter('new');
    const added = must(addQuestion(emptyForm(), { type: 'radio', id: 'q-000001' }, ids));
    const before = added.form.items['q-000001'] as Question;
    const first = before.options?.[0];
    const edited = must(
      editQuestion(added.form, 'q-000001', { label: 'Main dish', help: 'Pick one', required: true, options: [{ id: first?.id ?? '', label: 'Soup' }, { label: 'Salad' }] }, ids),
    );
    const q = edited.items['q-000001'] as Question;
    expect(q).toMatchObject({ label: 'Main dish', help: 'Pick one', required: true });
    expect(q.options?.map((o) => o.label)).toEqual(['Soup', 'Salad']);
    expect(q.options?.[0]?.id).toBe(first?.id);
    expect(q.options?.[1]?.id).toMatch(/^new-/);
  });

  it('T-QST-002: help and condition can be removed with null', () => {
    const base = withQuestions(emptyForm(), question('q-000001', { help: 'x' }), question('q-000002', { condition: { questionId: 'q-000001', op: 'given' } }));
    const a = must(editQuestion(base, 'q-000001', { help: null }));
    expect('help' in (a.items['q-000001'] as Question)).toBe(false);
    const b = must(editQuestion(base, 'q-000002', { condition: null }));
    expect('condition' in (b.items['q-000002'] as Question)).toBe(false);
    const c = must(editQuestion(base, 'q-000002', { condition: { questionId: 'q-000001', op: 'oneOf', values: ['a'] } }));
    expect((c.items['q-000002'] as Question).condition).toEqual({ questionId: 'q-000001', op: 'oneOf', values: ['a'] });
  });

  it('T-QST-002: options are refused on a text question, an empty label too, and a missing id is E_NOT_FOUND', () => {
    const base = withQuestions(emptyForm(), question('q-000001'));
    const r1 = editQuestion(base, 'q-000001', { options: [{ label: 'x' }] });
    expect(!r1.ok && r1.code).toBe('E_VALIDATION');
    const r2 = editQuestion(base, 'q-000001', { label: '   ' });
    expect(!r2.ok && r2.code).toBe('E_VALIDATION');
    const r3 = editQuestion(base, 'nope-000001', { label: 'x' });
    expect(!r3.ok && r3.code).toBe('E_NOT_FOUND');
    const r4 = editQuestion(base, ROOT_ID, { label: 'x' });
    expect(!r4.ok && r4.code).toBe('E_NOT_FOUND');
  });

  it('T-QST-002: the form title and description change', () => {
    const f = must(editForm(emptyForm(), { title: 'Dinner', description: 'For Friday' }));
    expect(f).toMatchObject({ title: 'Dinner', description: 'For Friday' });
    const g = must(editForm(f, { description: null }));
    expect('description' in g).toBe(false);
    expect(editForm(f, { title: ' ' }).ok).toBe(false);
  });

  it('T-QST-003: two questions with the same label get data names that differ by a number', () => {
    const ids = counter('new');
    let form = emptyForm();
    for (let i = 0; i < 2; i++) {
      const added = must(addQuestion(form, { type: 'shortText', label: 'Name' }, ids));
      form = added.form;
    }
    const names = order(form).map((id) => (form.items[id] as Question).dataName);
    expect(names).toEqual(['name', 'name_2']);
  });

  it('T-QST-003: before the first publish a new label gives a new data name, after it the name stays', () => {
    const base = must(addQuestion(emptyForm(), { type: 'shortText', label: 'Name', id: 'q-000001' })).form;
    const renamed = must(editQuestion(base, 'q-000001', { label: 'Full name' }));
    expect((renamed.items['q-000001'] as Question).dataName).toBe('full_name');
    const published = { ...renamed, status: 'published' as const, publishedVersion: 1, frozenNames: { 'q-000001': { dataName: 'full_name' } } };
    const again = must(editQuestion(published, 'q-000001', { label: 'Surname' }));
    expect((again.items['q-000001'] as Question).dataName).toBe('full_name');
  });

  it('T-QST-003: adding a question with an id that is already frozen gives it back its own frozen name', () => {
    const form: Form = { ...emptyForm(), publishedVersion: 1, frozenNames: { 'q-000001': { dataName: 'mail' } } };
    const added = must(addQuestion(form, { type: 'email', label: 'Mail', id: 'q-000001' }));
    expect((added.form.items['q-000001'] as Question).dataName).toBe('mail');
  });

  it('T-QST-004: a copy stands right after the original with new ids and no link from others', () => {
    const ids = counter('new');
    const base0 = must(addQuestion(emptyForm(), { type: 'checkboxes', id: 'q-000001', label: 'Toppings' }, ids)).form;
    const base1 = must(editQuestion(base0, 'q-000001', { options: [{ label: 'A' }, { label: 'B' }, { label: 'C' }] }, ids));
    const base = withQuestions(base1, question('q-000009', { condition: { questionId: 'q-000001', op: 'given' } }));
    const copied = must(copyQuestion(base, 'q-000001', ids));
    expect(order(copied.form)).toEqual(['q-000001', copied.id, 'q-000009']);
    const original = copied.form.items['q-000001'] as Question;
    const copy = copied.form.items[copied.id] as Question;
    expect(copy.options?.map((o) => o.label)).toEqual(['A', 'B', 'C']);
    const originalIds = new Set(original.options?.map((o) => o.id));
    for (const o of copy.options ?? []) expect(originalIds.has(o.id)).toBe(false);
    expect(copy.id).not.toBe(original.id);
    expect(copy.dataName).not.toBe(original.dataName);
    expect(copied.form.items['q-000009']).toBe(base.items['q-000009']);
    expect(copy.label).toBe(original.label);
  });

  it('T-QST-004: a missing question cannot be copied, and a copy at 100 questions is E_LIMIT', () => {
    expect(copyQuestion(emptyForm(), 'nope-000001').ok).toBe(false);
    const full = formWithCount(100);
    const result = copyQuestion(full, 'q-000001');
    expect(!result.ok && result.code).toBe('E_LIMIT');
  });

  it('T-QST-005: a deleted question is removed from its list and from the items', () => {
    const base = withQuestions(emptyForm(), question('q-000001'), question('q-000002', { condition: { questionId: 'q-000001', op: 'given' } }));
    const after = must(deleteQuestion(base, 'q-000001'));
    expect(order(after)).toEqual(['q-000002']);
    expect(after.items['q-000001']).toBeUndefined();
    expect(after.items['q-000002']).toBe(base.items['q-000002']);
    expect(deleteQuestion(base, 'nope-000001').ok).toBe(false);
    expect(deleteQuestion(base, ROOT_ID).ok).toBe(false);
  });

  it('T-QST-006: moving one question down changes only the list of ids', () => {
    const base = withQuestions(emptyForm(), question('q-000001'), question('q-000002'), question('q-000003'));
    const moved = must(moveQuestion(base, 'q-000001', 1));
    expect(order(moved)).toEqual(['q-000002', 'q-000001', 'q-000003']);
    for (const id of ['q-000001', 'q-000002', 'q-000003']) expect(moved.items[id]).toBe(base.items[id]);
    expect(moved.title).toBe(base.title);
  });

  it('T-QST-006: moving the last one down is refused, up works, and the same place changes nothing', () => {
    const base = withQuestions(emptyForm(), question('q-000001'), question('q-000002'), question('q-000003'));
    const down = moveQuestion(base, 'q-000003', 3);
    expect(!down.ok && down.code).toBe('E_VALIDATION');
    expect(moveQuestion(base, 'q-000001', -1).ok).toBe(false);
    expect(order(must(moveQuestion(base, 'q-000003', 0)))).toEqual(['q-000003', 'q-000001', 'q-000002']);
    expect(must(moveQuestion(base, 'q-000002', 1))).toBe(base);
    expect(moveQuestion(base, 'nope-000001', 0).ok).toBe(false);
    expect(moveQuestion(base, 'q-000001', 1.5).ok).toBe(false);
  });

  it('T-QST-008: the count shows from 80 and adding stops at 100', () => {
    expect(countLabel(formWithCount(79))).toBeUndefined();
    expect(countLabel(formWithCount(80))).toBe('80 of 100 questions');
    expect(countLabel(formWithCount(100))).toBe('100 of 100 questions');
    const added = must(addQuestion(formWithCount(79), { type: 'shortText' }));
    expect(countLabel(added.form)).toBe('80 of 100 questions');
    const almost = must(addQuestion(formWithCount(99), { type: 'shortText' }));
    expect(questionCount(almost.form)).toBe(100);
    const refused = addQuestion(formWithCount(100), { type: 'shortText' });
    expect(!refused.ok && refused.code).toBe('E_LIMIT');
  });

  const NOW = '2027-01-01T10:00:00.000Z';

  function publish(form: Form): Form {
    const r = publishForm(form, NOW);
    if (!r.ok) throw new Error(`publish refused: ${r.code}`);
    return r.value.form;
  }

  function dataNameOf(form: Form, id: string): string {
    return (form.items[id] as Question).dataName;
  }

  function optionsOf(form: Form, id: string): { label: string; value: string }[] {
    return ((form.items[id] as Question).options ?? []).map((o) => ({ label: o.label, value: o.value }));
  }

  it('T-QST-010: a question added after the first publish follows its label until it is published itself', () => {
    const ids = counter('new');
    const first = publish(must(addQuestion(emptyForm(), { type: 'shortText', label: 'Name', id: 'q-000001' }, ids)).form);
    const added = must(addQuestion(first, { type: 'shortText', label: 'Phone', id: 'q-000002' }, ids)).form;
    expect(dataNameOf(added, 'q-000002')).toBe('phone');
    const renamed = must(editQuestion(added, 'q-000002', { label: 'Mobile phone' }));
    expect(dataNameOf(renamed, 'q-000002')).toBe('mobile_phone');
    expect(dataNameOf(renamed, 'q-000001')).toBe('name');
    const second = publish(renamed);
    const later = must(editQuestion(second, 'q-000002', { label: 'Cell' }));
    expect(dataNameOf(later, 'q-000002')).toBe('mobile_phone');
    const oldOne = must(editQuestion(second, 'q-000001', { label: 'Surname' }));
    expect(dataNameOf(oldOne, 'q-000001')).toBe('name');
  });

  it('T-QST-011: a name published for a question that was deleted is not given to a new question', () => {
    const ids = counter('new');
    const first = publish(must(addQuestion(emptyForm(), { type: 'email', label: 'Mail', id: 'q-000001' }, ids)).form);
    const deleted = must(deleteQuestion(first, 'q-000001'));
    const again = must(addQuestion(deleted, { type: 'email', label: 'Mail', id: 'q-000002' }, ids));
    expect(dataNameOf(again.form, 'q-000002')).toBe('mail_2');
    const third = must(addQuestion(again.form, { type: 'email', label: 'Mail', id: 'q-000003' }, ids));
    expect(dataNameOf(third.form, 'q-000003')).toBe('mail_3');
  });

  it('T-QST-011: a rename or a copy also avoids a name frozen for another question', () => {
    const ids = counter('new');
    const first = publish(withQuestions(emptyForm(), question('q-000001', { label: 'Mail', dataName: 'mail' }), question('q-000002', { label: 'Other', dataName: 'other' })));
    const deleted = must(deleteQuestion(first, 'q-000001'));
    const renamed = must(addQuestion(deleted, { type: 'shortText', label: 'Something', id: 'q-000003' }, ids));
    const edited = must(editQuestion(renamed.form, 'q-000003', { label: 'Mail' }));
    expect(dataNameOf(edited, 'q-000003')).toBe('mail_2');
    const copied = must(copyQuestion(deleted, 'q-000002', ids));
    expect(dataNameOf(copied.form, copied.id)).toBe('other_2');
  });

  it('T-QST-011: a frozen question that is edited keeps its own name and does not count against itself', () => {
    const first = publish(withQuestions(emptyForm(), question('q-000001', { label: 'Mail', dataName: 'mail' })));
    expect(dataNameOf(must(editQuestion(first, 'q-000001', { label: 'Mail' })), 'q-000001')).toBe('mail');
  });

  it('T-QST-012: option values come from the labels, may start with a digit and are unique in the question', () => {
    const ids = counter('new');
    const added = must(addQuestion(emptyForm(), { type: 'radio', label: 'Age', id: 'q-000001' }, ids)).form;
    expect(optionsOf(added, 'q-000001')).toEqual([{ label: 'Option 1', value: 'option_1' }, { label: 'Option 2', value: 'option_2' }]);
    const edited = must(editQuestion(added, 'q-000001', { options: [{ label: '18 or over' }, { label: 'Under 18' }, { label: 'Under 18' }] }, ids));
    expect(optionsOf(edited, 'q-000001')).toEqual([
      { label: '18 or over', value: '18_or_over' },
      { label: 'Under 18', value: 'under_18' },
      { label: 'Under 18', value: 'under_18_2' },
    ]);
  });

  it('T-QST-012: before the first publish an option value follows its label', () => {
    const ids = counter('new');
    const added = must(addQuestion(emptyForm(), { type: 'checkboxes', label: 'Toppings', id: 'q-000001' }, ids)).form;
    const [a, b] = (added.items['q-000001'] as Question).options ?? [];
    const edited = must(editQuestion(added, 'q-000001', { options: [{ id: a?.id ?? '', label: 'Cheese' }, { id: b?.id ?? '', label: 'Olives' }] }, ids));
    expect(optionsOf(edited, 'q-000001')).toEqual([{ label: 'Cheese', value: 'cheese' }, { label: 'Olives', value: 'olives' }]);
    const again = must(editQuestion(edited, 'q-000001', { options: [{ id: a?.id ?? '', label: 'Ham' }, { id: b?.id ?? '', label: 'Olives' }] }, ids));
    expect(optionsOf(again, 'q-000001')).toEqual([{ label: 'Ham', value: 'ham' }, { label: 'Olives', value: 'olives' }]);
  });

  it('T-QST-012: after the publish the value stays, a deleted value is never used again, a new option follows its label', () => {
    const ids = counter('new');
    const added = must(addQuestion(emptyForm(), { type: 'radio', label: 'Age', id: 'q-000001' }, ids)).form;
    const set = must(editQuestion(added, 'q-000001', { options: [{ id: 'opt-adult-01', label: '18 or over' }, { id: 'opt-minor-01', label: 'Under 18' }] }, ids));
    const first = publish(set);
    const relabelled = must(editQuestion(first, 'q-000001', { options: [{ id: 'opt-adult-01', label: 'Adult' }, { id: 'opt-minor-01', label: 'Under 18' }] }, ids));
    expect(optionsOf(relabelled, 'q-000001')).toEqual([{ label: 'Adult', value: '18_or_over' }, { label: 'Under 18', value: 'under_18' }]);
    const removed = must(editQuestion(relabelled, 'q-000001', { options: [{ id: 'opt-adult-01', label: 'Adult' }] }, ids));
    const back = must(editQuestion(removed, 'q-000001', { options: [{ id: 'opt-adult-01', label: 'Adult' }, { label: 'Under 18' }] }, ids));
    expect(optionsOf(back, 'q-000001')).toEqual([{ label: 'Adult', value: '18_or_over' }, { label: 'Under 18', value: 'under_18_2' }]);
    const renamed = must(editQuestion(back, 'q-000001', { options: [{ id: 'opt-adult-01', label: 'Adult' }, { id: (back.items['q-000001'] as Question).options?.[1]?.id ?? '', label: 'Minor' }] }, ids));
    expect(optionsOf(renamed, 'q-000001')[1]).toEqual({ label: 'Minor', value: 'minor' });
    const second = publish(renamed);
    const later = must(editQuestion(second, 'q-000001', { options: [{ id: 'opt-adult-01', label: 'Adult' }, { id: (back.items['q-000001'] as Question).options?.[1]?.id ?? '', label: 'Kid' }] }, ids));
    expect(optionsOf(later, 'q-000001')[1]).toEqual({ label: 'Kid', value: 'minor' });
  });

  it('T-QST-012: a copy gets values from its own labels and is not frozen', () => {
    const ids = counter('new');
    const added = must(addQuestion(emptyForm(), { type: 'radio', label: 'Age', id: 'q-000001' }, ids)).form;
    const set = must(editQuestion(added, 'q-000001', { options: [{ label: '18 or over' }, { label: 'Under 18' }] }, ids));
    const copied = must(copyQuestion(publish(set), 'q-000001', ids));
    expect(optionsOf(copied.form, copied.id)).toEqual([{ label: '18 or over', value: '18_or_over' }, { label: 'Under 18', value: 'under_18' }]);
    const renamed = must(editQuestion(copied.form, copied.id, { label: 'Other' }));
    expect(dataNameOf(renamed, copied.id)).toBe('other');
  });
});
