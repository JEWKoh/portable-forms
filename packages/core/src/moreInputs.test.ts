import { describe, expect, it } from 'vitest';
import { validateAnswer } from './answer.js';
import { allowedOps, findProblems, visibleItems } from './conditions.js';
import { answersToCsv } from './csv.js';
import { setQuestionLimits } from './editor/commands.js';
import { changeType, possibleTypes, typeChangeLosses } from './editor/typeChange.js';
import { getQuestion, optionsOf } from './format/access.js';
import { INPUT_TYPES, type Form, type InputType, type Question } from './format/types.js';
import { parseForm, validateForm } from './format/validate.js';
import { describeChanges } from './history/describe.js';
import { exportForm, parseImport } from './importExport.js';
import { limitHint } from './inputs/simpleHints.js';
import { overviewOf, type OverviewEntry } from './overview.js';
import { publishForm } from './publish.js';
import { counter, emptyForm, question, withQuestions } from './testing/fixtures.js';
import { randomAnswers, randomForm } from './testing/generate.js';

const OPTIONS = ['A', 'B', 'C'].map((label, i) => ({ id: `opt-${i + 1}-0001`, label, value: label.toLowerCase() }));

function form(...questions: Question[]): Form {
  return withQuestions(emptyForm(), ...questions);
}

function must<T>(r: { ok: true; value: T } | { ok: false; code: string; problems?: unknown }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code} ${JSON.stringify(r.problems)}`);
  return r.value;
}

const q1 = (f: Form): Question => f.items['q-000001'] as Question;
const mk = (type: InputType, extra: Partial<Question> = {}): Question => question('q-000001', { type, dataName: 'thing', ...extra });

describe('the 20 inputs', () => {
  it('the table holds twenty types', () => {
    expect(INPUT_TYPES).toHaveLength(20);
    for (const t of ['address', 'slider', 'rangeSlider', 'date', 'dateRange', 'time', 'datetime', 'ranking']) expect(INPUT_TYPES).toContain(t);
  });
});

describe('T-LIM-010: the settings of the other inputs are checked', () => {
  const bad = (q: Question): string[] => validateForm(form(q)).map((p) => p.rule);

  it('good settings pass', () => {
    expect(validateForm(form(mk('slider', { min: '0', max: '10', step: '2' })))).toEqual([]);
    expect(validateForm(form(mk('rangeSlider', { min: '-1', max: '1', step: '0.5' })))).toEqual([]);
    expect(validateForm(form(mk('date', { earliest: '2024-01-01', latest: '2024-12-31' })))).toEqual([]);
    expect(validateForm(form(mk('dateRange', { earliest: '2024-02-29' })))).toEqual([]);
    expect(validateForm(form(mk('time', { earliest: '09:00', latest: '17:00' })))).toEqual([]);
    expect(validateForm(form(mk('datetime', { earliest: '2024-03-01T00:00+08:00', latest: '2024-03-02T00:00Z' })))).toEqual([]);
    expect(validateForm(form(mk('ranking', { options: OPTIONS })))).toEqual([]);
  });

  it.each([
    [mk('slider', { min: '10', max: '0' })],
    [mk('slider', { min: '0', max: '10', step: '0' })],
    [mk('slider', { min: '0', max: '10', step: '-1' })],
    [mk('slider', { min: '0', max: '10', step: '3' })],
    [mk('slider', { step: '3' })],
    [mk('slider', { min: 'abc' })],
    [mk('slider', { unit: 'SGD' })],
    [mk('slider', { decimals: 2 })],
    [mk('rangeSlider', { min: '0', max: '10', step: '4' })],
    [mk('number', { step: '1' })],
    [mk('rating', { step: '1' })],
    [mk('date', { earliest: '2023-02-29' })],
    [mk('date', { earliest: '2024-05-01', latest: '2024-04-01' })],
    [mk('date', { earliest: '09:00' })],
    [mk('dateRange', { latest: '2024-13-01' })],
    [mk('time', { earliest: '24:00' })],
    [mk('time', { earliest: '17:00', latest: '09:00' })],
    [mk('time', { earliest: '2024-01-01' })],
    [mk('datetime', { earliest: '2024-03-01T10:00' })],
    [mk('datetime', { earliest: '2024-03-02T10:00Z', latest: '2024-03-01T10:00Z' })],
    [mk('shortText', { earliest: '2024-01-01' })],
    [mk('number', { latest: '5' })],
    [mk('slider', { earliest: '2024-01-01' })],
    [mk('ranking')],
    [mk('slider', { options: OPTIONS })],
    [mk('date', { options: OPTIONS })],
  ])('%# a wrong setting is refused', (q) => {
    expect(bad(q).length).toBeGreaterThan(0);
  });

  it('setQuestionLimits sets, clears and refuses', () => {
    const start = form(mk('slider'));
    const set = must(setQuestionLimits(start, 'q-000001', { min: '0', max: '10', step: '2' }));
    expect(q1(set)).toMatchObject({ min: '0', max: '10', step: '2' });
    expect(q1(must(setQuestionLimits(set, 'q-000001', { step: null }))).step).toBeUndefined();
    for (const limits of [{ min: '10', max: '0' }, { step: '0' }, { step: '3' }, { max: '11' }]) expect(setQuestionLimits(set, 'q-000001', limits).ok, JSON.stringify(limits)).toBe(false);
    const dates = must(setQuestionLimits(form(mk('date')), 'q-000001', { earliest: '2024-01-01', latest: '2024-12-31' }));
    expect(q1(dates)).toMatchObject({ earliest: '2024-01-01', latest: '2024-12-31' });
    expect(setQuestionLimits(dates, 'q-000001', { earliest: '2025-01-01' }).ok).toBe(false);
    expect(setQuestionLimits(dates, 'q-000001', { earliest: '2024-02-30' }).ok).toBe(false);
    expect(q1(must(setQuestionLimits(dates, 'q-000001', { earliest: null, latest: null }))).earliest).toBeUndefined();
    expect(setQuestionLimits(form(mk('shortText')), 'q-000001', { earliest: '2024-01-01' }).ok).toBe(false);
  });

  it('the hint says the limits before typing', () => {
    expect(limitHint(mk('date', { earliest: '2024-01-01', latest: '2024-12-31' }))).toBe('Between 2024-01-01 and 2024-12-31');
    expect(limitHint(mk('date', { earliest: '2024-01-01' }))).toBe('Not before 2024-01-01');
    expect(limitHint(mk('time', { latest: '17:00' }))).toBe('Not after 17:00');
    expect(limitHint(mk('slider', { min: '0', max: '10', step: '2' }))).toBe('Between 0 and 10, in steps of 2');
    expect(limitHint(mk('rangeSlider'))).toBe('Between 0 and 100, in steps of 1');
    expect(limitHint(mk('date'))).toBeUndefined();
    expect(limitHint(mk('ranking'))).toBeUndefined();
  });
});

describe('T-TYP-007: type changes of the other inputs', () => {
  const n = (extra: Partial<Question> = {}): Question => mk('number', extra);

  it('number, slider and rating change into each other, date into date and time', () => {
    expect(possibleTypes(form(n()), 'q-000001').sort()).toEqual(['rating', 'slider']);
    expect(possibleTypes(form(mk('slider')), 'q-000001').sort()).toEqual(['number', 'rating']);
    expect(possibleTypes(form(mk('rating')), 'q-000001').sort()).toEqual(['number', 'slider']);
    expect(possibleTypes(form(mk('date')), 'q-000001')).toEqual(['datetime']);
  });

  it.each([
    ['datetime', 'date'],
    ['slider', 'rangeSlider'],
    ['rangeSlider', 'slider'],
    ['dateRange', 'date'],
    ['time', 'datetime'],
    ['ranking', 'checkboxes'],
    ['checkboxes', 'ranking'],
  ] as [InputType, InputType][])('%s to %s is refused', (from, to) => {
    const extra = from === 'ranking' || from === 'checkboxes' ? { options: OPTIONS } : {};
    expect(changeType(form(mk(from, extra)), 'q-000001', to, { confirmed: true }).ok).toBe(false);
  });

  it('slider to number says the step goes, and keeps the smallest and the largest', () => {
    const f = form(mk('slider', { min: '0', max: '10', step: '2' }));
    expect(must(typeChangeLosses(f, 'q-000001', 'number'))).toEqual([{ kind: 'numberSettings', step: '2' }]);
    expect(changeType(f, 'q-000001', 'number', { confirmed: false }).ok).toBe(false);
    const done = q1(must(changeType(f, 'q-000001', 'number', { confirmed: true })).form);
    expect(done).toMatchObject({ type: 'number', min: '0', max: '10' });
    expect(done).not.toHaveProperty('step');
  });

  it('number to slider says the unit and the places go', () => {
    const f = form(n({ unit: 'SGD', min: '0', max: '10', decimals: 1 }));
    expect(must(typeChangeLosses(f, 'q-000001', 'slider'))).toEqual([{ kind: 'numberSettings', unit: 'SGD', decimals: 1 }]);
    const done = must(changeType(f, 'q-000001', 'slider', { confirmed: true })).form;
    expect(q1(done)).toMatchObject({ type: 'slider', min: '0', max: '10' });
    expect(validateForm(done)).toEqual([]);
  });

  it('number to slider drops a smallest and a largest that the slider could not meet', () => {
    const f = form(n({ min: '0.5', max: '9.7' }));
    const losses = must(typeChangeLosses(f, 'q-000001', 'slider'));
    expect(losses).toEqual([{ kind: 'numberSettings', min: '0.5', max: '9.7' }]);
    const done = must(changeType(f, 'q-000001', 'slider', { confirmed: true })).form;
    expect(validateForm(done)).toEqual([]);
    expect(q1(done)).not.toHaveProperty('min');
  });

  it('slider to rating loses its settings, rating to slider loses the stars', () => {
    const f = form(mk('slider', { min: '1', max: '5' }));
    expect(must(typeChangeLosses(f, 'q-000001', 'rating'))).toEqual([{ kind: 'numberSettings', min: '1', max: '5' }]);
    const stars = form(mk('rating', { stars: 7 }));
    expect(must(typeChangeLosses(stars, 'q-000001', 'slider'))).toEqual([{ kind: 'stars', stars: 7 }]);
    expect(q1(must(changeType(stars, 'q-000001', 'slider', { confirmed: true })).form)).not.toHaveProperty('stars');
    expect(must(typeChangeLosses(form(mk('slider')), 'q-000001', 'rating'))).toEqual([]);
  });

  it('date to date and time says the earliest and the latest day go', () => {
    const f = form(mk('date', { earliest: '2024-01-01', latest: '2024-12-31' }));
    expect(must(typeChangeLosses(f, 'q-000001', 'datetime'))).toEqual([{ kind: 'dayLimits', earliest: '2024-01-01', latest: '2024-12-31' }]);
    expect(changeType(f, 'q-000001', 'datetime', { confirmed: false }).ok).toBe(false);
    const done = q1(must(changeType(f, 'q-000001', 'datetime', { confirmed: true })).form);
    expect(done.type).toBe('datetime');
    expect(done).not.toHaveProperty('earliest');
    expect(must(typeChangeLosses(form(mk('date')), 'q-000001', 'datetime'))).toEqual([]);
  });

  it('every row works and the form still validates', () => {
    for (const [from, to, extra] of [
      ['number', 'slider', { min: '1', max: '9', decimals: 2, unit: 'x' }],
      ['slider', 'number', { step: '5' }],
      ['slider', 'rating', { min: '1' }],
      ['rating', 'slider', { stars: 4 }],
      ['date', 'datetime', { earliest: '2024-01-01' }],
    ] as [InputType, InputType, Partial<Question>][]) {
      const next = must(changeType(form(mk(from, extra)), 'q-000001', to, { confirmed: true }, counter('row'))).form;
      expect(validateForm(next), `${from} to ${to}`).toEqual([]);
    }
  });
});

describe('T-CND-012: conditions and the other inputs', () => {
  it('none of the new inputs offers a rule but "given"', () => {
    for (const type of ['slider', 'rangeSlider', 'date', 'dateRange', 'time', 'datetime', 'ranking'] as const) expect(allowedOps(type), type).toEqual(['given']);
  });

  it('a question shown when a date was given', () => {
    const f = form(mk('date', { dataName: 'day' }), question('q-000002', { dataName: 'dep', condition: { questionId: 'q-000001', op: 'given' } }));
    expect(findProblems(f)).toEqual([]);
    expect(visibleItems(f, { day: '2024-02-29' })).toEqual(['q-000001', 'q-000002']);
    expect(visibleItems(f, {})).toEqual(['q-000001']);
  });

  it('a question shown when a range was given', () => {
    const f = form(mk('rangeSlider', { dataName: 'span' }), question('q-000002', { dataName: 'dep', condition: { questionId: 'q-000001', op: 'given' } }));
    expect(visibleItems(f, { span: ['1', '2'] })).toEqual(['q-000001', 'q-000002']);
    expect(visibleItems(f, {})).toEqual(['q-000001']);
  });

  it('a ranking has options that can be read, but no rule names them', () => {
    expect(optionsOf(mk('ranking', { options: OPTIONS }))).toHaveLength(3);
  });
});

describe('T-HIS-012: history names the limits of the other inputs', () => {
  it.each([
    [mk('slider', { step: '1' }), mk('slider', { step: '2' })],
    [mk('date', { earliest: '2024-01-01' }), mk('date', { earliest: '2024-02-01' })],
    [mk('time', { latest: '17:00' }), mk('time')],
    [mk('datetime'), mk('datetime', { latest: '2024-03-01T10:00Z' })],
  ])('%# a changed setting is said in words', (a, b) => {
    expect(describeChanges(form(a), form(b))).toEqual(['1 changed', 'Limits of "Label of q-000001" changed']);
  });
});

describe('T-IMP-008: the JSON file keeps the other inputs', () => {
  const sample = (): Form =>
    form(
      question('q-000001', { type: 'slider', dataName: 'slide', min: '0', max: '10', step: '2' }),
      question('q-000002', { type: 'rangeSlider', dataName: 'span', min: '0', max: '100', step: '5' }),
      question('q-000003', { type: 'date', dataName: 'day', earliest: '2024-01-01', latest: '2024-12-31' }),
      question('q-000004', { type: 'dateRange', dataName: 'stay', earliest: '2024-01-01' }),
      question('q-000005', { type: 'time', dataName: 'at', earliest: '09:00', latest: '17:00' }),
      question('q-000006', { type: 'datetime', dataName: 'when', latest: '2030-01-01T00:00+08:00' }),
      question('q-000007', { type: 'ranking', dataName: 'order', options: OPTIONS }),
    );

  it('exports and imports every input and its settings', () => {
    const text = exportForm(sample());
    const doc = JSON.parse(text) as { items: Record<string, Record<string, unknown>> };
    expect(doc.items['q-000001']).toMatchObject({ min: '0', max: '10', step: '2' });
    expect(doc.items['q-000003']).toMatchObject({ earliest: '2024-01-01', latest: '2024-12-31' });
    const back = parseImport(text, { ids: counter('import') });
    expect(back.ok).toBe(true);
    if (back.ok) for (const id of ['q-000001', 'q-000002', 'q-000003', 'q-000004', 'q-000005', 'q-000006', 'q-000007']) expect(back.form.items[id], id).toEqual(sample().items[id]);
  });

  it.each([
    ['step', '0', 'q-000001'],
    ['step', 3, 'q-000001'],
    ['earliest', '2023-02-29', 'q-000003'],
    ['latest', '24:00', 'q-000005'],
    ['earliest', 'tomorrow', 'q-000006'],
    ['earliest', '2025-01-01', 'q-000003'],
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

  it('a ranking with one option is a valid draft but cannot be published', () => {
    const f = form(question('q-000001', { type: 'ranking', options: OPTIONS.slice(0, 1) }));
    expect(parseForm(JSON.parse(JSON.stringify(f))).ok).toBe(true);
    expect(publishForm(f, '2027-01-01T00:00:00.000Z').ok).toBe(false);
  });
});

describe('T-CSV-007: the CSV holds the other inputs', () => {
  const f = form(
    mk('rangeSlider', { dataName: 'span' }),
    question('q-000002', { type: 'dateRange', dataName: 'stay' }),
    question('q-000003', { type: 'ranking', dataName: 'order', options: OPTIONS }),
    question('q-000004', { type: 'slider', dataName: 'slide' }),
    question('q-000005', { type: 'date', dataName: 'day' }),
    question('q-000006', { type: 'time', dataName: 'at' }),
    question('q-000007', { type: 'datetime', dataName: 'when' }),
  );
  const lines = (values: Record<string, string | string[]>): string[] => answersToCsv([{ answer: { id: 'a-000001', submittedAt: '2027-01-01T10:00:00.000Z', version: 1, values }, form: f }]).slice(1).split('\r\n');

  it('joins the two values of a range with "; " and holds the ranking in order', () => {
    const out = lines({ span: ['10', '40'], stay: ['2024-03-01', '2024-03-05'], order: ['c', 'a', 'b'], slide: '7', day: '2024-02-29', at: '09:30', when: '2024-02-29T10:30+08:00' });
    expect(out[0]).toBe('_id,_submitted_at,_version,span,stay,order,slide,day,at,when');
    expect(out[1]).toBe('a-000001,2027-01-01T10:00:00.000Z,1,10; 40,2024-03-01; 2024-03-05,C; A; B,7,2024-02-29,09:30,2024-02-29 10:30 +08:00');
  });
});

describe('T-INP-002: random forms with the other inputs', () => {
  it('forms made from seeds parse, publish and take their own answers', () => {
    const types = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const f = randomForm(seed);
      for (const item of Object.values(f.items)) if (item.kind === 'question') types.add(item.type);
      expect(parseForm(JSON.parse(JSON.stringify(f))).ok, `form ${seed}`).toBe(true);
      const published = publishForm(f, '2027-01-01T00:00:00.000Z');
      expect(published.ok, `publish ${seed}`).toBe(true);
      if (!published.ok) continue;
      const r = validateAnswer(published.value.version, randomAnswers(f, seed));
      expect(r.ok, `answers ${seed} ${JSON.stringify(!r.ok && r.problems)}`).toBe(true);
    }
    for (const t of INPUT_TYPES) expect(types.has(t), t).toBe(true);
  });
});

describe('T-OVW-001: the overview of the answers per question', () => {
  const f = form(
    question('q-000001', { type: 'dropdown', dataName: 'pick', options: OPTIONS }),
    question('q-000002', { type: 'rating', dataName: 'stars', stars: 3 }),
    question('q-000003', { type: 'number', dataName: 'amount' }),
    question('q-000004', { type: 'date', dataName: 'day' }),
    question('q-000005', { type: 'checkboxes', dataName: 'many', options: OPTIONS }),
    question('q-000006', { type: 'yesNo', dataName: 'ok' }),
    question('q-000007', { type: 'agree', dataName: 'terms' }),
    question('q-000008', { type: 'slider', dataName: 'slide' }),
    question('q-000009', { type: 'ranking', dataName: 'order', options: OPTIONS }),
    question('q-000010', { type: 'shortText', dataName: 'note' }),
  );
  const entry = (values: OverviewEntry['values']): OverviewEntry => ({ version: 1, form: f, values });
  const entries = [
    entry({ pick: 'a', stars: '3', amount: '10', day: '2024-01-01', many: ['a', 'c'], ok: 'yes', terms: 'true', slide: '1', order: ['a', 'b', 'c'], note: 'x' }),
    entry({ pick: 'a', stars: '1', amount: '-2.5', many: ['c'], ok: 'no', terms: 'true', slide: '2' }),
    entry({ pick: 'c', stars: '3', amount: '4', day: '2024-01-02', ok: 'yes' }),
    entry({ amount: '0.5' }),
  ];
  const byId = (id: string) => overviewOf(entries).find((o) => o.questionId === id);

  it('has one line per question in the order of the form', () => {
    expect(overviewOf(entries).map((o) => o.questionId)).toEqual(Array.from({ length: 10 }, (_, i) => `q-${String(i + 1).padStart(6, '0')}`));
  });

  it('counts per value for a dropdown, with the options nobody chose at zero', () => {
    expect(byId('q-000001')).toMatchObject({ answered: 3, counts: [{ value: 'a', label: 'A', count: 2 }, { value: 'b', label: 'B', count: 0 }, { value: 'c', label: 'C', count: 1 }] });
  });

  it('counts per star, for checkboxes each choice, for yes/no both', () => {
    expect(byId('q-000002')?.counts?.map((c) => [c.label, c.count])).toEqual([['1 star', 1], ['2 stars', 0], ['3 stars', 2]]);
    expect(byId('q-000005')?.counts?.map((c) => c.count)).toEqual([1, 0, 2]);
    expect(byId('q-000005')?.answered).toBe(2);
    expect(byId('q-000006')?.counts?.map((c) => [c.label, c.count])).toEqual([['Yes', 2], ['No', 1]]);
  });

  it('counts the ticked boxes of an agree question', () => {
    expect(byId('q-000007')).toMatchObject({ answered: 2, counts: [{ value: 'true', label: 'Yes', count: 2 }] });
  });

  it('gives the smallest, the largest and the mean of numbers, exactly', () => {
    expect(byId('q-000003')).toMatchObject({ answered: 4, numbers: { smallest: '-2.5', largest: '10', mean: '3' } });
    expect(byId('q-000008')).toMatchObject({ answered: 2, numbers: { smallest: '1', largest: '2', mean: '1.5' } });
  });

  it('counts the answers of the others', () => {
    for (const id of ['q-000004', 'q-000009', 'q-000010']) expect(byId(id)?.counts, id).toBeUndefined();
    expect(byId('q-000004')).toMatchObject({ answered: 2 });
    expect(byId('q-000009')).toMatchObject({ answered: 1 });
    expect(byId('q-000010')).toMatchObject({ answered: 1 });
  });

  it('is empty and safe with no answers, and ignores a value of the wrong shape', () => {
    expect(overviewOf([])).toEqual([]);
    const odd = overviewOf([entry({ amount: 'abc', pick: ['a'] })]);
    expect(odd.find((o) => o.questionId === 'q-000003')).toMatchObject({ answered: 1 });
    expect(odd.find((o) => o.questionId === 'q-000003')?.numbers).toBeUndefined();
  });

  it('reads each answer with the form of its own version, and shows the newest questions', () => {
    const older = form(question('q-000001', { type: 'dropdown', dataName: 'pick', options: OPTIONS.slice(0, 2) }));
    const out = overviewOf([{ version: 1, form: older, values: { pick: 'b' } }, { version: 2, form: f, values: { pick: 'b' } }]);
    expect(out).toHaveLength(10);
    expect(out[0]?.counts?.find((c) => c.value === 'b')?.count).toBe(2);
  });

  it('getQuestion is unaffected', () => {
    expect(getQuestion(f, 'q-000001')?.type).toBe('dropdown');
  });
});
