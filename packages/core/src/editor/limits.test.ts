import { describe, expect, it } from 'vitest';
import type { Form, InputType, Question } from '../format/types.js';
import { emptyForm, question, withQuestions } from '../testing/fixtures.js';
import { setQuestionLimits } from './commands.js';
import { changeType, typeChangeLosses } from './typeChange.js';

const OPTIONS = [1, 2, 3, 4].map((n) => ({ id: `opt-${n}-0001`, label: `Option ${n}`, value: `option_${n}` }));

function formWith(type: InputType, extra: Partial<Question> = {}): Form {
  const choice = type === 'radio' || type === 'checkboxes';
  return withQuestions(emptyForm(), question('q-000001', { type, dataName: 'thing', ...(choice ? { options: OPTIONS } : {}), ...extra }));
}
const q1 = (form: Form): Question => form.items['q-000001'] as Question;

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.value;
}

function refused(r: ReturnType<typeof setQuestionLimits>): { code: string; message: string } {
  if (r.ok) throw new Error('expected a refusal');
  return { code: r.code, message: r.problems[0]?.message ?? '' };
}

describe('setQuestionLimits: text (F-LIM-01, F-LIM-04)', () => {
  it('T-LIM-001: the fewest and the most are set and kept', () => {
    const form = must(setQuestionLimits(formWith('shortText'), 'q-000001', { minLength: 3, maxLength: 100 }));
    expect(q1(form)).toMatchObject({ minLength: 3, maxLength: 100 });
  });

  it.each([
    ['shortText', 500, true],
    ['shortText', 501, false],
    ['longText', 5000, true],
    ['longText', 5001, false],
  ] as const)('T-LIM-001: %s with most %s is %s', (type, most, kept) => {
    const r = setQuestionLimits(formWith(type), 'q-000001', { maxLength: most });
    if (kept) expect(q1(must(r)).maxLength).toBe(most);
    else expect(refused(r).code).toBe('E_VALIDATION');
  });

  it('T-LIM-001: null removes a limit, so the most is the cap again', () => {
    const form = formWith('shortText', { minLength: 3, maxLength: 100 });
    const next = must(setQuestionLimits(form, 'q-000001', { maxLength: null }));
    expect(q1(next).minLength).toBe(3);
    expect(Object.hasOwn(q1(next), 'maxLength')).toBe(false);
    const none = must(setQuestionLimits(next, 'q-000001', { minLength: null }));
    expect(Object.hasOwn(q1(none), 'minLength')).toBe(false);
  });

  it('T-LIM-001: a field that is not named stays as it was', () => {
    const form = formWith('shortText', { minLength: 3, maxLength: 100 });
    expect(q1(must(setQuestionLimits(form, 'q-000001', { maxLength: 50 })))).toMatchObject({ minLength: 3, maxLength: 50 });
  });

  it.each([
    [10, 5, 'The fewest cannot be above the most.'],
    [600, undefined, 'The fewest cannot be above 500.'],
    [undefined, 600, 'The most cannot be above 500.'],
    [undefined, 0, 'The most must be at least 1.'],
  ] as const)('T-LIM-005: min %s max %s is refused with "%s" and the form is not changed', (min, max, sentence) => {
    const form = formWith('shortText');
    const patch: Parameters<typeof setQuestionLimits>[2] = {};
    if (min !== undefined) patch.minLength = min;
    if (max !== undefined) patch.maxLength = max;
    expect(refused(setQuestionLimits(form, 'q-000001', patch))).toEqual({ code: 'E_VALIDATION', message: sentence });
    expect(q1(form).minLength).toBeUndefined();
  });

  it('T-LIM-005: a new most below the fewest that is already set is refused', () => {
    const form = formWith('shortText', { minLength: 10 });
    expect(refused(setQuestionLimits(form, 'q-000001', { maxLength: 5 })).message).toBe('The fewest cannot be above the most.');
  });

  it('T-LIM-001: email, single choice and unknown questions have no character limits', () => {
    expect(refused(setQuestionLimits(formWith('email'), 'q-000001', { minLength: 1 })).code).toBe('E_VALIDATION');
    expect(refused(setQuestionLimits(formWith('radio'), 'q-000001', { maxLength: 10 })).code).toBe('E_VALIDATION');
    expect(refused(setQuestionLimits(formWith('shortText'), 'q-000001', { minChoices: 1 })).code).toBe('E_VALIDATION');
    expect(refused(setQuestionLimits(formWith('shortText'), 'nope-000001', { minLength: 1 })).code).toBe('E_NOT_FOUND');
  });
});

describe('setQuestionLimits: multiple choice (F-LIM-04)', () => {
  it('T-LIM-001: fewest and most choices are set', () => {
    const form = must(setQuestionLimits(formWith('checkboxes'), 'q-000001', { minChoices: 2, maxChoices: 3 }));
    expect(q1(form)).toMatchObject({ minChoices: 2, maxChoices: 3 });
  });

  it.each([
    [5, undefined, 'The fewest cannot be above the number of options (4).'],
    [undefined, 0, 'The most must be at least 1.'],
    [3, 2, 'The fewest cannot be above the most.'],
  ] as const)('T-LIM-005: min %s max %s is refused with "%s"', (min, max, sentence) => {
    const patch: Parameters<typeof setQuestionLimits>[2] = {};
    if (min !== undefined) patch.minChoices = min;
    if (max !== undefined) patch.maxChoices = max;
    expect(refused(setQuestionLimits(formWith('checkboxes'), 'q-000001', patch))).toEqual({ code: 'E_VALIDATION', message: sentence });
  });
});

describe('type change and limits (F-TYP-04)', () => {
  it('T-LIM-006: limits both text types have stay, and no question is needed', () => {
    const form = formWith('shortText', { minLength: 3, maxLength: 100 });
    expect(must(typeChangeLosses(form, 'q-000001', 'longText'))).toEqual([]);
    const next = must(changeType(form, 'q-000001', 'longText', { confirmed: false })).form;
    expect(q1(next)).toMatchObject({ type: 'longText', minLength: 3, maxLength: 100 });
  });

  it('T-LIM-006: a most above 500 is named as a loss on the way to short text and dropped, the rest stays', () => {
    const form = formWith('longText', { minLength: 3, maxLength: 1200 });
    expect(must(typeChangeLosses(form, 'q-000001', 'shortText'))).toContainEqual({ kind: 'textRange', max: 1200 });
    const unconfirmed = changeType(form, 'q-000001', 'shortText', { confirmed: false });
    expect(!unconfirmed.ok && unconfirmed.code).toBe('E_VALIDATION');
    const next = q1(must(changeType(form, 'q-000001', 'shortText', { confirmed: true })).form);
    expect(next.type).toBe('shortText');
    expect(next.minLength).toBe(3);
    expect(Object.hasOwn(next, 'maxLength')).toBe(false);
  });

  it('T-LIM-006: a fewest above 500 is named and dropped too', () => {
    const form = formWith('longText', { minLength: 600 });
    expect(must(typeChangeLosses(form, 'q-000001', 'shortText'))).toContainEqual({ kind: 'textRange', min: 600 });
    const next = q1(must(changeType(form, 'q-000001', 'shortText', { confirmed: true })).form);
    expect(Object.hasOwn(next, 'minLength')).toBe(false);
  });

  it('T-LIM-006: limits that fit short text stay on the way from the message box', () => {
    const form = formWith('longText', { minLength: 3, maxLength: 400 });
    expect(must(typeChangeLosses(form, 'q-000001', 'shortText')).some((l) => l.kind === 'textRange')).toBe(false);
    const next = q1(must(changeType(form, 'q-000001', 'shortText', { confirmed: true })).form);
    expect(next).toMatchObject({ minLength: 3, maxLength: 400 });
  });

  it('T-LIM-006: multiple choice to single choice drops the limits on choices and names them', () => {
    const form = formWith('checkboxes', { minChoices: 2, maxChoices: 3 });
    expect(must(typeChangeLosses(form, 'q-000001', 'radio'))).toEqual([{ kind: 'choiceLimits', min: 2, max: 3 }]);
    const next = q1(must(changeType(form, 'q-000001', 'radio', { confirmed: true })).form);
    expect(Object.hasOwn(next, 'minChoices')).toBe(false);
    expect(Object.hasOwn(next, 'maxChoices')).toBe(false);
  });

  it('T-LIM-006: email to short text has no character limit to lose', () => {
    expect(must(typeChangeLosses(formWith('email'), 'q-000001', 'shortText'))).toEqual([{ kind: 'emailCheck' }]);
  });

  it('T-LIM-006: the result of a confirmed change is a valid form', () => {
    const form = formWith('longText', { minLength: 3, maxLength: 1200 });
    const next = must(changeType(form, 'q-000001', 'shortText', { confirmed: true })).form;
    expect(q1(next).maxLength).toBeUndefined();
    expect(q1(form).maxLength).toBe(1200);
  });
});
