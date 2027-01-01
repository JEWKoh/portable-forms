import { describe, expect, it } from 'vitest';
import { formWithCount, emptyForm, question, surveyForm, withQuestions } from '../testing/fixtures.js';
import type { Form } from './types.js';
import { parseForm, validateForm } from './validate.js';

function problems(form: unknown): string[] {
  return validateForm(form as Form).map((p) => `${p.path}:${p.rule}`);
}

describe('form check', () => {
  it('a good form has no problems and parses', () => {
    expect(validateForm(surveyForm())).toEqual([]);
    expect(parseForm(surveyForm())).toEqual({ ok: true, value: surveyForm() });
  });

  it('101 questions is E_LIMIT', () => {
    const result = parseForm(formWithCount(101));
    expect(!result.ok && result.code).toBe('E_LIMIT');
    expect(parseForm(formWithCount(100)).ok).toBe(true);
  });

  it('a newer format is E_FORMAT_TOO_NEW and is not parsed further', () => {
    const result = parseForm({ ...emptyForm(), formatVersion: 2 });
    expect(!result.ok && result.code).toBe('E_FORMAT_TOO_NEW');
  });

  it('text with NUL is E_BAD_REQUEST, before any other rule', () => {
    const form = surveyForm();
    const bad = { ...form, title: 'a\u0000b' };
    const result = parseForm(bad);
    expect(!result.ok && result.code).toBe('E_BAD_REQUEST');
  });

  it('an old format is converted and then checked', () => {
    const result = parseForm({ id: 'form-000001', title: 'T', questions: [{ id: 'q-000001', type: 'text', label: 'Name' }] });
    expect(result.ok).toBe(true);
    expect(parseForm({ id: 'x', title: 'T' }).ok).toBe(false);
  });

  it('lists every broken rule at once', () => {
    const form = surveyForm();
    const broken = {
      ...form,
      id: 'short',
      title: '',
      status: 'weird',
      revision: -1,
      items: {
        ...form.items,
        'q-000001': { ...question('q-000001'), type: 'mystery', label: '', required: 'yes', dataName: 'Bad Name' },
        'q-000004': { ...question('q-000004', { dataName: 'toppings' }), type: 'checkboxes', options: [{ id: 'x', label: '' }, { id: 'x', label: 'b' }] },
        'q-000005': { ...question('q-000005', { dataName: 'toppings' }), options: [{ id: 'opt-a-0001', label: 'A' }], help: 5 },
        'q-000002': { ...question('q-000002'), condition: { questionId: 5, op: 'weird', values: 'x' } },
      },
    };
    const found = problems(broken);
    for (const expected of [
      'id:pattern', 'title:length', 'status:enum', 'revision:integer',
      'q-000001:type', 'q-000001:label', 'q-000001:required', 'q-000001:dataName',
      'q-000004:options', 'q-000005:dataName-unique', 'q-000005:options', 'q-000005:help', 'q-000002:condition',
    ]) expect(found).toContain(expected);
  });

  it('checks the container: missing root, unknown child, child twice, orphan question, key mismatch', () => {
    const base = withQuestions(emptyForm(), question('q-000001'), question('q-000002'));
    const root = base.items[base.root];
    if (root?.kind !== 'container') throw new Error('setup');
    expect(problems({ ...base, root: 'nope-000001' })).toContain('root:exists');
    expect(problems({ ...base, items: { ...base.items, [base.root]: { ...root, children: ['q-000001', 'gone-000001'] } } })).toEqual(
      expect.arrayContaining(['gone-000001:exists', 'q-000002:orphan']),
    );
    expect(problems({ ...base, items: { ...base.items, [base.root]: { ...root, children: ['q-000001', 'q-000001', 'q-000002'] } } })).toContain('q-000001:duplicate');
    expect(problems({ ...base, items: { ...base.items, 'q-000003': question('q-000009') } })).toContain('q-000003:id');
    expect(problems({ ...base, items: { ...base.items, 'q-000003': 7 } })).toContain('q-000003:type');
    expect(problems({ ...base, items: { ...base.items, 'q-000003': { id: 'q-000003', kind: 'page' } } })).toContain('q-000003:kind');
    expect(problems({ ...base, items: { ...base.items, [base.root]: { ...root, children: 'no' } } })).toContain(`${base.root}:children`);
    expect(problems({ ...base, items: 'no' })).toContain('items:type');
    expect(problems(7)).toEqual(['form:type']);
  });

  it('choice questions need options, text questions must not have them, the description is limited', () => {
    const form = withQuestions(emptyForm(), question('q-000001', { type: 'radio' }), question('q-000002', { type: 'shortText', options: [{ id: 'opt-a-0001', label: 'A' }] }));
    const found = problems({ ...form, description: 'x'.repeat(2001) });
    expect(found).toEqual(expect.arrayContaining(['q-000001:options', 'q-000002:options', 'description:length']));
  });
});
