import { describe, expect, it } from 'vitest';
import { findProblems } from '../conditions.js';
import { INPUT_TYPES, type Form, type InputType, type Question } from '../format/types.js';
import { jsonSchemaFor } from '../answer.js';
import { publishForm } from '../publish.js';
import { emptyForm, question, withQuestions } from '../testing/fixtures.js';
import { changeType, possibleTypes, typeChangeLosses, TYPE_CHANGES } from './typeChange.js';

const OPTIONS = [1, 2, 3].map((n) => ({ id: `opt-${n}-0001`, label: `Option ${n}`, value: `option_${n}` }));

function formWith(type: InputType, extra: Partial<Question> = {}): Form {
  const q = question('q-000001', { type, help: 'Some help', required: true, dataName: 'thing', ...(type === 'radio' || type === 'checkboxes' || type === 'dropdown' ? { options: OPTIONS } : {}), ...extra });
  return withQuestions(emptyForm(), question('q-000000'), q, question('q-000002', { condition: { questionId: 'q-000001', op: 'given' } }));
}

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.value;
}

const q1 = (form: Form): Question => form.items['q-000001'] as Question;

describe('the table of type changes', () => {
  it('T-TYP-004: it names existing input types and no row has equal ends', () => {
    for (const row of TYPE_CHANGES) {
      expect(INPUT_TYPES, row.from).toContain(row.from);
      expect(INPUT_TYPES, row.to).toContain(row.to);
      expect(row.from).not.toBe(row.to);
    }
    const pairs = TYPE_CHANGES.map((r) => `${r.from}>${r.to}`);
    expect(new Set(pairs).size).toBe(pairs.length);
  });

  it('T-TYP-001: the table holds the five pairs of Part 1 and the pairs of Part 3', () => {
    const pairs = TYPE_CHANGES.map((r) => `${r.from}>${r.to}`).sort();
    expect(pairs).toEqual(expect.arrayContaining(['checkboxes>radio', 'email>shortText', 'longText>shortText', 'radio>checkboxes', 'shortText>longText']));
    expect(pairs).toEqual(['address>longText', 'checkboxes>radio', 'date>datetime', 'dropdown>radio', 'dropdown>yesNo', 'email>shortText', 'longText>shortText', 'number>rating', 'number>slider', 'phone>shortText', 'radio>checkboxes', 'radio>dropdown', 'radio>yesNo', 'rating>number', 'rating>slider', 'shortText>longText', 'slider>number', 'slider>rating', 'yesNo>dropdown', 'yesNo>radio']);
  });

  it('T-TYP-001: possibleTypes lists the targets of a question', () => {
    expect(possibleTypes(formWith('radio'), 'q-000001')).toEqual(['checkboxes', 'dropdown']);
    expect(possibleTypes(formWith('shortText'), 'q-000001')).toEqual(['longText']);
    expect(possibleTypes(formWith('email'), 'q-000001')).toEqual(['shortText']);
    expect(possibleTypes(formWith('longText'), 'q-000001')).toEqual(['shortText']);
    expect(possibleTypes(formWith('checkboxes'), 'q-000001')).toEqual(['radio']);
    expect(possibleTypes(formWith('radio'), 'nope-000001')).toEqual([]);
  });
});

describe('change the type of a question', () => {
  it.each(TYPE_CHANGES.map((r) => [r.from, r.to] as const))('T-TYP-001: %s to %s works once the losses are confirmed', (from, to) => {
    const result = must(changeType(formWith(from, to === 'yesNo' ? { options: OPTIONS.slice(0, 2) } : {}), 'q-000001', to, { confirmed: true }));
    expect(q1(result.form).type).toBe(to);
  });

  it('T-TYP-001: id, label, help, required, data name, options, condition and place stay', () => {
    const before = formWith('radio', { condition: { questionId: 'q-000000', op: 'given' } });
    const after = must(changeType(before, 'q-000001', 'checkboxes', { confirmed: false })).form;
    expect(q1(after)).toEqual({ ...q1(before), type: 'checkboxes' });
    expect(after.items[after.root]).toBe(before.items[before.root]);
    expect(after.items['q-000002']).toBe(before.items['q-000002']);
  });

  it('T-TYP-001: a pair that is not in the table is refused, so is the same type and an unknown one', () => {
    for (const to of ['email', 'shortText', 'longText', 'signature']) {
      expect(changeType(formWith('checkboxes'), 'q-000001', to as InputType, { confirmed: true }), to).toMatchObject({ ok: false, code: 'E_VALIDATION', problems: [{ rule: 'type-change' }] });
    }
    expect(changeType(formWith('shortText'), 'q-000001', 'shortText', { confirmed: true })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(changeType(formWith('email'), 'q-000001', 'radio', { confirmed: true })).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(changeType(formWith('email'), 'nope-000001', 'shortText', { confirmed: true })).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
    expect(changeType(formWith('email'), 'q-000002', 'shortText', { confirmed: true }).ok).toBe(false);
  });

  it('T-TYP-001: a change without losses needs no confirmation and returns an empty list', () => {
    const done = must(changeType(formWith('shortText'), 'q-000001', 'longText', { confirmed: false }));
    expect(done.losses).toEqual([]);
    expect(must(changeType(formWith('radio'), 'q-000001', 'checkboxes', { confirmed: false })).losses).toEqual([]);
  });

  it('T-TYP-002: checkboxes to radio names the choice limits and drops them', () => {
    const before = formWith('checkboxes', { minChoices: 1, maxChoices: 2 });
    expect(must(typeChangeLosses(before, 'q-000001', 'radio'))).toEqual([{ kind: 'choiceLimits', min: 1, max: 2 }]);
    const after = must(changeType(before, 'q-000001', 'radio', { confirmed: true }));
    expect(after.losses).toEqual([{ kind: 'choiceLimits', min: 1, max: 2 }]);
    expect('minChoices' in q1(after.form) || 'maxChoices' in q1(after.form)).toBe(false);
  });

  it('T-TYP-002: a loss only names the limit that was set', () => {
    expect(must(typeChangeLosses(formWith('checkboxes', { maxChoices: 2 }), 'q-000001', 'radio'))).toEqual([{ kind: 'choiceLimits', max: 2 }]);
    expect(must(typeChangeLosses(formWith('checkboxes'), 'q-000001', 'radio'))).toEqual([]);
  });

  it('T-TYP-002: message box to short text names the shorter limit', () => {
    expect(must(typeChangeLosses(formWith('longText'), 'q-000001', 'shortText'))).toEqual([{ kind: 'textLimit', from: 5000, to: 500 }]);
  });

  it('T-TYP-002: email to short text names the lost address check', () => {
    expect(must(typeChangeLosses(formWith('email'), 'q-000001', 'shortText'))).toEqual([{ kind: 'emailCheck' }]);
  });

  it('T-TYP-002: a change with losses is refused until it is confirmed, and nothing changes', () => {
    const before = formWith('email');
    const refused = changeType(before, 'q-000001', 'shortText', { confirmed: false });
    expect(refused).toMatchObject({ ok: false, code: 'E_VALIDATION', problems: [{ path: 'q-000001', rule: 'confirm' }] });
    expect(q1(before).type).toBe('email');
  });

  it('T-TYP-002: losses can be asked for without changing anything, and a bad pair has no losses', () => {
    const before = formWith('longText');
    const json = JSON.stringify(before);
    typeChangeLosses(before, 'q-000001', 'shortText');
    expect(JSON.stringify(before)).toBe(json);
    expect(typeChangeLosses(before, 'q-000001', 'email')).toMatchObject({ ok: false, code: 'E_VALIDATION' });
    expect(typeChangeLosses(before, 'nope-000001', 'shortText')).toMatchObject({ ok: false, code: 'E_NOT_FOUND' });
  });

  it('T-TYP-001: the frozen data name and option values stay, and the form can still be published', () => {
    const base = { ...formWith('radio'), frozenNames: { 'q-000001': { dataName: 'thing', options: { 'opt-1-0001': 'option_1' } } } };
    const after = must(changeType(base, 'q-000001', 'checkboxes', { confirmed: false })).form;
    expect(after.frozenNames).toBe(base.frozenNames);
    expect(q1(after).dataName).toBe('thing');
    // Publish waits for options with a text of their own.
    const named = JSON.parse(JSON.stringify(after).replaceAll('"label":"Option ', '"label":"Choice ')) as typeof after;
    expect(publishForm(named, '2027-01-01T10:00:00.000Z').ok).toBe(true);
  });

  it('T-TYP-001: conditions that read the question stay usable after radio to checkboxes and back', () => {
    const before = withQuestions(emptyForm(), question('q-000001', { type: 'radio', dataName: 'pick', options: OPTIONS }), question('q-000002', { condition: { questionId: 'q-000001', op: 'oneOf', values: ['opt-1-0001'] } }));
    const boxes = must(changeType(before, 'q-000001', 'checkboxes', { confirmed: false })).form;
    expect(findProblems(boxes)).toEqual([]);
    expect(findProblems(must(changeType(boxes, 'q-000001', 'radio', { confirmed: true })).form)).toEqual([]);
  });

  it('T-TYP-003: after radio to checkboxes the answer schema takes a list', () => {
    const after = must(changeType(formWith('radio'), 'q-000001', 'checkboxes', { confirmed: false })).form;
    const properties = jsonSchemaFor(after)['properties'] as Record<string, Record<string, unknown>>;
    expect(properties['thing']).toMatchObject({ type: 'array' });
  });
});
