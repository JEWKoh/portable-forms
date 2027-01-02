import { describe, expect, it } from 'vitest';
import { allowedOps, describeCondition, findProblems, visibleItems } from './conditions.js';
import { answersToCsv } from './csv.js';
import { changeType, possibleTypes, typeChangeLosses } from './editor/typeChange.js';
import { setQuestionLimits } from './editor/commands.js';
import { suggestControl } from './editor/suggest.js';
import { getQuestion, optionsOf, optionValues } from './format/access.js';
import { FORMAT_VERSION, migrateForm } from './format/migrate.js';
import { validateForm, parseForm } from './format/validate.js';
import type { Form, InputType, Question } from './format/types.js';
import { describeChanges } from './history/describe.js';
import { exportForm, parseImport } from './importExport.js';
import { numberHint, fixedMostOf } from './inputs/simpleHints.js';
import { publishForm } from './publish.js';
import { counter, emptyForm, question, withQuestions } from './testing/fixtures.js';
import { randomAnswers, randomForm } from './testing/generate.js';
import { validateAnswer } from './answer.js';

const OPTIONS = [1, 2].map((n) => ({ id: `opt-${n}-0001`, label: `Choice ${n}`, value: `choice_${n}` }));
const THREE = [1, 2, 3].map((n) => ({ id: `opt-${n}-0001`, label: `Choice ${n}`, value: `choice_${n}` }));

function form(...questions: Question[]): Form {
  return withQuestions(emptyForm(), ...questions);
}

function must<T>(r: { ok: true; value: T } | { ok: false; code: string; problems?: unknown }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.problems)}`);
  return r.value;
}

const q1 = (f: Form): Question => f.items['q-000001'] as Question;
const num = (extra: Partial<Question> = {}): Question => question('q-000001', { type: 'number', dataName: 'amount', ...extra });

describe('T-FMT-003: formats 3 and 4', () => {
  it('the current format is 4 and a form of format 2 is valid as it is', () => {
    expect(FORMAT_VERSION).toBe(4);
    const doc = { ...emptyForm(), formatVersion: 2 };
    expect(migrateForm(doc)).toEqual({ ok: true, value: { ...doc, formatVersion: 4 } });
  });

  it('format 5 is refused as too new', () => {
    const r = migrateForm({ ...emptyForm(), formatVersion: 5 });
    expect(!r.ok && r.code).toBe('E_FORMAT_TOO_NEW');
  });
});

describe('T-LIM-010: the settings of the simple inputs are checked', () => {
  const bad = (q: Question): string[] => validateForm(form(q)).map((p) => p.rule);

  it('good settings pass', () => {
    expect(validateForm(form(num({ unit: 'SGD', min: '0', max: '100.5', decimals: 2 })))).toEqual([]);
    expect(validateForm(form(question('q-000001', { type: 'rating', stars: 3 })))).toEqual([]);
    expect(validateForm(form(question('q-000001', { type: 'rating', stars: 10 })))).toEqual([]);
  });

  it.each([
    [num({ min: '10', max: '5' })],
    [num({ min: 'abc' })],
    [num({ max: '1e3' })],
    [num({ decimals: 11 })],
    [num({ decimals: -1 })],
    [num({ decimals: 1.5 })],
    [num({ unit: '' })],
    [num({ unit: 'x'.repeat(21) })],
    [question('q-000001', { type: 'rating', stars: 2 })],
    [question('q-000001', { type: 'rating', stars: 11 })],
    [question('q-000001', { type: 'rating', stars: 4.5 })],
    [question('q-000001', { type: 'shortText', unit: 'SGD' })],
    [question('q-000001', { type: 'shortText', min: '1' })],
    [question('q-000001', { type: 'email', stars: 5 })],
    [question('q-000001', { type: 'phone', maxLength: 5 })],
    [question('q-000001', { type: 'url', minLength: 5 })],
    [question('q-000001', { type: 'yesNo', options: OPTIONS })],
    [question('q-000001', { type: 'rating', options: OPTIONS })],
    [question('q-000001', { type: 'dropdown' })],
  ])('%# a wrong setting is refused', (q) => {
    expect(bad(q).length).toBeGreaterThan(0);
  });

  it('a dropdown is a choice: it may have many options and none on a phone', () => {
    expect(validateForm(form(question('q-000001', { type: 'dropdown', options: THREE })))).toEqual([]);
  });

  it('setQuestionLimits sets and clears number settings', () => {
    const start = form(num());
    const set = must(setQuestionLimits(start, 'q-000001', { min: '0', max: '100', decimals: 2, unit: 'SGD' }));
    expect(q1(set)).toMatchObject({ min: '0', max: '100', decimals: 2, unit: 'SGD' });
    const cleared = must(setQuestionLimits(set, 'q-000001', { min: null, unit: null }));
    expect(q1(cleared).min).toBeUndefined();
    expect(q1(cleared).unit).toBeUndefined();
    expect(q1(cleared).max).toBe('100');
  });

  it.each([
    [{ min: '10', max: '5' }, /smallest cannot be above the largest/i],
    [{ min: 'x' }, /number/i],
    [{ decimals: 11 }, /0 to 10/],
    [{ unit: 'y'.repeat(21) }, /20/],
  ])('setQuestionLimits refuses %j and changes nothing', (limits, message) => {
    const start = form(num());
    const r = setQuestionLimits(start, 'q-000001', limits);
    expect(r.ok).toBe(false);
    expect(!r.ok && r.problems[0]?.message).toMatch(message);
  });

  it('setQuestionLimits sets stars from 3 to 10 and refuses 2 and 11', () => {
    const start = form(question('q-000001', { type: 'rating' }));
    expect(q1(must(setQuestionLimits(start, 'q-000001', { stars: 3 }))).stars).toBe(3);
    expect(q1(must(setQuestionLimits(start, 'q-000001', { stars: 10 }))).stars).toBe(10);
    for (const stars of [2, 11, 0, 3.5]) expect(setQuestionLimits(start, 'q-000001', { stars }).ok, String(stars)).toBe(false);
    expect(setQuestionLimits(form(num()), 'q-000001', { stars: 5 }).ok).toBe(false);
  });

  it('a limit the type does not have is refused', () => {
    expect(setQuestionLimits(form(question('q-000001', { type: 'phone' })), 'q-000001', { maxLength: 5 }).ok).toBe(false);
  });

  it('the hint says the range before typing, and a fixed most for phone and web address', () => {
    expect(numberHint(num({ min: '0', max: '100' }))).toBe('Between 0 and 100');
    expect(numberHint(num({ min: '0' }))).toBe('At least 0');
    expect(numberHint(num({ max: '9.5' }))).toBe('At most 9.5');
    expect(numberHint(num({ min: '0', max: '100', decimals: 2 }))).toBe('Between 0 and 100, up to 2 decimals');
    expect(numberHint(num({ decimals: 0 }))).toBe('Whole numbers only');
    expect(numberHint(num())).toBeUndefined();
    expect(fixedMostOf('phone')).toMatch(/15 digits/);
    expect(fixedMostOf('url')).toMatch(/2048/);
    expect(fixedMostOf('shortText')).toBeUndefined();
  });
});

describe('T-TYP-007: type changes of the simple inputs', () => {
  const two = [question('q-000000'), question('q-000001', { type: 'radio', options: OPTIONS, dataName: 'pick' })];

  it('the table holds the pairs of Part 3 for the simple inputs', () => {
    const f = form(question('q-000001', { type: 'radio', options: OPTIONS }));
    expect(possibleTypes(f, 'q-000001').sort()).toEqual(['checkboxes', 'dropdown', 'yesNo']);
    expect(possibleTypes(form(question('q-000001', { type: 'dropdown', options: OPTIONS })), 'q-000001').sort()).toEqual(['radio', 'yesNo']);
    expect(possibleTypes(form(question('q-000001', { type: 'yesNo' })), 'q-000001').sort()).toEqual(['dropdown', 'radio']);
    expect(possibleTypes(form(question('q-000001', { type: 'phone' })), 'q-000001')).toEqual(['shortText']);
    expect(possibleTypes(form(question('q-000001', { type: 'email' })), 'q-000001')).toEqual(['shortText']);
    expect(possibleTypes(form(num()), 'q-000001').sort()).toEqual(['rating', 'slider']);
    expect(possibleTypes(form(question('q-000001', { type: 'rating' })), 'q-000001').sort()).toEqual(['number', 'slider']);
  });

  it('a pair outside the table is refused', () => {
    expect(changeType(form(question('q-000001', { type: 'phone' })), 'q-000001', 'number', { confirmed: true }).ok).toBe(false);
    expect(changeType(form(question('q-000001', { type: 'agree' })), 'q-000001', 'yesNo', { confirmed: true }).ok).toBe(false);
  });

  it('dropdown and single choice change into each other with nothing lost', () => {
    const f = form(...two);
    const dropdown = must(changeType(f, 'q-000001', 'dropdown', { confirmed: false }));
    expect(q1(dropdown.form)).toMatchObject({ type: 'dropdown', options: OPTIONS });
    expect(dropdown.losses).toEqual([]);
    const back = must(changeType(dropdown.form, 'q-000001', 'radio', { confirmed: false }));
    expect(q1(back.form)).toEqual(q1(f));
  });

  it('single choice with exactly two options becomes yes/no after the texts are said to go', () => {
    const f = form(...two);
    expect(must(typeChangeLosses(f, 'q-000001', 'yesNo'))).toEqual([{ kind: 'yesNoTexts', first: 'Choice 1', second: 'Choice 2' }]);
    expect(changeType(f, 'q-000001', 'yesNo', { confirmed: false }).ok).toBe(false);
    const done = must(changeType(f, 'q-000001', 'yesNo', { confirmed: true }));
    expect(q1(done.form).type).toBe('yesNo');
    expect(q1(done.form).options).toBeUndefined();
  });

  it('yes/no needs exactly two options', () => {
    for (const count of [1, 3]) {
      const options = THREE.slice(0, count);
      for (const from of ['radio', 'dropdown'] as const) {
        const r = changeType(form(question('q-000001', { type: from, options })), 'q-000001', 'yesNo', { confirmed: true });
        expect(r.ok, `${from} ${count}`).toBe(false);
        expect(!r.ok && r.problems[0]?.message).toMatch(/exactly two options/i);
      }
    }
  });

  it('possibleTypes hides yes/no when the options are not two', () => {
    expect(possibleTypes(form(question('q-000001', { type: 'radio', options: THREE })), 'q-000001')).not.toContain('yesNo');
  });

  it('yes/no becomes single choice or dropdown with the options Yes and No', () => {
    const f = form(question('q-000001', { type: 'yesNo', dataName: 'ok' }));
    const radio = must(changeType(f, 'q-000001', 'radio', { confirmed: false }, counter('new')));
    expect(q1(radio.form).options?.map((o) => [o.label, o.value])).toEqual([['Yes', 'yes'], ['No', 'no']]);
    const dropdown = must(changeType(f, 'q-000001', 'dropdown', { confirmed: false }, counter('new')));
    expect(q1(dropdown.form).options).toHaveLength(2);
    expect(publishForm(radio.form, '2027-01-01T00:00:00.000Z').ok).toBe(true);
  });

  it('a condition on the question follows the change between yes/no and a choice', () => {
    const base = form(question('q-000001', { type: 'yesNo', dataName: 'ok' }), question('q-000002', { condition: { questionId: 'q-000001', op: 'oneOf', values: ['no'] } }));
    const radio = must(changeType(base, 'q-000001', 'radio', { confirmed: false }, counter('new'))).form;
    expect(findProblems(radio)).toEqual([]);
    expect(describeCondition(radio, getQuestion(radio, 'q-000002') as Question)).toBe('If "Label of q-000001" is No');
    const back = must(changeType(radio, 'q-000001', 'yesNo', { confirmed: true })).form;
    expect(findProblems(back)).toEqual([]);
    expect(getQuestion(back, 'q-000002')?.condition?.values).toEqual(['no']);
  });

  it('email and phone become short text and say that the check goes', () => {
    expect(must(typeChangeLosses(form(question('q-000001', { type: 'phone' })), 'q-000001', 'shortText'))).toEqual([{ kind: 'phoneCheck' }]);
    expect(must(typeChangeLosses(form(question('q-000001', { type: 'email' })), 'q-000001', 'shortText'))).toEqual([{ kind: 'emailCheck' }]);
    expect(q1(must(changeType(form(question('q-000001', { type: 'phone' })), 'q-000001', 'shortText', { confirmed: true })).form).type).toBe('shortText');
  });

  it('number and rating change into each other and the settings that go are said first', () => {
    const f = form(num({ unit: 'SGD', min: '0', max: '10', decimals: 1 }));
    expect(must(typeChangeLosses(f, 'q-000001', 'rating'))).toEqual([{ kind: 'numberSettings', unit: 'SGD', min: '0', max: '10', decimals: 1 }]);
    expect(changeType(f, 'q-000001', 'rating', { confirmed: false }).ok).toBe(false);
    const done = must(changeType(f, 'q-000001', 'rating', { confirmed: true })).form;
    expect(q1(done)).not.toHaveProperty('min');
    expect(q1(done)).not.toHaveProperty('unit');
    expect(q1(done)).not.toHaveProperty('decimals');
    expect(must(typeChangeLosses(form(num()), 'q-000001', 'rating'))).toEqual([]);
    const stars = form(question('q-000001', { type: 'rating', stars: 7 }));
    expect(must(typeChangeLosses(stars, 'q-000001', 'number'))).toEqual([{ kind: 'stars', stars: 7 }]);
    expect(q1(must(changeType(stars, 'q-000001', 'number', { confirmed: true })).form)).not.toHaveProperty('stars');
  });

  it('every new row works and the form still validates', () => {
    for (const [from, to, extra] of [
      ['radio', 'dropdown', { options: OPTIONS }],
      ['dropdown', 'radio', { options: OPTIONS }],
      ['radio', 'yesNo', { options: OPTIONS }],
      ['dropdown', 'yesNo', { options: OPTIONS }],
      ['yesNo', 'radio', {}],
      ['yesNo', 'dropdown', {}],
      ['phone', 'shortText', {}],
      ['number', 'rating', { min: '1' }],
      ['rating', 'number', { stars: 4 }],
    ] as [InputType, InputType, Partial<Question>][]) {
      const next = must(changeType(form(question('q-000001', { type: from, ...extra })), 'q-000001', to, { confirmed: true }, counter('row'))).form;
      expect(validateForm(next), `${from} to ${to}`).toEqual([]);
    }
  });
});

describe('T-SUG-001: the editor suggests a control', () => {
  const choice = (type: 'radio' | 'dropdown', count: number): Form =>
    form(question('q-000001', { type, options: Array.from({ length: count }, (_, i) => ({ id: `opt-${i + 1}-0001`, label: `C${i + 1}`, value: `c${i + 1}` })) }));

  it.each([
    ['radio', 2, 'yesNo'],
    ['dropdown', 2, 'yesNo'],
    ['radio', 3, undefined],
    ['radio', 4, undefined],
    ['radio', 7, undefined],
    ['radio', 8, 'dropdown'],
    ['radio', 15, 'dropdown'],
    ['dropdown', 3, 'radio'],
    ['dropdown', 7, 'radio'],
    ['dropdown', 8, undefined],
    ['dropdown', 15, undefined],
  ] as const)('%s with %i options suggests %s', (type, count, suggested) => {
    expect(suggestControl(choice(type, count), 'q-000001')).toBe(suggested);
  });

  it('is silent for other types, one option and unknown ids, and changes nothing', () => {
    const f = form(question('q-000001', { type: 'checkboxes', options: THREE }), question('q-000002', { type: 'yesNo' }));
    expect(suggestControl(f, 'q-000001')).toBeUndefined();
    expect(suggestControl(f, 'q-000002')).toBeUndefined();
    expect(suggestControl(f, 'nope-000001')).toBeUndefined();
    expect(suggestControl(choice('radio', 1), 'q-000001')).toBeUndefined();
    const before = JSON.stringify(f);
    suggestControl(f, 'q-000001');
    expect(JSON.stringify(f)).toBe(before);
  });
});

describe('T-CND-012: conditions on the new inputs', () => {
  const source = (q: Partial<Question>): Question => question('q-000001', { dataName: 'src', ...q });
  const dependant = (condition: NonNullable<Question['condition']>): Question => question('q-000002', { dataName: 'dep', condition });

  it('the rules a designer may choose', () => {
    for (const type of ['yesNo', 'dropdown', 'rating'] as const) expect(allowedOps(type), type).toEqual(['oneOf', 'noneOf', 'given']);
    for (const type of ['agree', 'phone', 'url', 'number'] as const) expect(allowedOps(type), type).toEqual(['given']);
  });

  it('yes/no and rating have options for a condition to name', () => {
    expect(optionsOf(source({ type: 'yesNo' }))?.map((o) => [o.id, o.label, o.value])).toEqual([['yes', 'Yes', 'yes'], ['no', 'No', 'no']]);
    expect(optionsOf(source({ type: 'rating', stars: 3 }))?.map((o) => o.value)).toEqual(['1', '2', '3']);
    expect(optionsOf(source({ type: 'rating' }))).toHaveLength(5);
    expect(optionsOf(source({ type: 'shortText' }))).toBeUndefined();
    expect(optionValues(source({ type: 'yesNo' }), ['no'])).toEqual(['no']);
  });

  it('a question shown for No of a yes/no question', () => {
    const f = form(source({ type: 'yesNo' }), dependant({ questionId: 'q-000001', op: 'oneOf', values: ['no'] }));
    expect(findProblems(f)).toEqual([]);
    expect(visibleItems(f, { src: 'no' })).toEqual(['q-000001', 'q-000002']);
    expect(visibleItems(f, { src: 'yes' })).toEqual(['q-000001']);
    expect(visibleItems(f, {})).toEqual(['q-000001']);
    expect(describeCondition(f, q2(f))).toBe('If "Label of q-000001" is No');
  });

  it('a question shown for a low rating, and none of a dropdown', () => {
    const rated = form(source({ type: 'rating' }), dependant({ questionId: 'q-000001', op: 'oneOf', values: ['1', '2'] }));
    expect(findProblems(rated)).toEqual([]);
    expect(visibleItems(rated, { src: '2' })).toContain('q-000002');
    expect(visibleItems(rated, { src: '4' })).not.toContain('q-000002');
    expect(describeCondition(rated, q2(rated))).toBe('If "Label of q-000001" is one of 1 star, 2 stars');
    const drop = form(source({ type: 'dropdown', options: OPTIONS }), dependant({ questionId: 'q-000001', op: 'noneOf', values: ['opt-1-0001'] }));
    expect(findProblems(drop)).toEqual([]);
    expect(visibleItems(drop, { src: 'choice_2' })).toContain('q-000002');
    expect(visibleItems(drop, { src: 'choice_1' })).not.toContain('q-000002');
  });

  it('a star that the question has not is a broken condition', () => {
    const f = form(source({ type: 'rating', stars: 3 }), dependant({ questionId: 'q-000001', op: 'oneOf', values: ['4'] }));
    expect(findProblems(f).map((p) => p.rule)).toEqual(['condition-option']);
  });

  it('a question shown when "I agree" is ticked, and never for oneOf', () => {
    const f = form(source({ type: 'agree' }), dependant({ questionId: 'q-000001', op: 'given' }));
    expect(findProblems(f)).toEqual([]);
    expect(visibleItems(f, { src: 'true' })).toContain('q-000002');
    expect(visibleItems(f, {})).not.toContain('q-000002');
    const bad = form(source({ type: 'agree' }), dependant({ questionId: 'q-000001', op: 'oneOf', values: ['true'] }));
    expect(findProblems(bad).map((p) => p.rule)).toEqual(['condition-op']);
  });

  it('the JSON Schema of the form follows the condition', () => {
    const f = form(source({ type: 'yesNo' }), dependant({ questionId: 'q-000001', op: 'oneOf', values: ['no'] }));
    const v = must(publishForm(f, '2027-01-01T00:00:00.000Z')).version;
    expect(validateAnswer(v, { src: 'no', dep: 'why' }).ok).toBe(true);
    expect(validateAnswer(v, { src: 'yes', dep: 'why' }).ok).toBe(false);
  });

  function q2(f: Form): Question {
    return f.items['q-000002'] as Question;
  }
});

describe('T-HIS-012: history names the limits of the new inputs', () => {
  it.each([
    [{ min: '0' }, { min: '1' }],
    [{ decimals: 1 }, { decimals: 2 }],
    [{ unit: 'SGD' }, { unit: '%' }],
    [{ max: '5' }, {}],
  ])('a changed setting %j to %j is said in words', (a, b) => {
    const before = form(num(a));
    const after = form(num(b));
    expect(describeChanges(before, after)).toEqual(['1 changed', 'Limits of "Label of q-000001" changed']);
  });

  it('a changed number of stars is said in words', () => {
    const before = form(question('q-000001', { type: 'rating', stars: 5 }));
    const after = form(question('q-000001', { type: 'rating', stars: 7 }));
    expect(describeChanges(before, after)).toEqual(['1 changed', 'Limits of "Label of q-000001" changed']);
  });
});

describe('T-IMP-008: the JSON file keeps the simple inputs', () => {
  const sample = (): Form =>
    form(
      question('q-000001', { type: 'phone', dataName: 'phone' }),
      question('q-000002', { type: 'url', dataName: 'site' }),
      question('q-000003', { type: 'number', dataName: 'amount', unit: 'SGD', min: '0', max: '1000', decimals: 2 }),
      question('q-000004', { type: 'yesNo', dataName: 'ok' }),
      question('q-000005', { type: 'dropdown', dataName: 'pick', options: OPTIONS }),
      question('q-000006', { type: 'rating', dataName: 'stars', stars: 7 }),
      question('q-000007', { type: 'agree', dataName: 'terms', required: true }),
    );

  it('exports and imports every input and its settings', () => {
    const text = exportForm(sample());
    const doc = JSON.parse(text) as { formatVersion: number; items: Record<string, Record<string, unknown>> };
    expect(doc.formatVersion).toBe(4);
    expect(doc.items['q-000003']).toMatchObject({ unit: 'SGD', min: '0', max: '1000', decimals: 2 });
    expect(doc.items['q-000006']).toMatchObject({ stars: 7 });
    const back = parseImport(text, { ids: counter('import') });
    expect(back.ok).toBe(true);
    if (back.ok) for (const id of ['q-000001', 'q-000003', 'q-000005', 'q-000006', 'q-000007']) expect(back.form.items[id], id).toEqual(sample().items[id]);
  });

  it('a file of format 2 is read as it is', () => {
    const doc = { ...(JSON.parse(exportForm(sample())) as object), formatVersion: 2 };
    expect(parseImport(JSON.stringify(doc), { ids: counter('import') }).ok).toBe(true);
  });

  it.each([
    ['stars', 2, 'q-000006'],
    ['stars', 11, 'q-000006'],
    ['min', '5e3', 'q-000003'],
    ['decimals', 11, 'q-000003'],
    ['unit', '', 'q-000003'],
    ['type', 'hologram', 'q-000001'],
  ])('a wrong %s of %j is refused with the place and the reason', (key, value, place) => {
    const doc = JSON.parse(exportForm(sample())) as { items: Record<string, Record<string, unknown>> };
    (doc.items[place] as Record<string, unknown>)[key] = value;
    const r = parseImport(JSON.stringify(doc), { ids: counter('import') });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.problems[0]?.path).toBe(place);
      expect(r.problems[0]?.reason.length).toBeGreaterThan(5);
    }
  });

  it('a file with a setting on the wrong type is refused', () => {
    const doc = JSON.parse(exportForm(sample())) as { items: Record<string, Record<string, unknown>> };
    (doc.items['q-000001'] as Record<string, unknown>)['stars'] = 5;
    expect(parseImport(JSON.stringify(doc), { ids: counter('import') }).ok).toBe(false);
  });
});

describe('T-CSV-007: the CSV holds the simple inputs', () => {
  const f = form(
    question('q-000001', { type: 'phone', dataName: 'phone' }),
    question('q-000002', { type: 'number', dataName: 'amount' }),
    question('q-000003', { type: 'yesNo', dataName: 'ok' }),
    question('q-000004', { type: 'dropdown', dataName: 'pick', options: OPTIONS }),
    question('q-000005', { type: 'rating', dataName: 'stars', stars: 5 }),
    question('q-000006', { type: 'agree', dataName: 'terms' }),
    question('q-000007', { type: 'url', dataName: 'site' }),
  );
  const csv = (values: Record<string, string>): string[] => answersToCsv([{ answer: { id: 'a-000001', submittedAt: '2027-01-01T10:00:00.000Z', version: 1, values }, form: f }]).slice(1).split('\r\n');

  it('one cell per question, in the words of the responses page', () => {
    const lines = csv({ phone: '12345678', amount: '12.50', ok: 'yes', pick: 'choice_2', stars: '4', terms: 'true', site: 'https://example.org' });
    expect(lines[0]).toBe('_id,_submitted_at,_version,phone,amount,ok,pick,stars,terms,site');
    expect(lines[1]).toBe('a-000001,2027-01-01T10:00:00.000Z,1,12345678,12.50,Yes,Choice 2,4 of 5 stars,Yes,https://example.org');
  });

  it('a negative number and a phone with a plus start with a single quote (D-47)', () => {
    const cells = csv({ phone: '+6561234567', amount: '-5' })[1]?.split(',') ?? [];
    expect(cells[3]).toBe("'+6561234567");
    expect(cells[4]).toBe("'-5");
  });

  it('the handler, not the type name, decides which answers are lists', () => {
    expect(answersToCsv([{ answer: { id: 'a-000001', submittedAt: '2027-01-01T10:00:00.000Z', version: 1, values: { pick: 'choice_1' } }, form: f }])).toContain('Choice 1');
  });
});

describe('T-INP-002: random forms with the simple inputs', () => {
  it('forms made from seeds parse, publish and take their own answers', () => {
    const types = new Set<string>();
    for (let seed = 1; seed <= 300; seed++) {
      const f = randomForm(seed);
      for (const item of Object.values(f.items)) if (item.kind === 'question') types.add(item.type);
      expect(parseForm(JSON.parse(JSON.stringify(f))).ok, `form ${seed}`).toBe(true);
      const published = publishForm(f, '2027-01-01T00:00:00.000Z');
      expect(published.ok, `publish ${seed}`).toBe(true);
      if (!published.ok) continue;
      const answers = randomAnswers(f, seed);
      const r = validateAnswer(published.value.version, answers);
      expect(r.ok, `answers ${seed} ${JSON.stringify(!r.ok && r.problems)}`).toBe(true);
    }
    for (const t of ['phone', 'url', 'number', 'yesNo', 'dropdown', 'rating', 'agree']) expect(types.has(t), t).toBe(true);
  });
});
