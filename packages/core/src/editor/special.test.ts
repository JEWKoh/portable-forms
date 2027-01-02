import { describe, expect, it } from 'vitest';
import { getContainer, getQuestion, orderedQuestionIds } from '../format/access.js';
import { MAX_CLOSING, MAX_INFO_TEXT, MAX_INFO_TEXTS, MAX_QUESTIONS } from '../format/limits.js';
import type { Container, Form } from '../format/types.js';
import { checkForm } from '../format/validate.js';
import { counter, emptyForm, formWithCount, info, ROOT_ID, wizardForm } from '../testing/fixtures.js';
import { editForm } from './commands.js';
import { History } from './history.js';
import { addDeclarationPage, addInfoText, deleteInfoText, editInfoText } from './special.js';

function must<T>(r: { ok: true; value: T } | { ok: false; code: string; problems?: unknown }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.problems)}`);
  return r.value;
}
const childrenOf = (form: Form, id: string): string[] => (form.items[id] as Container).children;

describe('T-INF-001: the commands of an information text (F-INF-01)', () => {
  it('adds a text at the end of the top container, and the form stays valid', () => {
    const added = must(addInfoText(formWithCount(1), { text: '  Bring your card.  ' }, counter('new')));
    expect(added.form.items[added.id]).toEqual(info(added.id, 'Bring your card.'));
    expect(childrenOf(added.form, ROOT_ID)).toEqual(['q-000001', added.id]);
    expect(checkForm(added.form).ok).toBe(true);
    expect(orderedQuestionIds(added.form)).toEqual(['q-000001']);
  });

  it('adds a text in a Page, and right behind an item', () => {
    const form = wizardForm();
    const inPage = must(addInfoText(form, { text: 'Note', containerId: 'page-000001' }, counter('new')));
    expect(childrenOf(inPage.form, 'page-000001')).toEqual(['q-000001', 'q-000002', inPage.id]);
    const behind = must(addInfoText(form, { text: 'Note', afterId: 'q-000001' }, counter('new')));
    expect(childrenOf(behind.form, 'page-000001')).toEqual(['q-000001', behind.id, 'q-000002']);
    expect(checkForm(behind.form).ok).toBe(true);
  });

  it('refuses a place where a text does not fit, an empty or too long text, a used id and a missing place', () => {
    expect(addInfoText(wizardForm(), { text: 'x' }, counter('new'))).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(addInfoText(wizardForm(true), { text: 'x', containerId: 'stage-000001' }, counter('new'))).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(addInfoText(emptyForm(), { text: '   ' })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(addInfoText(emptyForm(), { text: 'x'.repeat(MAX_INFO_TEXT + 1) })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(addInfoText(formWithCount(1), { text: 'x', id: 'q-000001' })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(addInfoText(emptyForm(), { text: 'x', containerId: 'gone-000001' })).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
    expect(addInfoText(emptyForm(), { text: 'x', afterId: 'gone-000001' })).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
  });

  it('refuses the 51st text with E_LIMIT', () => {
    const ids = counter('new');
    let form = emptyForm();
    for (let i = 0; i < MAX_INFO_TEXTS; i++) form = must(addInfoText(form, { text: 'x' }, ids)).form;
    expect(addInfoText(form, { text: 'x' }, ids)).toMatchObject({ ok: false, code: 'E_LIMIT' });
  });

  it('edits and deletes a text, and refuses another kind of item', () => {
    const added = must(addInfoText(formWithCount(1), { text: 'Old' }, counter('new')));
    const edited = must(editInfoText(added.form, added.id, 'New words'));
    expect(edited.items[added.id]).toEqual(info(added.id, 'New words'));
    expect(editInfoText(added.form, added.id, '')).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(editInfoText(added.form, 'q-000001', 'x')).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
    const gone = must(deleteInfoText(added.form, added.id));
    expect(Object.hasOwn(gone.items, added.id)).toBe(false);
    expect(childrenOf(gone, ROOT_ID)).toEqual(['q-000001']);
    expect(deleteInfoText(added.form, 'q-000001')).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
  });

  it('undo takes a text back and redo puts it again', () => {
    const before = formWithCount(1);
    const after = must(addInfoText(before, { text: 'Note' }, counter('new'))).form;
    const history = new History();
    history.record(before, after);
    expect(history.undo(after)).toEqual(before);
    expect(history.redo(before)).toEqual(after);
  });
});

describe('T-DCL-001: the declaration Page command (F-DCL-01, D-84)', () => {
  const wizard = (): Form => wizardForm();

  it('makes a Page with the words, a required "I agree", and a required Full name and a Date when asked', () => {
    const made = must(addDeclarationPage(wizard(), { text: 'I declare that this is true.', fullName: true, date: true }, counter('new')));
    const page = getContainer(made.form, made.id) as Container;
    expect(page).toMatchObject({ level: 'page', declaration: true, title: 'Declaration' });
    expect(childrenOf(made.form, ROOT_ID).at(-1)).toBe(made.id);
    const [text, ...rest] = page.children;
    expect(made.form.items[text as string]).toMatchObject({ kind: 'info', text: 'I declare that this is true.' });
    const questions = rest.map((id) => getQuestion(made.form, id));
    expect(questions.map((q) => [q?.type, q?.label, q?.required])).toEqual([
      ['agree', 'I agree', true],
      ['shortText', 'Full name', true],
      ['date', 'Date', true],
    ]);
    expect(new Set(questions.map((q) => q?.dataName)).size).toBe(3);
    expect(checkForm(made.form).ok).toBe(true);
  });

  it('with neither option it holds the words and "I agree" only, and the title can be chosen', () => {
    const made = must(addDeclarationPage(wizard(), { text: 'I confirm.', title: 'Your promise' }, counter('new')));
    const page = getContainer(made.form, made.id) as Container;
    expect(page.title).toBe('Your promise');
    expect(page.children).toHaveLength(2);
    expect(getQuestion(made.form, page.children[1] as string)).toMatchObject({ type: 'agree', required: true });
  });

  it('data names do not collide with those that are in use or frozen', () => {
    const form: Form = { ...wizard(), frozenNames: { 'q-gone-0001': { dataName: 'full_name' } } };
    const base = must(addDeclarationPage(form, { text: 'x', fullName: true }, counter('first')));
    const again = must(addDeclarationPage(base.form, { text: 'y', fullName: true }, counter('second')));
    const names = orderedQuestionIds(again.form).map((id) => getQuestion(again.form, id)?.dataName);
    expect(new Set(names).size).toBe(names.length);
    expect(names).not.toContain('full_name');
    expect(checkForm(again.form).ok).toBe(true);
  });

  it('is only made in a Wizard, and not over the limits', () => {
    expect(addDeclarationPage(emptyForm(), { text: 'x' }, counter('new'))).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(addDeclarationPage(wizard(), { text: '' }, counter('new'))).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    const many = formWithCountInWizard(MAX_QUESTIONS);
    expect(addDeclarationPage(many, { text: 'x' }, counter('new'))).toMatchObject({ ok: false, code: 'E_LIMIT' });
  });

  it('with Stages the Page goes into the last Stage', () => {
    const made = must(addDeclarationPage(wizardForm(true), { text: 'x' }, counter('new')));
    expect(childrenOf(made.form, 'stage-000002').at(-1)).toBe(made.id);
    expect(checkForm(made.form).ok).toBe(true);
  });

  it('undo takes the whole Page back in one step', () => {
    const before = wizard();
    const after = must(addDeclarationPage(before, { text: 'x', fullName: true }, counter('new'))).form;
    const history = new History();
    history.record(before, after);
    expect(history.undo(after)).toEqual(before);
  });
});

function formWithCountInWizard(n: number): Form {
  const base = formWithCount(n);
  const page = { id: 'page-000001', kind: 'container' as const, level: 'page' as const, title: 'All', children: (base.items[ROOT_ID] as Container).children };
  return { ...base, layout: 'wizard', items: { ...base.items, 'page-000001': page, [ROOT_ID]: { id: ROOT_ID, kind: 'container', children: ['page-000001'] } } };
}

describe('T-INF-001: the closing text and the review switch (F-INF-01, D-86)', () => {
  it('sets, trims and clears the closing text', () => {
    const set = must(editForm(emptyForm(), { closing: '  We will write to you.  ' }));
    expect(set.closing).toBe('We will write to you.');
    expect('closing' in must(editForm(set, { closing: null }))).toBe(false);
    expect('closing' in must(editForm(set, { closing: '  ' }))).toBe(false);
    expect(editForm(emptyForm(), { closing: 'x'.repeat(MAX_CLOSING + 1) })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
  });

  it('switches the review off, and back on by removing the setting', () => {
    const off = must(editForm(wizardForm(), { review: false }));
    expect(off.review).toBe(false);
    const on = must(editForm(off, { review: true }));
    expect('review' in on).toBe(false);
  });

  it('undo takes the closing text and the switch back', () => {
    const before = wizardForm();
    const after = must(editForm(must(editForm(before, { closing: 'Done.' })), { review: false }));
    const history = new History();
    history.record(before, after);
    expect(history.undo(after)).toEqual(before);
    expect(history.redo(before)).toEqual(after);
  });
});
