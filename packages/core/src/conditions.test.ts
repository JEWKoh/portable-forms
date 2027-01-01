import { describe, expect, it } from 'vitest';
import { deleteQuestion, editQuestion, moveQuestion } from './editor/commands.js';
import { orderedQuestionIds } from './format/access.js';
import type { Condition, Form } from './format/types.js';
import { allowedOps, dependantsOf, describeCondition, findProblems, requiredQuestions, stripHidden, visibleItems } from './conditions.js';
import { emptyForm, question, withQuestions } from './testing/fixtures.js';

const YES = 'opt-yes-01';
const NO = 'opt-no-001';
const YES_V = 'yes';
const NO_V = 'no';

function enjoyForm(condition?: Condition): Form {
  return withQuestions(
    emptyForm(),
    question('q-000001', { type: 'radio', label: 'Did you enjoy it?', dataName: 'enjoy', options: [{ id: YES, label: 'Yes', value: YES_V }, { id: NO, label: 'No', value: NO_V }] }),
    question('q-000002', { label: 'What went wrong?', dataName: 'wrong', ...(condition ? { condition } : {}) }),
  );
}

function shown(form: Form, answers: Record<string, string | string[]>, id: string): boolean {
  return visibleItems(form, answers).includes(id);
}

describe('conditions', () => {
  it.each([
    ['is one of No', { questionId: 'q-000001', op: 'oneOf', values: [NO] }, { enjoy: NO_V }, true],
    ['is one of No', { questionId: 'q-000001', op: 'oneOf', values: [NO] }, { enjoy: YES_V }, false],
    ['is none of Yes', { questionId: 'q-000001', op: 'noneOf', values: [YES] }, { enjoy: NO_V }, true],
    ['is none of Yes', { questionId: 'q-000001', op: 'noneOf', values: [YES] }, { enjoy: YES_V }, false],
    ['is none of Yes', { questionId: 'q-000001', op: 'noneOf', values: [YES] }, {}, false],
    ['is given', { questionId: 'q-000001', op: 'given' }, { enjoy: YES_V }, true],
    ['is given', { questionId: 'q-000001', op: 'given' }, {}, false],
  ] as [string, Condition, Record<string, string>, boolean][])('T-CND-001: %s with %j answer %j gives shown=%s', (_rule, condition, answers, expected) => {
    expect(shown(enjoyForm(condition), answers, 'q-000002')).toBe(expected);
  });

  it('T-CND-001: a question without a condition is always shown, the first question too', () => {
    expect(visibleItems(enjoyForm(), {})).toEqual(['q-000001', 'q-000002']);
  });

  it('T-CND-001: a text question offers only "given", choices offer all three', () => {
    expect(allowedOps('shortText')).toEqual(['given']);
    expect(allowedOps('longText')).toEqual(['given']);
    expect(allowedOps('email')).toEqual(['given']);
    expect(allowedOps('radio')).toEqual(['oneOf', 'noneOf', 'given']);
    expect(allowedOps('checkboxes')).toEqual(['oneOf', 'noneOf', 'given']);
  });

  it('T-CND-001: with checkboxes "one of" means at least one chosen value fits, and empty text is not given', () => {
    const form = withQuestions(
      emptyForm(),
      question('q-000001', { type: 'checkboxes', dataName: 'toppings', options: [{ id: 'opt-a-0001', label: 'A', value: 'a' }, { id: 'opt-b-0001', label: 'B', value: 'b' }] }),
      question('q-000002', { dataName: 'more', condition: { questionId: 'q-000001', op: 'oneOf', values: ['opt-b-0001'] } }),
      question('q-000003', { type: 'email', dataName: 'mail' }),
      question('q-000004', { dataName: 'why', condition: { questionId: 'q-000003', op: 'given' } }),
    );
    expect(shown(form, { toppings: ['a', 'b'] }, 'q-000002')).toBe(true);
    expect(shown(form, { toppings: ['a'] }, 'q-000002')).toBe(false);
    expect(shown(form, { toppings: [] }, 'q-000002')).toBe(false);
    expect(shown(form, { mail: '   ' }, 'q-000004')).toBe(false);
    expect(shown(form, { mail: 'a@b.example' }, 'q-000004')).toBe(true);
  });

  it('T-CND-002: a chain of three follows its first link', () => {
    const form = withQuestions(
      enjoyForm({ questionId: 'q-000001', op: 'oneOf', values: [NO] }),
      question('q-000003', { label: 'Tell us more', dataName: 'more', condition: { questionId: 'q-000002', op: 'given' } }),
    );
    expect(visibleItems(form, { enjoy: YES_V, wrong: 'Too slow' })).toEqual(['q-000001']);
    expect(visibleItems(form, { enjoy: NO_V })).toEqual(['q-000001', 'q-000002']);
    expect(visibleItems(form, { enjoy: NO_V, wrong: 'Too slow' })).toEqual(['q-000001', 'q-000002', 'q-000003']);
    // the middle answer still exists but its question is hidden, so the third stays hidden
    expect(shown(form, { enjoy: YES_V, wrong: 'Too slow' }, 'q-000003')).toBe(false);
  });

  it('T-CND-002: a "none of" question below a hidden question stays hidden', () => {
    const form = withQuestions(
      enjoyForm({ questionId: 'q-000001', op: 'oneOf', values: [NO] }),
      question('q-000003', { dataName: 'third', condition: { questionId: 'q-000002', op: 'given' } }),
    );
    expect(shown(form, { enjoy: YES_V }, 'q-000003')).toBe(false);
  });

  it('T-CND-003: a hidden required question is not required and its value is left out', () => {
    const form = enjoyForm({ questionId: 'q-000001', op: 'oneOf', values: [NO] });
    const required = editQuestion(form, 'q-000002', { required: true });
    if (!required.ok) throw new Error('setup');
    const f = required.value;
    expect(requiredQuestions(f, { enjoy: YES_V })).toEqual([]);
    expect(requiredQuestions(f, { enjoy: NO_V })).toEqual(['q-000002']);
    expect(stripHidden(f, { enjoy: YES_V, wrong: 'Too slow' })).toEqual({ enjoy: YES_V });
    expect(stripHidden(f, { enjoy: NO_V, wrong: 'Too slow' })).toEqual({ enjoy: NO_V, wrong: 'Too slow' });
  });

  it('T-CND-003: names that are no question are kept by stripHidden so the caller can refuse them', () => {
    expect(stripHidden(enjoyForm(), { enjoy: YES_V, stray: 'x' })).toEqual({ enjoy: YES_V, stray: 'x' });
  });

  it('T-CND-007: deleting the earlier question is allowed and the dependant is named', () => {
    const form = enjoyForm({ questionId: 'q-000001', op: 'oneOf', values: [NO] });
    expect(findProblems(form)).toEqual([]);
    const deleted = deleteQuestion(form, 'q-000001');
    if (!deleted.ok) throw new Error('allowed');
    expect(dependantsOf(form, 'q-000001')).toEqual(['q-000002']);
    const problems = findProblems(deleted.value);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ path: 'q-000002', rule: 'condition-deleted' });
    expect(problems[0]?.message).toContain("'What went wrong?'");
  });

  it('T-CND-007: moving the earlier question below its dependant names both questions, moving it back clears it', () => {
    const form = enjoyForm({ questionId: 'q-000001', op: 'given' });
    const moved = moveQuestion(form, 'q-000001', 1);
    if (!moved.ok) throw new Error('allowed');
    const problems = findProblems(moved.value);
    expect(problems).toEqual([
      { path: 'q-000002', rule: 'condition-later', message: "Question 'What went wrong?' depends on 'Did you enjoy it?' which is now below it." },
    ]);
    const back = moveQuestion(moved.value, 'q-000001', 0);
    expect(back.ok && findProblems(back.value)).toEqual([]);
  });

  it('T-CND-007: other broken conditions are named too: itself, option gone, rule not possible, no values', () => {
    const form = withQuestions(
      emptyForm(),
      question('q-000001', { type: 'radio', label: 'Pick', dataName: 'pick', options: [{ id: YES, label: 'Yes', value: YES_V }] }),
      question('q-000002', { label: 'Self', dataName: 'self', condition: { questionId: 'q-000002', op: 'given' } }),
      question('q-000003', { label: 'Gone', dataName: 'gone', condition: { questionId: 'q-000001', op: 'oneOf', values: [NO] } }),
      question('q-000004', { label: 'Text source', dataName: 'textsrc' }),
      question('q-000005', { label: 'Bad rule', dataName: 'badrule', condition: { questionId: 'q-000004', op: 'oneOf', values: ['x'] } }),
      question('q-000006', { label: 'Empty', dataName: 'empty', condition: { questionId: 'q-000001', op: 'noneOf', values: [] } }),
    );
    const rules = findProblems(form).map((p) => [p.path, p.rule]);
    expect(rules).toEqual([
      ['q-000002', 'condition-self'],
      ['q-000003', 'condition-option'],
      ['q-000005', 'condition-op'],
      ['q-000006', 'condition-values'],
    ]);
  });

  it('T-CND-007: a condition that points to a container or nothing is a deleted source', () => {
    const form = withQuestions(emptyForm(), question('q-000001', { condition: { questionId: 'root-000001', op: 'given' } }));
    expect(findProblems(form)[0]?.rule).toBe('condition-deleted');
  });

  it('T-CND-007: the line of a condition reads as in UIUX.md', () => {
    const q = (c: Condition): string | undefined => {
      const f = enjoyForm(c);
      return describeCondition(f, f.items['q-000002'] as never);
    };
    expect(q({ questionId: 'q-000001', op: 'oneOf', values: [NO] })).toBe('If "Did you enjoy it?" is No');
    expect(q({ questionId: 'q-000001', op: 'oneOf', values: [YES, NO] })).toBe('If "Did you enjoy it?" is one of Yes, No');
    expect(q({ questionId: 'q-000001', op: 'noneOf', values: [YES] })).toBe('If "Did you enjoy it?" is none of Yes');
    expect(q({ questionId: 'q-000001', op: 'given' })).toBe('If "Did you enjoy it?" is given');
    expect(q({ questionId: 'nope-000001', op: 'given' })).toBeUndefined();
    const plain = enjoyForm();
    expect(describeCondition(plain, plain.items['q-000001'] as never)).toBeUndefined();
  });

  it('T-CND-007: the order of questions is the order of the list', () => {
    expect(orderedQuestionIds(enjoyForm())).toEqual(['q-000001', 'q-000002']);
  });

  it('T-CND-011: "none of" on checkboxes stays hidden until something is chosen', () => {
    const form = withQuestions(
      emptyForm(),
      question('q-000001', { type: 'checkboxes', dataName: 'toppings', options: [{ id: 'opt-a-0001', label: 'A', value: 'a' }, { id: 'opt-b-0001', label: 'B', value: 'b' }] }),
      question('q-000002', { dataName: 'more', condition: { questionId: 'q-000001', op: 'noneOf', values: ['opt-a-0001'] } }),
    );
    expect(shown(form, {}, 'q-000002')).toBe(false);
    expect(shown(form, { toppings: [] }, 'q-000002')).toBe(false);
    expect(shown(form, { toppings: ['a'] }, 'q-000002')).toBe(false);
    expect(shown(form, { toppings: ['b'] }, 'q-000002')).toBe(true);
  });
});
