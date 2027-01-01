import { describe, expect, it } from 'vitest';
import { moveItem } from '../editor/move.js';
import { editForm, editQuestion } from '../editor/commands.js';
import { addSection, renameSection } from '../editor/sections.js';
import type { Form } from '../format/types.js';
import { emptyForm, question, ROOT_ID, withQuestions, withSection } from '../testing/fixtures.js';
import { describeChanges, diffForms } from './index.js';

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.value;
}

const four = (): Form => withQuestions(emptyForm(), question('q-000001'), question('q-000002'), question('q-000003'), question('q-000004'));
const ids = (list: { id: string }[]): string[] => list.map((x) => x.id);

describe('diffForms', () => {
  it('T-HIS-005: the same form has no difference', () => {
    expect(diffForms(four(), four())).toEqual({ added: [], removed: [], changed: [], moved: [], settings: [] });
  });

  it('T-HIS-005: added and removed items carry the id, the kind and the label', () => {
    const before = four();
    const added = withQuestions(before, question('q-000005', { label: 'Fifth' }));
    expect(diffForms(before, added).added).toEqual([{ id: 'q-000005', kind: 'question', label: 'Fifth' }]);
    expect(diffForms(added, before).removed).toEqual([{ id: 'q-000005', kind: 'question', label: 'Fifth' }]);
  });

  it('T-HIS-005: a section is named by its title, or by a fixed word when it has none', () => {
    const base = four();
    const titled = must(addSection(base, { id: 'sect-000001', title: 'About you' })).form;
    const bare = must(addSection(base, { id: 'sect-000001' })).form;
    expect(diffForms(base, titled).added).toEqual([{ id: 'sect-000001', kind: 'section', label: 'About you' }]);
    expect(diffForms(base, bare).added[0]?.label).toBe('Untitled section');
  });

  it('T-HIS-005: a change names the fields that changed', () => {
    const base = withQuestions(emptyForm(), question('q-000001', { type: 'checkboxes', options: [{ id: 'opt-1-0001', label: 'A', value: 'a' }, { id: 'opt-2-0001', label: 'B', value: 'b' }] }), question('q-000002'));
    const edit = (patch: Parameters<typeof editQuestion>[2]): string[] => diffForms(base, must(editQuestion(base, 'q-000001', patch))).changed.flatMap((c) => c.fields);
    expect(edit({ label: 'New label' })).toEqual(['label']);
    expect(edit({ help: 'Help' })).toEqual(['help']);
    expect(edit({ required: true })).toEqual(['required']);
    expect(edit({ options: [{ id: 'opt-1-0001', label: 'A' }] })).toEqual(['options']);
    expect(edit({ condition: { questionId: 'q-000002', op: 'given' } })).toEqual(['condition']);
    expect(edit({ maxChoices: 1 })).toEqual(['limits']);
  });

  it('T-HIS-005: a changed type and a changed section title are named', () => {
    const base = withSection(withQuestions(emptyForm(), question('q-000001')), 'sect-000001', 'Old');
    const typed = { ...base, items: { ...base.items, 'q-000001': { ...question('q-000001'), type: 'longText' as const } } };
    expect(diffForms(base, typed).changed).toEqual([{ id: 'q-000001', kind: 'question', label: 'Label of q-000001', fields: ['type'] }]);
    const renamed = must(renameSection(base, 'sect-000001', 'New'));
    expect(diffForms(base, renamed).changed).toEqual([{ id: 'sect-000001', kind: 'section', label: 'New', fields: ['title'] }]);
  });

  it('T-HIS-005: a change of the data name alone is not listed, it follows the label', () => {
    const base = four();
    const renamed = { ...base, items: { ...base.items, 'q-000001': { ...question('q-000001'), dataName: 'other' } } };
    expect(diffForms(base, renamed).changed).toEqual([]);
  });

  it('T-HIS-005: moving one question to the end lists that question only', () => {
    const base = four();
    const after = must(moveItem(base, 'q-000001', { containerId: ROOT_ID, index: 3 }));
    expect(ids(diffForms(base, after).moved)).toEqual(['q-000001']);
    const up = must(moveItem(base, 'q-000004', { containerId: ROOT_ID, index: 0 }));
    expect(ids(diffForms(base, up).moved)).toEqual(['q-000004']);
  });

  it('T-HIS-005: moving a question into a section lists it as moved, not the section', () => {
    const base = withSection(withQuestions(emptyForm(), question('q-000001'), question('q-000002')), 'sect-000001', 'S');
    const after = must(moveItem(base, 'q-000001', { containerId: 'sect-000001', index: 0 }));
    expect(ids(diffForms(base, after).moved)).toEqual(['q-000001']);
  });

  it('T-HIS-005: an item that was added next to a move is added only, and a removed one is removed only', () => {
    const base = four();
    const after = withQuestions(must(moveItem(base, 'q-000001', { containerId: ROOT_ID, index: 3 })), question('q-000005'));
    const diff = diffForms(base, after);
    expect([ids(diff.added), ids(diff.moved)]).toEqual([['q-000005'], ['q-000001']]);
  });

  it('T-HIS-005: the settings of the form are named', () => {
    const base = four();
    const after = must(editForm(base, { title: 'Other', description: 'Hi', closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 5 }));
    expect(diffForms(base, after).settings).toEqual(['title', 'description', 'closing date', 'answer limit']);
  });

  it('T-HIS-005: with no form before, everything is added', () => {
    const diff = diffForms(undefined, four());
    expect(ids(diff.added)).toEqual(['q-000001', 'q-000002', 'q-000003', 'q-000004']);
    expect(diff.settings).toEqual([]);
  });
});

describe('describeChanges', () => {
  it('T-HIS-001: counts in words, in a fixed order', () => {
    const base = four();
    const after = withQuestions(must(moveItem(base, 'q-000001', { containerId: ROOT_ID, index: 3 })), question('q-000005'), question('q-000006'));
    expect(describeChanges(base, after)).toEqual(['2 questions added', '1 moved']);
  });

  it('T-HIS-001: one is singular, and every kind of change has its words', () => {
    const base = withSection(four(), 'sect-000001', 'S', question('q-000007'));
    let after = must(editQuestion(base, 'q-000001', { label: 'Changed' }));
    after = must(editQuestion(after, 'q-000002', { required: true }));
    after = must(editForm(after, { title: 'Other title' }));
    after = must(addSection(after, { id: 'sect-000002' })).form;
    const { 'q-000003': _gone, ...items } = after.items;
    const root = after.items[ROOT_ID];
    if (root?.kind !== 'container') throw new Error('setup');
    after = { ...after, items: { ...items, [ROOT_ID]: { ...root, children: root.children.filter((c) => c !== 'q-000003') } } };
    expect(describeChanges(base, after)).toEqual(['1 section added', '1 question removed', '2 changed', 'title changed']);
  });

  it('T-HIS-001: removed and added sections, plural settings', () => {
    const base = four();
    const two = must(addSection(must(addSection(base, { id: 'sect-000001' })).form, { id: 'sect-000002' })).form;
    expect(describeChanges(base, two)).toEqual(['2 sections added']);
    expect(describeChanges(two, base)).toEqual(['2 sections removed']);
    const after = must(editForm(base, { description: 'Hi', closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 3 }));
    expect(describeChanges(base, after)).toEqual(['description changed', 'closing date changed', 'answer limit changed']);
  });

  it('T-HIS-001: no difference gives no words', () => {
    expect(describeChanges(four(), four())).toEqual([]);
  });

  it('T-HIS-001: with no form before, the words count what the form holds', () => {
    expect(describeChanges(undefined, four())).toEqual(['4 questions added']);
  });
});
