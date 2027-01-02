import { Validator } from '@cfworker/json-schema';
import { describe, expect, it } from 'vitest';
import { validateAnswer } from '../answer.js';
import type { InputType, Question } from '../format/types.js';
import { publishForm } from '../publish.js';
import { emptyForm, question, withQuestions } from '../testing/fixtures.js';
import { isOnStep, meanOfDecimals } from './decimal.js';
import { isClockTime, isMoment, isRealDay, momentMs } from './days.js';
import { handlerFor } from './index.js';

const OPTIONS = ['A', 'B', 'C'].map((label, i) => ({ id: `opt-${i + 1}-0001`, label, value: label.toLowerCase() }));

function make(type: InputType, extra: Partial<Question> = {}): Question {
  const options = type === 'ranking' ? { options: OPTIONS } : {};
  return question('q-000001', { type, dataName: 'thing', ...options, ...extra });
}

/** The answer check of the server and the fill page, on a published form with one question. */
function check(q: Question, value: unknown): { ok: boolean; value?: unknown; message?: string | undefined } {
  const published = publishForm(withQuestions(emptyForm(), q), '2027-01-01T00:00:00.000Z');
  if (!published.ok) throw new Error(`cannot publish: ${JSON.stringify(published.problems)}`);
  const result = validateAnswer(published.value.version, { thing: value });
  if (result.ok) return { ok: true, value: result.value['thing'] };
  return { ok: false, message: result.problems[0]?.message };
}

/** The JSON Schema alone, on the value after the handler tidied it. */
function schemaSays(q: Question, value: unknown): boolean {
  const h = handlerFor(q.type);
  const tidy = h.isShape(value) ? h.normalise(value, q) : value;
  if (tidy === undefined) return true;
  return new Validator({ type: 'object', properties: { thing: h.schema(q) } }, '2020-12', false).validate({ thing: tidy }).valid;
}

describe('T-INP-001: the other inputs give the same result from validateAnswer and from the JSON Schema', () => {
  const table: [InputType, Partial<Question>, unknown][] = [
    ['slider', {}, '50'],
    ['slider', {}, '5e1'],
    ['slider', {}, 'abc'],
    ['rangeSlider', {}, ['10', '40']],
    ['rangeSlider', {}, ['10']],
    ['rangeSlider', {}, ['10', 'x']],
    ['date', {}, '2024-02-29'],
    ['date', {}, '2023-02-29'],
    ['date', {}, '1900-02-29'],
    ['date', {}, '2000-02-29'],
    ['date', {}, '2024-04-31'],
    ['date', {}, '2024-13-01'],
    ['date', {}, '2024-1-5'],
    ['dateRange', {}, ['2024-03-01', '2024-03-05']],
    ['dateRange', {}, ['2024-03-01']],
    ['dateRange', {}, ['2024-03-01', '2024-02-30']],
    ['time', {}, '00:00'],
    ['time', {}, '23:59'],
    ['time', {}, '24:00'],
    ['time', {}, '12:60'],
    ['time', {}, '9:5'],
    ['datetime', {}, '2024-02-29T10:30+08:00'],
    ['datetime', {}, '2024-03-01T10:30Z'],
    ['datetime', {}, '2024-03-01T10:30'],
    ['datetime', {}, '2023-02-29T10:30Z'],
    ['datetime', {}, '2024-03-01T25:30Z'],
    ['ranking', {}, ['c', 'a', 'b']],
    ['ranking', {}, ['a', 'b']],
    ['ranking', {}, ['a', 'a', 'b']],
    ['ranking', {}, ['a', 'b', 'd']],
  ];
  it.each(table)('%s %j with %j', (type, extra, value) => {
    const q = make(type, extra);
    expect(schemaSays(q, value)).toBe(check(q, value).ok);
  });

  it('the single value inputs take one text and the list inputs a list of texts, and nothing else passes isShape', () => {
    for (const type of ['slider', 'date', 'time', 'datetime'] as const) {
      const h = handlerFor(type);
      expect(h.isList, type).toBe(false);
      expect(h.isShape('abc'), type).toBe(true);
      for (const bad of [{}, { $gt: '' }, [], ['a'], 3, true, null, undefined]) expect(h.isShape(bad), `${type} ${JSON.stringify(bad)}`).toBe(false);
      expect(check(make(type), { $gt: '' }).ok, type).toBe(false);
      expect(check(make(type), 5).ok, type).toBe(false);
      expect(check(make(type), ['a']).ok, type).toBe(false);
    }
    for (const type of ['rangeSlider', 'dateRange', 'ranking'] as const) {
      const h = handlerFor(type);
      expect(h.isList, type).toBe(true);
      expect(h.isShape(['a', 'b']), type).toBe(true);
      for (const bad of ['abc', {}, { $gt: '' }, [1], [{}], [['a']], 3, true, null, undefined]) expect(h.isShape(bad), `${type} ${JSON.stringify(bad)}`).toBe(false);
      expect(check(make(type), 'abc').ok, type).toBe(false);
      expect(check(make(type), [{ $gt: '' }]).ok, type).toBe(false);
    }
  });

  it('a NUL is refused in every one of them', () => {
    for (const type of ['slider', 'date', 'time', 'datetime'] as const) expect(check(make(type), '1\u0000').ok, type).toBe(false);
    for (const type of ['rangeSlider', 'dateRange', 'ranking'] as const) expect(check(make(type), ['a', 'b\u0000']).ok, type).toBe(false);
  });
});

describe('helpers for exact decimals, days and moments', () => {
  it('isOnStep counts steps from the smallest without binary rounding', () => {
    expect(isOnStep('0.3', '0', '0.1')).toBe(true);
    expect(isOnStep('0.35', '0', '0.1')).toBe(false);
    expect(isOnStep('7', '1', '3')).toBe(true);
    expect(isOnStep('8', '1', '3')).toBe(false);
    expect(isOnStep('-2', '-10', '2')).toBe(true);
    expect(isOnStep('1.10', '0', '0.05')).toBe(true);
  });

  it('meanOfDecimals is exact and trims trailing zeros', () => {
    expect(meanOfDecimals(['1', '2'])).toBe('1.5');
    expect(meanOfDecimals(['0.1', '0.2'])).toBe('0.15');
    expect(meanOfDecimals(['-1', '1'])).toBe('0');
    expect(meanOfDecimals(['1', '1', '2'])).toBe('1.33');
    expect(meanOfDecimals(['5'])).toBe('5');
  });

  it('isRealDay knows leap years', () => {
    expect(isRealDay('2024-02-29')).toBe(true);
    expect(isRealDay('2023-02-29')).toBe(false);
    expect(isRealDay('1900-02-29')).toBe(false);
    expect(isRealDay('2000-02-29')).toBe(true);
    expect(isRealDay('2024-00-10')).toBe(false);
    expect(isRealDay('2024-12-32')).toBe(false);
    expect(isRealDay('0000-01-01')).toBe(false);
    expect(isRealDay('2024-1-05')).toBe(false);
  });

  it('isClockTime and isMoment', () => {
    expect(isClockTime('00:00')).toBe(true);
    expect(isClockTime('23:59')).toBe(true);
    expect(isClockTime('24:00')).toBe(false);
    expect(isMoment('2024-02-29T10:30+08:00')).toBe(true);
    expect(isMoment('2024-02-29T10:30Z')).toBe(true);
    expect(isMoment('2024-02-29T10:30')).toBe(false);
    expect(isMoment('2024-02-29 10:30Z')).toBe(false);
    expect(momentMs('2024-03-01T10:30+08:00')).toBe(momentMs('2024-03-01T02:30Z'));
    expect(momentMs('2024-03-01T10:30Z')).toBeGreaterThan(momentMs('2024-03-01T10:30+08:00'));
  });
});

describe('T-SLD-001: slider', () => {
  const s = (extra: Partial<Question> = {}): Question => make('slider', { min: '0', max: '10', step: '2', ...extra });

  it.each([
    ['4', true],
    ['0', true],
    ['10', true],
    ['5', false],
    ['12', false],
    ['-2', false],
    ['4.0', true],
    ['', true],
  ])('%j inside 0 to 10 with step 2 is %s', (value, ok) => {
    expect(check(s(), value).ok).toBe(ok);
  });

  it('without settings it is 0 to 100 with step 1', () => {
    expect(check(make('slider'), '100').ok).toBe(true);
    expect(check(make('slider'), '101').ok).toBe(false);
    expect(check(make('slider'), '0.5').ok).toBe(false);
  });

  it('a decimal step works exactly', () => {
    const q = make('slider', { min: '0', max: '1', step: '0.1' });
    expect(check(q, '0.3').ok).toBe(true);
    expect(check(q, '0.35').ok).toBe(false);
  });

  it('the message says the rule', () => {
    expect(check(s(), '5').message).toMatch(/step/i);
    expect(check(s(), '12').message).toMatch(/at most 10/i);
    expect(check(s(), '-2').message).toMatch(/at least 0/i);
  });

  it('starts empty: an empty value is no answer, and required is then missing', () => {
    expect(check(s(), '')).toEqual({ ok: true, value: undefined });
    expect(check(s({ required: true }), '').ok).toBe(false);
  });

  it('is shown as its number', () => {
    expect(handlerFor('slider').render('4', s())).toBe('4');
  });
});

describe('T-RSL-001: range slider', () => {
  const r = (extra: Partial<Question> = {}): Question => make('rangeSlider', { min: '0', max: '100', step: '5', ...extra });

  it.each([
    [['10', '40'], true],
    [['10', '10'], true],
    [['40', '10'], false],
    [['10', '42'], false],
    [['10'], false],
    [['10', '40', '50'], false],
    [['-5', '40'], false],
    [['10', '105'], false],
  ])('%j is %s', (value, ok) => {
    expect(check(r(), value).ok).toBe(ok);
  });

  it('says which rule broke', () => {
    expect(check(r(), ['40', '10']).message).toMatch(/higher than/i);
    expect(check(r(), ['10']).message).toMatch(/both/i);
  });

  it('an empty list is no answer', () => {
    expect(check(r(), [])).toEqual({ ok: true, value: undefined });
    expect(check(r({ required: true }), []).ok).toBe(false);
  });

  it('renders as a range, and one value of it for the CSV', () => {
    expect(handlerFor('rangeSlider').render(['10', '40'], r())).toBe('10 to 40');
    expect(handlerFor('rangeSlider').render(['10'], r())).toBe('10');
  });
});

describe('T-DAT-001: date', () => {
  it.each([
    ['2024-02-29', true],
    ['2023-02-29', false],
    ['2024-13-01', false],
    ['2024-1-5', false],
    ['24-01-05', false],
    ['2024-01-05T10:00', false],
    ['2024/01/05', false],
  ])('%j is %s', (value, ok) => {
    expect(check(make('date'), value).ok).toBe(ok);
  });

  it('is stored as typed, without spaces around', () => {
    expect(check(make('date'), ' 2024-02-29 ')).toEqual({ ok: true, value: '2024-02-29' });
  });

  it('earliest and latest are inclusive', () => {
    const q = make('date', { earliest: '2024-01-01', latest: '2024-12-31' });
    expect(check(q, '2024-01-01').ok).toBe(true);
    expect(check(q, '2024-12-31').ok).toBe(true);
    expect(check(q, '2023-12-31').ok).toBe(false);
    const late = check(q, '2025-01-01');
    expect(late.ok).toBe(false);
    expect(late.message).toMatch(/2024-12-31/);
    expect(check(q, '2023-12-31').message).toMatch(/2024-01-01/);
  });
});

describe('T-DRA-001: date range', () => {
  it.each([
    [['2024-03-01', '2024-03-05'], true],
    [['2024-03-01', '2024-03-01'], true],
    [['2024-03-05', '2024-03-01'], false],
    [['2024-03-01'], false],
    [['2024-03-01', '2023-02-29'], false],
  ])('%j is %s', (value, ok) => {
    expect(check(make('dateRange'), value).ok).toBe(ok);
  });

  it('says the end is before the start', () => {
    expect(check(make('dateRange'), ['2024-03-05', '2024-03-01']).message).toMatch(/end/i);
  });

  it('earliest and latest apply to both days', () => {
    const q = make('dateRange', { earliest: '2024-01-01', latest: '2024-12-31' });
    expect(check(q, ['2024-02-01', '2024-03-01']).ok).toBe(true);
    expect(check(q, ['2023-12-01', '2024-03-01']).ok).toBe(false);
    expect(check(q, ['2024-02-01', '2025-03-01']).ok).toBe(false);
  });

  it('renders as two days', () => {
    expect(handlerFor('dateRange').render(['2024-03-01', '2024-03-05'], make('dateRange'))).toBe('2024-03-01 to 2024-03-05');
  });
});

describe('T-TIM-001: time', () => {
  it.each([
    ['00:00', true],
    ['23:59', true],
    ['24:00', false],
    ['12:60', false],
    ['9:5', false],
    ['09:05:00', false],
  ])('%j is %s', (value, ok) => {
    expect(check(make('time'), value).ok).toBe(ok);
  });

  it('earliest and latest', () => {
    const q = make('time', { earliest: '09:00', latest: '17:00' });
    expect(check(q, '09:00').ok).toBe(true);
    expect(check(q, '17:00').ok).toBe(true);
    expect(check(q, '18:00').ok).toBe(false);
    expect(check(q, '08:59').ok).toBe(false);
    expect(check(q, '18:00').message).toMatch(/17:00/);
  });
});

describe('T-DTM-001: date and time', () => {
  it.each([
    ['2024-02-29T10:30+08:00', true],
    ['2024-03-01T10:30Z', true],
    ['2024-03-01T10:30-05:30', true],
    ['2024-03-01T10:30', false],
    ['2023-02-29T10:30Z', false],
    ['2024-03-01T10:30+8', false],
    ['2024-03-01 10:30Z', false],
  ])('%j is %s', (value, ok) => {
    expect(check(make('datetime'), value).ok).toBe(ok);
  });

  it('earliest and latest compare the moment, not the text', () => {
    const q = make('datetime', { earliest: '2024-03-01T00:00+08:00', latest: '2024-03-01T12:00+08:00' });
    expect(check(q, '2024-03-01T10:00+08:00').ok).toBe(true);
    expect(check(q, '2024-03-01T03:00Z').ok).toBe(true);
    expect(check(q, '2024-03-01T05:00Z').ok).toBe(false);
    expect(check(q, '2024-02-29T15:00Z').ok).toBe(false);
  });

  it('renders the day, the time and the zone', () => {
    expect(handlerFor('datetime').render('2024-02-29T10:30+08:00', make('datetime'))).toBe('2024-02-29 10:30 +08:00');
    expect(handlerFor('datetime').render('2024-03-01T10:30Z', make('datetime'))).toBe('2024-03-01 10:30 UTC');
  });
});

describe('T-RNK-001: ranking', () => {
  it.each([
    [['c', 'a', 'b'], true],
    [['a', 'b', 'c'], true],
    [['a', 'b'], false],
    [['a', 'a', 'b'], false],
    [['a', 'b', 'd'], false],
    [['a', 'b', 'c', 'a'], false],
  ])('%j is %s', (value, ok) => {
    expect(check(make('ranking'), value).ok).toBe(ok);
  });

  it('keeps the order the person chose', () => {
    expect(check(make('ranking'), ['c', 'a', 'b'])).toEqual({ ok: true, value: ['c', 'a', 'b'] });
  });

  it('is shown with the labels of the options in order', () => {
    expect(handlerFor('ranking').render(['c', 'a', 'b'], make('ranking'))).toBe('C, A, B');
    expect(handlerFor('ranking').render(['c'], make('ranking'))).toBe('C');
  });

  it('has options, and no condition rule but "given" makes sense for it', () => {
    expect(handlerFor('ranking').hasOptions).toBe(true);
  });
});
