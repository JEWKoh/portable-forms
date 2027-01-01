import { Validator } from '@cfworker/json-schema';
import { describe, expect, it } from 'vitest';
import { validateAnswer } from '../answer.js';
import type { Question } from '../format/types.js';
import { publishForm } from '../publish.js';
import { emptyForm, question, withQuestions } from '../testing/fixtures.js';
import { addressKindOf, addressProblems, handlerFor } from './index.js';

const SG = { lines: '12 Example Road', postalCode: '123456' };
const ANY = { country: 'GB', lines: '1 Example Lane, Sampleton', postalCode: 'AB1 2CD' };

function make(kind: 'sg' | 'any' | undefined, required = true): Question {
  return question('q-000001', { type: 'address', dataName: 'home', required, ...(kind === undefined ? {} : { addressKind: kind }) });
}

function run(q: Question, value: unknown): { ok: boolean; value?: unknown; problems: { path: string; rule: string; message: string }[] } {
  const published = publishForm(withQuestions(emptyForm(), q), '2027-01-01T00:00:00.000Z');
  if (!published.ok) throw new Error(`cannot publish: ${JSON.stringify(published.problems)}`);
  const r = validateAnswer(published.value.version, { home: value });
  return r.ok ? { ok: true, value: r.value['home'], problems: [] } : { ok: false, problems: r.problems };
}

/** The JSON Schema alone, on the value after the handler tidied it. */
function schemaSays(q: Question, value: unknown): boolean {
  const h = handlerFor('address');
  const tidy = h.isShape(value) ? h.normalise(value, q) : value;
  if (tidy === undefined) return true;
  return new Validator({ type: 'object', properties: { home: h.schema(q) } }, '2020-12', false).validate({ home: tidy }).valid;
}

describe('T-ADR-001: the Singapore address', () => {
  it('the kind is Singapore when the question has none', () => {
    expect(addressKindOf(make(undefined))).toBe('sg');
    expect(addressKindOf(make('any'))).toBe('any');
  });

  it.each([
    [{ ...SG, unit: '#03-45', building: 'Sample Court' }, { country: 'SG', lines: '12 Example Road', unit: '#03-45', building: 'Sample Court', postalCode: '123456' }],
    [SG, { country: 'SG', ...SG }],
    [{ ...SG, postalCode: '123 456' }, { country: 'SG', ...SG }],
    [{ ...SG, postalCode: ' 12 34 56 ' }, { country: 'SG', ...SG }],
    [{ ...SG, unit: '   ', building: '' }, { country: 'SG', ...SG }],
    [{ ...SG, country: 'SG' }, { country: 'SG', ...SG }],
    [{ lines: '  12 Example Road  ', postalCode: '123456' }, { country: 'SG', ...SG }],
  ])('%j is stored as %j, empty parts left out', (given, stored) => {
    expect(run(make('sg'), given)).toMatchObject({ ok: true, value: stored });
  });

  it.each([
    [{ postalCode: '123456' }, 'lines', 'Enter the block or house number and street.'],
    [{ lines: '12 Example Road' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, postalCode: '12345' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, postalCode: '1234567' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, postalCode: '12A456' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, postalCode: '١٢٣٤٥٦' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, country: 'MY' }, 'country', 'A Singapore address has the country Singapore.'],
    [{ ...SG, lines: 'x'.repeat(201) }, 'lines', 'Use at most 200 characters.'],
    [{ ...SG, unit: 'x'.repeat(21) }, 'unit', 'Use at most 20 characters.'],
    [{ ...SG, building: 'x'.repeat(101) }, 'building', 'Use at most 100 characters.'],
    [{ ...SG, city: 'Sampleton' }, 'city', 'This part does not exist.'],
    [{ ...SG, $where: '1' }, '$where', 'This part does not exist.'],
  ])('%j is refused, with the part %s named: %s', (given, part, message) => {
    const r = run(make('sg'), given);
    expect(r.ok).toBe(false);
    expect(r.problems).toContainEqual({ path: 'q-000001', rule: part, message });
  });

  it('every part missing gives one problem for each part that is not optional, and none for the optional ones', () => {
    const parts = addressProblems({ lines: '', unit: '', building: '', postalCode: '' }, make('sg'));
    expect(parts).toEqual([
      { part: 'lines', message: 'Enter the block or house number and street.' },
      { part: 'postalCode', message: 'Enter a postal code of 6 digits, like 238801.' },
    ]);
  });

  it('the same hostile text is stored unchanged inside the most', () => {
    const r = run(make('sg'), { ...SG, lines: '<script>alert(1)</script>', unit: '{"$gt":""}', building: 'javascript:alert(1)' });
    expect(r).toMatchObject({ ok: true, value: { lines: '<script>alert(1)</script>', unit: '{"$gt":""}', building: 'javascript:alert(1)' } });
  });
});

describe('T-ADR-001: the any-country address', () => {
  it('is accepted with and without the postal code, and with two lines', () => {
    expect(run(make('any'), ANY)).toMatchObject({ ok: true, value: ANY });
    expect(run(make('any'), { country: 'GB', lines: '1 Example Lane' })).toMatchObject({ ok: true, value: { country: 'GB', lines: '1 Example Lane' } });
    expect(run(make('any'), { country: 'US', lines: '1 Example Street\r\nSampletown', postalCode: '12345' })).toMatchObject({ ok: true, value: { country: 'US', lines: '1 Example Street\nSampletown', postalCode: '12345' } });
  });

  it.each([
    [{ lines: '1 Example Lane' }, 'country', 'Choose a country.'],
    [{ ...ANY, country: 'XX' }, 'country', 'Choose a country from the list.'],
    [{ ...ANY, country: 'GBR' }, 'country', 'Choose a country from the list.'],
    [{ ...ANY, country: 'gb' }, 'country', 'Choose a country from the list.'],
    [{ country: 'GB' }, 'lines', 'Enter the address.'],
    [{ ...ANY, lines: '1\n2\n3\n4\n5\n6' }, 'lines', 'Use at most 5 lines.'],
    [{ ...ANY, lines: 'x'.repeat(501) }, 'lines', 'Use at most 500 characters.'],
    [{ ...ANY, postalCode: 'x'.repeat(21) }, 'postalCode', 'Use at most 20 characters.'],
    [{ ...ANY, unit: '#1' }, 'unit', 'This part does not exist.'],
    [{ ...ANY, building: 'Court' }, 'building', 'This part does not exist.'],
  ])('%j is refused, with the part %s named: %s', (given, part, message) => {
    const r = run(make('any'), given);
    expect(r.ok).toBe(false);
    expect(r.problems).toContainEqual({ path: 'q-000001', rule: part, message });
  });

  it('five lines are accepted and the postal code keeps its space', () => {
    expect(run(make('any'), { ...ANY, lines: '1\n2\n3\n4\n5' }).ok).toBe(true);
    expect(run(make('any'), ANY)).toMatchObject({ value: { postalCode: 'AB1 2CD' } });
  });

  it('a hostile postal code within the most is stored unchanged', () => {
    expect(run(make('any'), { ...ANY, postalCode: '=HYPERLINK(1)' })).toMatchObject({ ok: true, value: { postalCode: '=HYPERLINK(1)' } });
  });

  it('every part missing gives the country and the address', () => {
    expect(addressProblems({}, make('any')).map((p) => p.part)).toEqual(['country', 'lines']);
  });
});

describe('T-ADR-001: required against not required', () => {
  it('a required question with nothing is refused, a not required one stores no answer', () => {
    expect(run(make('sg', true), {}).ok).toBe(false);
    expect(run(make('sg', true), { lines: ' ', postalCode: '' }).ok).toBe(false);
    expect(run(make('sg', false), {})).toEqual({ ok: true, problems: [] });
    expect(run(make('sg', false), { lines: '', unit: ' ' })).toEqual({ ok: true, problems: [] });
  });

  it('a question that is not required takes all parts or none: a part alone is refused', () => {
    expect(run(make('sg', false), SG).ok).toBe(true);
    expect(run(make('sg', false), { lines: '12 Example Road' }).ok).toBe(false);
    expect(run(make('sg', false), { unit: '#03-45' }).problems.map((p) => p.rule).sort()).toEqual(['lines', 'postalCode']);
    expect(run(make('any', false), { country: 'GB' }).problems.map((p) => p.rule)).toEqual(['lines']);
  });

  it('the answer of an address that is not given is not stored', () => {
    expect(handlerFor('address').normalise({}, make('sg'))).toBeUndefined();
    expect(handlerFor('address').normalise({ lines: ' ' }, make('sg'))).toBeUndefined();
  });
});

describe('T-SEC-011: the shape of an address', () => {
  const h = handlerFor('address');

  it.each([['a text', 'x'], ['a list', ['a']], ['an empty list', []], ['a number', 5], ['true', true], ['null', null], ['undefined', undefined], ['a part that is a number', { lines: 1 }], ['a part that is an object', { lines: { $gt: '' } }], ['a part that is a list', { lines: ['a'] }], ['a part that is null', { lines: null }]])('%s is not a shape', (_name, value) => {
    expect(h.isShape(value)).toBe(false);
    expect(run(make('sg'), value).ok).toBe(false);
  });

  it('an object of text is a shape and a name that is not a part is refused by the rules', () => {
    expect(h.isShape({})).toBe(true);
    expect(h.isShape({ lines: 'x', $where: 'y' })).toBe(true);
    for (const name of ['$where', '__proto__', 'constructor', 'toString', 'city']) {
      const value = JSON.parse(`{"lines":"12 Example Road","postalCode":"123456","${name}":"x"}`) as unknown;
      const r = run(make('sg'), value);
      expect(r.ok, name).toBe(false);
      expect(r.problems.map((p) => p.rule), name).toContain(name);
    }
  });

  it('an object with many names is not a shape', () => {
    expect(h.isShape(Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`k${i}`, 'x'])))).toBe(false);
  });

  it('an address is refused by a question that holds a text, and a text by an address', () => {
    const shortText = question('q-000001', { type: 'shortText', dataName: 'home' });
    const published = publishForm(withQuestions(emptyForm(), shortText), '2027-01-01T00:00:00.000Z');
    if (!published.ok) throw new Error('cannot publish');
    expect(validateAnswer(published.value.version, { home: SG }).ok).toBe(false);
    expect(run(make('sg'), 'home').ok).toBe(false);
  });
});

describe('T-INP-001: the JSON Schema says the same as the answer check', () => {
  const table: [Question, unknown][] = [
    [make('sg'), SG],
    [make('sg'), { ...SG, unit: '#03-45', building: 'Sample Court' }],
    [make('sg'), { ...SG, postalCode: '123 456' }],
    [make('sg'), { ...SG, postalCode: '12345' }],
    [make('sg'), { postalCode: '123456' }],
    [make('sg'), { ...SG, lines: 'x'.repeat(201) }],
    [make('sg'), { ...SG, city: 'x' }],
    [make('sg'), { ...SG, country: 'MY' }],
    [make('any'), ANY],
    [make('any'), { country: 'GB', lines: '1 Example Lane' }],
    [make('any'), { lines: '1 Example Lane' }],
    [make('any'), { ...ANY, country: 'XX' }],
    [make('any'), { ...ANY, lines: '1\n2\n3\n4\n5\n6' }],
    [make('any'), { ...ANY, lines: 'x'.repeat(501) }],
    [make('any'), { ...ANY, postalCode: 'x'.repeat(21) }],
    [make('any'), { ...ANY, unit: 'x' }],
  ];
  it.each(table.map((row, i) => [i, ...row] as const))('%i: %j %j', (_i, q, value) => {
    expect(schemaSays(q, value)).toBe(run(q, value).ok);
  });

  it('the schema has fixed names, additionalProperties false and the most of each part', () => {
    const schema = handlerFor('address').schema(make('sg')) as { type: string; additionalProperties: boolean; required: string[]; properties: Record<string, { maxLength?: number; pattern?: string }> };
    expect(schema.type).toBe('object');
    expect(schema.additionalProperties).toBe(false);
    expect(Object.keys(schema.properties).sort()).toEqual(['building', 'country', 'lines', 'postalCode', 'unit']);
    expect(schema.required).toEqual(['lines', 'postalCode']);
    expect(schema.properties['lines']?.maxLength).toBe(200);
    expect(schema.properties['unit']?.maxLength).toBe(20);
    expect(schema.properties['building']?.maxLength).toBe(100);
    expect(schema.properties['postalCode']?.pattern).toBe('^[0-9]{6}$');
    const any = handlerFor('address').schema(make('any')) as { required: string[]; properties: Record<string, { maxLength?: number }> };
    expect(any.required).toEqual(['country', 'lines']);
    expect(any.properties['lines']?.maxLength).toBe(500);
    expect(any.properties['postalCode']?.maxLength).toBe(20);
  });
});

describe('T-ADR-003: text for people, and the address is never called verified', () => {
  it('shows the parts one to a line, with the country name last', () => {
    const q = make('sg');
    expect(handlerFor('address').render({ country: 'SG', lines: '12 Example Road', unit: '#03-45', building: 'Sample Court', postalCode: '123456' }, q)).toBe('12 Example Road\n#03-45\nSample Court\n123456\nSingapore');
    expect(handlerFor('address').render(ANY, make('any'))).toBe('1 Example Lane, Sampleton\nAB1 2CD\nUnited Kingdom');
  });

  it('offers no condition rule but "given"', () => {
    expect(handlerFor('address').hasOptions).toBe(false);
    expect(handlerFor('address').oneOfSchema(make('sg'), ['x'])).toBeUndefined();
  });
});

describe('T-SEC-011: a name that is no part is refused even when its text is empty', () => {
  it('{"$gt":""} is refused and is not taken for an empty answer', () => {
    const r = run(make('sg', false), JSON.parse('{"$gt":""}') as unknown);
    expect(r.ok).toBe(false);
    expect(r.problems.map((p) => p.rule)).toContain('$gt');
  });
});
