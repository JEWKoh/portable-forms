import { describe, expect, it } from 'vitest';
import { jsonSchemaFor, validateAnswer } from './answer.js';
import { findProblems, requiredQuestions, stripHidden, visibleItems } from './conditions.js';
import { orderedQuestionIds } from './format/access.js';
import type { Condition, Container, Form } from './format/types.js';
import { validateForm } from './format/validate.js';
import { exportForm, parseImport } from './importExport.js';
import { counter, emptyForm, level, question, ROOT_ID } from './testing/fixtures.js';

const YES = 'opt-yes-01';
const NO = 'opt-no-001';
const WHEN_YES: Condition = { questionId: 'q-000001', op: 'oneOf', values: [YES] };

type Target = 'page' | 'section' | 'stage';

/** q1 is a choice on the first Page. q2 (required) is inside the part that has the condition. q3 is after it and has none. */
function gated(target: Target, condition: Condition = WHEN_YES, layout: Form['layout'] = 'wizard'): Form {
  const enjoy = question('q-000001', { type: 'radio', label: 'Did you enjoy it?', dataName: 'enjoy', required: true, options: [{ id: YES, label: 'Yes', value: 'yes' }, { id: NO, label: 'No', value: 'no' }] });
  const why = question('q-000002', { label: 'Why', dataName: 'why', required: true });
  const after = question('q-000003', { label: 'After', dataName: 'after' });
  const items: Form['items'] = { [enjoy.id]: enjoy, [why.id]: why, [after.id]: after };
  if (target === 'page') {
    items['page-000001'] = level('page', 'page-000001', 'One', enjoy.id);
    items['page-000002'] = { ...level('page', 'page-000002', 'Two', why.id), condition };
    items['page-000003'] = level('page', 'page-000003', 'Three', after.id);
    items[ROOT_ID] = { id: ROOT_ID, kind: 'container', children: ['page-000001', 'page-000002', 'page-000003'] };
  } else if (target === 'stage') {
    items['page-000001'] = level('page', 'page-000001', 'One', enjoy.id);
    items['page-000002'] = level('page', 'page-000002', 'Two', why.id);
    items['page-000003'] = level('page', 'page-000003', 'Three', after.id);
    items['stage-000001'] = level('stage', 'stage-000001', 'First', 'page-000001');
    items['stage-000002'] = { ...level('stage', 'stage-000002', 'Second', 'page-000002'), condition };
    items['stage-000003'] = level('stage', 'stage-000003', 'Third', 'page-000003');
    items[ROOT_ID] = { id: ROOT_ID, kind: 'container', children: ['stage-000001', 'stage-000002', 'stage-000003'] };
  } else if (layout === 'wizard') {
    items['sect-000001'] = { id: 'sect-000001', kind: 'container', title: 'Reasons', condition, children: [why.id] };
    items['page-000001'] = level('page', 'page-000001', 'One', enjoy.id, 'sect-000001', after.id);
    items[ROOT_ID] = { id: ROOT_ID, kind: 'container', children: ['page-000001'] };
  } else {
    items['sect-000001'] = { id: 'sect-000001', kind: 'container', title: 'Reasons', condition, children: [why.id] };
    items[ROOT_ID] = { id: ROOT_ID, kind: 'container', children: [enjoy.id, 'sect-000001', after.id] };
  }
  const base = emptyForm();
  return layout === undefined ? { ...base, items } : { ...base, layout, items };
}

const container = (form: Form, id: string): Container => form.items[id] as Container;
const partOf = (target: Target): string => (target === 'page' ? 'page-000002' : target === 'stage' ? 'stage-000002' : 'sect-000001');

describe('T-CND-013: a condition on a Section, a Page or a Stage (F-CND-09)', () => {
  it.each(['page', 'section', 'stage'] as const)('a %s with a condition is hidden until the earlier answer fits, and the questions in it with it', (target) => {
    const form = gated(target);
    expect(visibleItems(form, {})).toEqual(['q-000001', 'q-000003']);
    expect(visibleItems(form, { enjoy: 'no' })).toEqual(['q-000001', 'q-000003']);
    expect(visibleItems(form, { enjoy: 'yes' })).toEqual(['q-000001', 'q-000002', 'q-000003']);
  });

  it.each(['page', 'section', 'stage'] as const)('a required question in a hidden %s is not required, and is required when the part shows', (target) => {
    const form = gated(target);
    expect(requiredQuestions(form, { enjoy: 'no' })).toEqual(['q-000001']);
    expect(requiredQuestions(form, { enjoy: 'yes' })).toEqual(['q-000001', 'q-000002']);
  });

  it.each(['page', 'section', 'stage'] as const)('the answer to a question in a hidden %s is left out', (target) => {
    const form = gated(target);
    expect(stripHidden(form, { enjoy: 'no', why: 'Too slow', after: 'Fine' })).toEqual({ enjoy: 'no', after: 'Fine' });
    expect(stripHidden(form, { enjoy: 'yes', why: 'Too slow' })).toEqual({ enjoy: 'yes', why: 'Too slow' });
  });

  it('a Section on one long page works the same way', () => {
    const form = gated('section', WHEN_YES, 'all');
    expect(visibleItems(form, { enjoy: 'no' })).toEqual(['q-000001', 'q-000003']);
    expect(visibleItems(form, { enjoy: 'yes' })).toEqual(['q-000001', 'q-000002', 'q-000003']);
  });

  it('a question with its own condition inside a hidden Page stays hidden, and a later question that waits for it too', () => {
    const form = gated('page');
    const deeper = { ...form.items, 'q-000003': { ...form.items['q-000003'], condition: { questionId: 'q-000002', op: 'given' as const } } } as Form['items'];
    const chained = { ...form, items: deeper };
    expect(visibleItems(chained, { enjoy: 'no', why: 'x' })).toEqual(['q-000001']);
    expect(visibleItems(chained, { enjoy: 'yes', why: 'x' })).toEqual(['q-000001', 'q-000002', 'q-000003']);
  });

  it('a condition of "none of" waits for an answer, as for a question', () => {
    const form = gated('page', { questionId: 'q-000001', op: 'noneOf', values: [YES] });
    expect(visibleItems(form, {})).toEqual(['q-000001', 'q-000003']);
    expect(visibleItems(form, { enjoy: 'no' })).toEqual(['q-000001', 'q-000002', 'q-000003']);
  });

  it.each(['page', 'section', 'stage'] as const)('a condition that works on a %s is no problem', (target) => {
    expect(findProblems(gated(target))).toEqual([]);
  });

  it.each(['page', 'section', 'stage'] as const)('a condition on a question below the %s is refused, because only earlier questions count', (target) => {
    const later = gated(target, { questionId: 'q-000003', op: 'given' });
    const problems = findProblems(later);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ path: partOf(target), rule: 'condition-later' });
    expect(visibleItems(later, { after: 'x' })).not.toContain('q-000002');
  });

  it.each(['page', 'section', 'stage'] as const)('a condition on a question inside the %s itself is refused', (target) => {
    const inside = gated(target, { questionId: 'q-000002', op: 'given' });
    expect(findProblems(inside).map((p) => p.rule)).toEqual(['condition-later']);
    expect(visibleItems(inside, { why: 'x', enjoy: 'yes' })).not.toContain('q-000002');
  });

  it('a condition on a question that was deleted is named with the title of the part', () => {
    const form = gated('page', { questionId: 'q-999999', op: 'given' });
    const problems = findProblems(form);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ path: 'page-000002', rule: 'condition-deleted' });
    expect(problems[0]?.message).toContain("Page 'Two'");
  });

  it('a condition with a choice that no longer exists, or with no choice, is named', () => {
    expect(findProblems(gated('stage', { questionId: 'q-000001', op: 'oneOf', values: ['opt-gone-01'] })).map((p) => p.rule)).toEqual(['condition-option']);
    expect(findProblems(gated('section', { questionId: 'q-000001', op: 'oneOf', values: [] })).map((p) => p.rule)).toEqual(['condition-values']);
  });

  it('a malformed condition on a container is refused by the structure check, and the top has none', () => {
    const form = gated('page');
    const broken = { ...form, items: { ...form.items, 'page-000002': { ...container(form, 'page-000002'), condition: { questionId: 7 } } } };
    expect(validateForm(broken)).toContainEqual(expect.objectContaining({ path: 'page-000002', rule: 'condition' }));
    const top = { ...form, items: { ...form.items, [ROOT_ID]: { ...container(form, ROOT_ID), condition: WHEN_YES } } };
    expect(validateForm(top)).toContainEqual(expect.objectContaining({ path: ROOT_ID, rule: 'condition' }));
    expect(validateForm(form)).toEqual([]);
  });

  it('the file of an export keeps the condition of a Page, a Stage and a Section', () => {
    for (const target of ['page', 'section', 'stage'] as const) {
      const form = gated(target);
      const text = exportForm(form);
      expect(text).toContain('"condition"');
      const read = parseImport(text, { ids: counter('new') });
      if (!read.ok) throw new Error(JSON.stringify(read.problems));
      const parts = Object.values(read.form.items).filter((i): i is Container => i.kind === 'container' && i.condition !== undefined);
      expect(parts.map((p) => p.condition)).toEqual([WHEN_YES]);
    }
  });

  it.each(['page', 'section', 'stage'] as const)('the server check agrees: a question in a hidden %s is refused when it has an answer, and is not required', (target) => {
    const form = gated(target);
    const version = { form, answerSchema: jsonSchemaFor(form) };
    expect(validateAnswer(version, { enjoy: 'no' }).ok).toBe(true);
    expect(validateAnswer(version, { enjoy: 'yes' })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(validateAnswer(version, { enjoy: 'yes', why: 'Too slow' }).ok).toBe(true);
    const hidden = validateAnswer(version, { enjoy: 'no', why: 'Sneaky' });
    expect(hidden).toMatchObject({ ok: false, code: 'E_HIDDEN_ANSWER' });
    expect(validateAnswer(version, { enjoy: 'no', why: 'Sneaky' }, { hidden: 'strip' })).toEqual({ ok: true, value: { enjoy: 'no' } });
  });

  it.each(['page', 'section', 'stage'] as const)('the JSON Schema alone keeps a %s answer out and asks for it when the part shows', (target) => {
    const schema = jsonSchemaFor(gated(target));
    const text = JSON.stringify(schema);
    expect(text).toContain('"why"');
    expect(text).toContain('"allOf"');
    expect(orderedQuestionIds(gated(target))).toEqual(['q-000001', 'q-000002', 'q-000003']);
  });

  it('a part without a condition changes nothing: the schema of a form of earlier formats is the same', () => {
    const plain = gated('page');
    const without = { ...plain, items: { ...plain.items, 'page-000002': level('page', 'page-000002', 'Two', 'q-000002') } } as Form;
    const schema = jsonSchemaFor(without) as { required: string[]; allOf?: unknown[] };
    expect(schema.required).toEqual(['enjoy', 'why']);
    expect(schema.allOf).toBeUndefined();
  });
});
