import { Validator } from '@cfworker/json-schema';
import { describe, expect, it } from 'vitest';
import { validateAnswer } from '../answer.js';
import type { InputType, Question } from '../format/types.js';
import { publishForm } from '../publish.js';
import { emptyForm, question, withQuestions } from '../testing/fixtures.js';
import { compareDecimal, decimalPlaces, isDecimalText } from './decimal.js';
import { handlerFor } from './index.js';
import { readNumber } from './numberText.js';

const OPTIONS = [1, 2, 3].map((n) => ({ id: `opt-${n}-0001`, label: `City ${n}`, value: `option_${n}` }));

function make(type: InputType, extra: Partial<Question> = {}): Question {
  const options = type === 'dropdown' ? { options: OPTIONS } : {};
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

describe('T-INP-001: every simple input gives the same result from validateAnswer and from the JSON Schema', () => {
  const table: [InputType, Partial<Question>, unknown][] = [
    ['phone', {}, '+65 6123-4567'],
    ['phone', {}, '6123 4567'],
    ['phone', {}, '12345'],
    ['phone', {}, '555-CALL-NOW'],
    ['url', {}, 'https://example.org/a?b=1'],
    ['url', {}, 'javascript:alert(1)'],
    ['number', { decimals: 2 }, '12.50'],
    ['number', { decimals: 2 }, '1.234'],
    ['number', {}, '1e5'],
    ['yesNo', {}, 'yes'],
    ['yesNo', {}, 'maybe'],
    ['dropdown', {}, 'option_2'],
    ['dropdown', {}, 'option_9'],
    ['rating', { stars: 4 }, '4'],
    ['rating', { stars: 4 }, '5'],
    ['agree', {}, 'true'],
    ['agree', {}, 'false'],
  ];
  it.each(table)('%s %j with %j', (type, extra, value) => {
    const q = make(type, extra);
    expect(schemaSays(q, value)).toBe(check(q, value).ok);
  });

  it('every simple input takes one text and refuses an object, a list, a number and null before any rule runs', () => {
    for (const type of ['phone', 'url', 'number', 'yesNo', 'dropdown', 'rating', 'agree'] as const) {
      const h = handlerFor(type);
      expect(h.isShape('abc'), type).toBe(true);
      for (const bad of [{}, { $gt: '' }, [], ['a'], 3, true, null, undefined]) expect(h.isShape(bad), `${type} ${JSON.stringify(bad)}`).toBe(false);
      expect(check(make(type), { $gt: '' }).ok, type).toBe(false);
      expect(check(make(type), 5).ok, type).toBe(false);
      expect(check(make(type), ['a']).ok, type).toBe(false);
    }
  });
});

describe('T-PHN-001: phone', () => {
  it.each([
    ['+65 6123-4567', '+6561234567'],
    ['  +6561234567  ', '+6561234567'],
    ['+1 (202) 555-0143', '+12025550143'],
    ['+44.7400.123456', '+447400123456'],
    ['+65 8123 4567', '+6581234567'],
    ['+60 12-345 6789', '+60123456789'],
  ])('%j is stored as %j', (typed, stored) => {
    expect(check(make('phone'), typed)).toEqual({ ok: true, value: stored });
  });

  it.each(['12345', '0212345678', '1234567', '+12345', '+1234567890123456', '+658123456', '+999123456789', '555-CALL-NOW', '+', '++6512345678', '65+12345678', '12 34 x5678', '١٢٣٤٥٦٧٨', '<script>', '{"$gt":""}', '__proto__', '+65 6123 4567 ext 5'])('%j is refused with a sentence', (typed) => {
    const r = check(make('phone'), typed);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(/phone/i);
    expect(r.message).not.toMatch(/email/i);
  });

  it('an empty phone is not an answer', () => {
    expect(handlerFor('phone').normalise('   ', make('phone'))).toBeUndefined();
  });
});

describe('T-URL-001: web address', () => {
  it.each(['https://example.org/a?b=1', 'http://example.org', 'HTTPS://Example.org:8080/x#y', 'https://sub.example.co.uk/p/q.html', 'https://example.org/<script>'])('%j is accepted and stored unchanged', (typed) => {
    expect(check(make('url'), typed)).toEqual({ ok: true, value: typed });
  });

  it.each(['javascript:alert(1)', 'JavaScript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'https://', 'http://', 'ftp://example.org', 'example.org', 'https://localhost', 'https://exa mple.org', 'https://user@example.org', 'https:///example.org', 'https://example.org\u0000', 'https://.example.org', 'https://example..org'])('%j is refused', (typed) => {
    const r = check(make('url'), typed);
    expect(r.ok, typed).toBe(false);
  });

  it('the message does not name an email', () => {
    expect(check(make('url'), 'nope').message).toMatch(/web address/i);
  });

  it('a web address is text: the render is the text itself', () => {
    expect(handlerFor('url').render('https://example.org', make('url'))).toBe('https://example.org');
  });
});

describe('T-NUM-001: number', () => {
  const q = make('number', { unit: 'SGD', min: '0', max: '1000', decimals: 2 });
  it.each(['12.50', '0', '1000', '1000.00', '999.99', '7'])('%j is accepted', (typed) => {
    expect(check(q, typed)).toEqual({ ok: true, value: typed });
  });
  it.each([
    ['1e5', /digits/i],
    ['abc', /digits/i],
    ['12,5', /digits/i],
    ['.5', /digits/i],
    ['5.', /digits/i],
    ['- 5', /digits/i],
    ['-1', /at least 0/i],
    ['1000.01', /at most 1000/i],
    ['1.234', /2 decimals/i],
    ['Infinity', /digits/i],
    ['0x10', /digits/i],
  ])('%j is refused', (typed, message) => {
    const r = check(q, typed);
    expect(r.ok).toBe(false);
    expect(r.message).toMatch(message);
  });

  it('with no limits a number is any plain decimal, up to 10 decimals', () => {
    const open = make('number');
    expect(check(open, '-0.5').ok).toBe(true);
    expect(check(open, '1.1234567890').ok).toBe(true);
    expect(check(open, '1.12345678901').ok).toBe(false);
  });

  it('with 0 decimals only whole numbers pass', () => {
    const whole = make('number', { decimals: 0 });
    expect(check(whole, '12').ok).toBe(true);
    expect(check(whole, '12.0').ok).toBe(false);
  });

  it('the decimal helper is exact', () => {
    expect(isDecimalText('-12.50')).toBe(true);
    expect(isDecimalText('1e5')).toBe(false);
    expect(decimalPlaces('12.50')).toBe(2);
    expect(decimalPlaces('12')).toBe(0);
    expect(compareDecimal('0.1', '0.10')).toBe(0);
    expect(compareDecimal('-1', '0')).toBeLessThan(0);
    expect(compareDecimal('10', '9.99')).toBeGreaterThan(0);
    expect(compareDecimal('-10', '-9')).toBeLessThan(0);
    expect(compareDecimal('12345678901234567890.1', '12345678901234567890.2')).toBeLessThan(0);
    expect(compareDecimal('-0', '0')).toBe(0);
  });
});

describe('T-NUM-002: comma or dot as the language writes it', () => {
  it.each([
    ['de', '12,5', '12.5'],
    ['en', '12.5', '12.5'],
    ['en', '-3.25', '-3.25'],
    ['de', '-3,25', '-3.25'],
    ['en', '1,234.5', '1234.5'],
    ['de', '1.234,5', '1234.5'],
    ['en', '1,234,567', '1234567'],
    ['en', '12,5', '12.5'],
    ['de', '1,234', '1.234'],
    ['en', '1.234', '1.234'],
    ['en', '0,123', '0.123'],
    ['en', '+5', '5'],
    ['fr', '1 234,5', '1234.5'],
    ['en', '  42  ', '42'],
  ])('%s reads %j as %j', (locale, typed, text) => {
    expect(readNumber(typed, locale)).toEqual({ kind: 'ok', text });
  });

  it.each([
    ['en', '1,234', ['1234', '1.234']],
    ['de', '1.234', ['1234', '1.234']],
    ['en', '12,345', ['12345', '12.345']],
  ])('%s asks about %j', (locale, typed, choices) => {
    expect(readNumber(typed, locale)).toEqual({ kind: 'ask', choices });
  });

  it.each(['abc', '1e5', '', '1,2,3', '1..2', '1.2.3,4', '--1', '.5', '5.', '1 2', '0x1', 'NaN', '1,23,456', '12,34.5,6'])('%j is not a number', (typed) => {
    expect(readNumber(typed, 'en').kind).toBe('bad');
  });

  it('an unknown language falls back to the dot', () => {
    expect(readNumber('2.5', 'zz-invalid-locale!!')).toEqual({ kind: 'ok', text: '2.5' });
  });
});

describe('T-YNO-001: yes/no', () => {
  it.each(['yes', 'no'])('%j is accepted', (v) => expect(check(make('yesNo'), v)).toEqual({ ok: true, value: v }));
  it.each(['maybe', 'true', 'Yes', 'YES', 'y', '1', ' yes x'])('%j is refused', (v) => expect(check(make('yesNo'), v).ok).toBe(false));
  it('renders Yes and No', () => {
    expect(handlerFor('yesNo').render('yes', make('yesNo'))).toBe('Yes');
    expect(handlerFor('yesNo').render('no', make('yesNo'))).toBe('No');
  });
});

describe('T-DRP-001: dropdown', () => {
  it('takes the value of an option and nothing else', () => {
    expect(check(make('dropdown'), 'option_2')).toEqual({ ok: true, value: 'option_2' });
    expect(check(make('dropdown'), 'option_9').ok).toBe(false);
    expect(check(make('dropdown'), 'City 2').ok).toBe(false);
    expect(check(make('dropdown'), '__proto__').ok).toBe(false);
    expect(handlerFor('dropdown').hasOptions).toBe(true);
  });
  it('renders the label', () => {
    expect(handlerFor('dropdown').render('option_3', make('dropdown'))).toBe('City 3');
  });
});

describe('T-RAT-001: rating', () => {
  it.each([
    [5, '1', true],
    [5, '5', true],
    [5, '6', false],
    [3, '0', false],
    [3, '4', false],
    [10, '10', true],
    [5, '05', false],
    [5, '2.5', false],
    [5, 'five', false],
    [5, '-1', false],
  ])('with %i stars %j is %s', (stars, value, good) => {
    expect(check(make('rating', { stars }), value).ok).toBe(good);
  });

  it('five stars are the default', () => {
    expect(check(make('rating'), '5').ok).toBe(true);
    expect(check(make('rating'), '6').ok).toBe(false);
  });

  it('renders "4 of 5 stars"', () => {
    expect(handlerFor('rating').render('4', make('rating'))).toBe('4 of 5 stars');
    expect(handlerFor('rating').render('1', make('rating', { stars: 3 }))).toBe('1 of 3 stars');
  });
});

describe('T-AGR-001: "I agree"', () => {
  it('true is the only answer', () => {
    expect(check(make('agree'), 'true')).toEqual({ ok: true, value: 'true' });
    for (const bad of ['false', 'yes', '1', 'True', 'on']) expect(check(make('agree'), bad).ok, bad).toBe(false);
  });

  it('an empty value is not an answer, and a required box must be ticked', () => {
    expect(handlerFor('agree').normalise('', make('agree'))).toBeUndefined();
    expect(check(make('agree', { required: false }), '').ok).toBe(true);
    const required = make('agree', { required: true });
    const published = publishForm(withQuestions(emptyForm(), required), '2027-01-01T00:00:00.000Z');
    if (!published.ok) throw new Error('cannot publish');
    const result = validateAnswer(published.value.version, {});
    expect(result.ok).toBe(false);
    expect(!result.ok && result.problems[0]?.message).toMatch(/tick/i);
  });

  it('the wrong value says to tick the box', () => {
    expect(check(make('agree'), 'false').message).toMatch(/tick/i);
  });
});
