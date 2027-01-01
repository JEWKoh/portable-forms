import { Validator } from '@cfworker/json-schema';
import { describe, expect, it } from 'vitest';
import { validateAnswer } from '../answer.js';
import type { Question } from '../format/types.js';
import { publishForm } from '../publish.js';
import { emptyForm, question, withQuestions } from '../testing/fixtures.js';
import { addressProblems, handlerFor } from './index.js';

const SG = { lines: '12 Example Road', postalCode: '123456' };
const ANY = { country: 'GB', lines: '1 Example Lane, Sampleton', postalCode: 'AB1 2CD' };

/** An address question. `start` is the start country of the question, Singapore when missing (D-52). */
function make(start?: string, required = true): Question {
  return question('q-000001', { type: 'address', dataName: 'home', required, ...(start === undefined ? {} : { country: start }) });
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
  it('the country of the answer is the start country of the question, Singapore when it has none', () => {
    expect(run(make(), SG)).toMatchObject({ ok: true, value: { country: 'SG' } });
    expect(run(make('SG'), SG)).toMatchObject({ ok: true, value: { country: 'SG' } });
    expect(run(make('GB'), { lines: '1 Example Lane' })).toMatchObject({ ok: true, value: { country: 'GB', lines: '1 Example Lane' } });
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
    expect(run(make(), given)).toMatchObject({ ok: true, value: stored });
  });

  it.each([
    [{ postalCode: '123456' }, 'lines', 'Enter the block or house number and street.'],
    [{ lines: '12 Example Road' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, postalCode: '12345' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, postalCode: '1234567' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, postalCode: '12A456' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, postalCode: '١٢٣٤٥٦' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
    [{ ...SG, lines: 'x'.repeat(201) }, 'lines', 'Use at most 200 characters.'],
    [{ ...SG, unit: 'x'.repeat(21) }, 'unit', 'Use at most 20 characters.'],
    [{ ...SG, building: 'x'.repeat(101) }, 'building', 'Use at most 100 characters.'],
    [{ ...SG, city: 'Sampleton' }, 'city', 'This part does not exist.'],
    [{ ...SG, $where: '1' }, '$where', 'This part does not exist.'],
  ])('%j is refused, with the part %s named: %s', (given, part, message) => {
    const r = run(make(), given);
    expect(r.ok).toBe(false);
    expect(r.problems).toContainEqual({ path: 'q-000001', rule: part, message });
  });

  it('every part missing gives one problem for each part that is not optional, and none for the optional ones', () => {
    const parts = addressProblems({ lines: '', unit: '', building: '', postalCode: '' }, make());
    expect(parts).toEqual([
      { part: 'lines', message: 'Enter the block or house number and street.' },
      { part: 'postalCode', message: 'Enter a postal code of 6 digits, like 238801.' },
    ]);
  });

  it('the country of the answer decides the parts: the same text with the country MY is a Malaysian address', () => {
    expect(run(make(), { ...SG, country: 'MY', unit: '#03-45', building: 'Sample Court' })).toMatchObject({ ok: true, value: { country: 'MY', lines: '12 Example Road', postalCode: '123456' } });
  });

  it('the same hostile text is stored unchanged inside the most', () => {
    const r = run(make(), { ...SG, lines: '<script>alert(1)</script>', unit: '{"$gt":""}', building: 'javascript:alert(1)' });
    expect(r).toMatchObject({ ok: true, value: { lines: '<script>alert(1)</script>', unit: '{"$gt":""}', building: 'javascript:alert(1)' } });
  });
});

describe('T-ADR-001: the address of another country', () => {
  it('is accepted with and without the postal code, and with two lines', () => {
    expect(run(make('GB'), ANY)).toMatchObject({ ok: true, value: ANY });
    expect(run(make('GB'), { country: 'GB', lines: '1 Example Lane' })).toMatchObject({ ok: true, value: { country: 'GB', lines: '1 Example Lane' } });
    expect(run(make('GB'), { country: 'US', lines: '1 Example Street\r\nSampletown', postalCode: '12345' })).toMatchObject({ ok: true, value: { country: 'US', lines: '1 Example Street\nSampletown', postalCode: '12345' } });
  });

  it.each([
    [{ ...ANY, country: 'XX' }, 'country', 'Choose a country from the list.'],
    [{ ...ANY, country: 'GBR' }, 'country', 'Choose a country from the list.'],
    [{ ...ANY, country: 'gb' }, 'country', 'Choose a country from the list.'],
    // Another country than the start country (GB) alone is an answer without the address. The start country alone is no answer.
    [{ country: 'US' }, 'lines', 'Enter the address.'],
    [{ ...ANY, lines: '1\n2\n3\n4\n5\n6' }, 'lines', 'Use at most 5 lines.'],
    [{ ...ANY, lines: 'x'.repeat(501) }, 'lines', 'Use at most 500 characters.'],
    [{ ...ANY, postalCode: 'x'.repeat(21) }, 'postalCode', 'Use at most 20 characters.'],
    [{ ...ANY, city: 'Sampleton' }, 'city', 'This part does not exist.'],
    [{ ...ANY, country: 'SG', postalCode: 'AB1 2CD' }, 'postalCode', 'Enter a postal code of 6 digits, like 238801.'],
  ])('%j is refused, with the part %s named: %s', (given, part, message) => {
    const r = run(make('GB'), given);
    expect(r.ok).toBe(false);
    expect(r.problems).toContainEqual({ path: 'q-000001', rule: part, message });
  });

  it('a country missing is the start country, and a country that is given wins over it', () => {
    expect(run(make('GB'), { lines: '1 Example Lane' })).toMatchObject({ value: { country: 'GB' } });
    expect(run(make('GB'), { country: 'US', lines: '1 Example Street' })).toMatchObject({ value: { country: 'US' } });
    expect(run(make('GB'), { country: 'SG', lines: '12 Example Road', postalCode: '123 456' })).toMatchObject({ value: { country: 'SG', postalCode: '123456' } });
  });

  it('the unit and the building are dropped for another country and kept for Singapore', () => {
    expect(run(make('GB'), { ...ANY, unit: '#03-45', building: 'Sample Court' })).toEqual({ ok: true, value: ANY, problems: [] });
    expect(run(make('GB'), { ...ANY, unit: 'x'.repeat(21), building: 'x'.repeat(101) }).ok).toBe(true);
    expect(run(make('GB'), { country: 'SG', ...SG, unit: '#03-45', building: 'Sample Court' })).toMatchObject({ value: { unit: '#03-45', building: 'Sample Court' } });
    expect(handlerFor('address').normalise({ ...ANY, unit: '#1', building: 'B' }, make('SG'))).toEqual(ANY);
  });

  it('the postal code of another country keeps its spaces, and one of Singapore loses them', () => {
    expect(run(make('GB'), ANY)).toMatchObject({ value: { postalCode: 'AB1 2CD' } });
    expect(run(make('GB'), { country: 'SG', lines: '12 Example Road', postalCode: '12 34 56' })).toMatchObject({ value: { postalCode: '123456' } });
  });

  it('five lines are accepted and the postal code keeps its space', () => {
    expect(run(make('GB'), { ...ANY, lines: '1\n2\n3\n4\n5' }).ok).toBe(true);
    expect(run(make('GB'), ANY)).toMatchObject({ value: { postalCode: 'AB1 2CD' } });
  });

  it('a hostile postal code within the most is stored unchanged', () => {
    expect(run(make('GB'), { ...ANY, postalCode: '=HYPERLINK(1)' })).toMatchObject({ ok: true, value: { postalCode: '=HYPERLINK(1)' } });
  });

  it('every part missing gives the address, because the country is the start country', () => {
    expect(addressProblems({}, make('GB')).map((p) => p.part)).toEqual(['lines']);
    expect(addressProblems({ country: 'GB' }, make('GB'))).toEqual([]);
    expect(addressProblems({ country: 'US' }, make('GB'))).toEqual([{ part: 'lines', message: 'Enter the address.' }]);
  });
});

describe('T-ADR-001: only the start country typed is not answered', () => {
  it.each([[undefined, 'SG'], ['SG', 'SG'], ['GB', 'GB'], ['MY', 'MY']])('with the start country %s, {country: %s} alone is no answer', (start, country) => {
    expect(handlerFor('address').normalise({ country }, make(start))).toBeUndefined();
    expect(handlerFor('address').normalise({ country, lines: ' ', postalCode: '' }, make(start))).toBeUndefined();
    expect(run(make(start, true), { country }).ok).toBe(false);
    expect(run(make(start, false), { country })).toEqual({ ok: true, problems: [] });
  });

  it('another country than the start country alone is an answer, and it is not complete', () => {
    expect(handlerFor('address').normalise({ country: 'MY' }, make('SG'))).toEqual({ country: 'MY' });
    expect(run(make('SG', false), { country: 'MY' }).problems).toEqual([{ path: 'q-000001', rule: 'lines', message: 'Enter the address.' }]);
    expect(run(make('GB', false), { country: 'SG' }).problems.map((p) => p.rule)).toEqual(['lines', 'postalCode']);
  });

  it('the start country with a unit alone is an answer that is not complete', () => {
    expect(run(make('SG', false), { country: 'SG', unit: '#03-45' }).problems.map((p) => p.rule)).toEqual(['lines', 'postalCode']);
  });

  it('the old field addressKind of a question is ignored', () => {
    const old = question('q-000001', { type: 'address', dataName: 'home', addressKind: 'any' });
    expect(run(old, SG)).toMatchObject({ ok: true, value: { country: 'SG', ...SG } });
    expect(run(old, { lines: '1 Example Lane' }).problems.map((p) => p.rule)).toEqual(['postalCode']);
    expect(handlerFor('address').schema(old)).toEqual(handlerFor('address').schema(make()));
  });
});

describe('T-ADR-001: required against not required', () => {
  it('a required question with nothing is refused, a not required one stores no answer', () => {
    expect(run(make(undefined, true), {}).ok).toBe(false);
    expect(run(make(undefined, true), { lines: ' ', postalCode: '' }).ok).toBe(false);
    expect(run(make(undefined, false), {})).toEqual({ ok: true, problems: [] });
    expect(run(make(undefined, false), { lines: '', unit: ' ' })).toEqual({ ok: true, problems: [] });
  });

  it('a question that is not required takes all parts or none: a part alone is refused', () => {
    expect(run(make(undefined, false), SG).ok).toBe(true);
    expect(run(make(undefined, false), { lines: '12 Example Road' }).ok).toBe(false);
    expect(run(make(undefined, false), { unit: '#03-45' }).problems.map((p) => p.rule).sort()).toEqual(['lines', 'postalCode']);
    // The start country alone is no answer (see above), so another country alone is the part that is refused.
    expect(run(make('GB', false), { country: 'US' }).problems.map((p) => p.rule)).toEqual(['lines']);
    expect(run(make('GB', false), { country: 'GB' })).toEqual({ ok: true, problems: [] });
  });

  it('the answer of an address that is not given is not stored', () => {
    expect(handlerFor('address').normalise({}, make())).toBeUndefined();
    expect(handlerFor('address').normalise({ lines: ' ' }, make())).toBeUndefined();
  });
});

describe('T-SEC-011: the shape of an address', () => {
  const h = handlerFor('address');

  it.each([['a text', 'x'], ['a list', ['a']], ['an empty list', []], ['a number', 5], ['true', true], ['null', null], ['undefined', undefined], ['a part that is a number', { lines: 1 }], ['a part that is an object', { lines: { $gt: '' } }], ['a part that is a list', { lines: ['a'] }], ['a part that is null', { lines: null }]])('%s is not a shape', (_name, value) => {
    expect(h.isShape(value)).toBe(false);
    expect(run(make(), value).ok).toBe(false);
  });

  it('an object of text is a shape and a name that is not a part is refused by the rules', () => {
    expect(h.isShape({})).toBe(true);
    expect(h.isShape({ lines: 'x', $where: 'y' })).toBe(true);
    for (const name of ['$where', '__proto__', 'constructor', 'toString', 'city']) {
      const value = JSON.parse(`{"lines":"12 Example Road","postalCode":"123456","${name}":"x"}`) as unknown;
      const r = run(make(), value);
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
    expect(run(make(), 'home').ok).toBe(false);
  });
});

describe('T-INP-001: the JSON Schema says the same as the answer check', () => {
  const table: [Question, unknown][] = [
    [make(), SG],
    [make(), { ...SG, unit: '#03-45', building: 'Sample Court' }],
    [make(), { ...SG, postalCode: '123 456' }],
    [make(), { ...SG, postalCode: '12345' }],
    [make(), { postalCode: '123456' }],
    [make(), { ...SG, lines: 'x'.repeat(201) }],
    [make(), { ...SG, city: 'x' }],
    [make(), { ...SG, country: 'MY' }],
    [make('GB'), ANY],
    [make('GB'), { country: 'GB', lines: '1 Example Lane' }],
    [make('GB'), { lines: '1 Example Lane' }],
    [make('GB'), { ...ANY, country: 'XX' }],
    [make('GB'), { ...ANY, lines: '1\n2\n3\n4\n5\n6' }],
    [make('GB'), { ...ANY, lines: 'x'.repeat(501) }],
    [make('GB'), { ...ANY, postalCode: 'x'.repeat(21) }],
    [make('GB'), { ...ANY, unit: 'x' }],
    [make('GB'), { country: 'SG', lines: '12 Example Road' }],
    [make('GB'), { country: 'SG', lines: '12 Example Road', postalCode: '12 34 56', unit: '#1' }],
    [make('SG'), { country: 'MY' }],
  ];
  it.each(table.map((row, i) => [i, ...row] as const))('%i: %j %j', (_i, q, value) => {
    expect(schemaSays(q, value)).toBe(run(q, value).ok);
  });

  it('the schema has two shapes with fixed names, additionalProperties false and the most of each part', () => {
    type Shape = { type: string; additionalProperties: boolean; required: string[]; properties: Record<string, { maxLength?: number; pattern?: string; enum?: string[] }> };
    const schema = handlerFor('address').schema(make()) as { oneOf: Shape[] };
    expect(schema.oneOf).toHaveLength(2);
    const sg = schema.oneOf.find((shape) => shape.properties['unit'] !== undefined);
    const other = schema.oneOf.find((shape) => shape.properties['unit'] === undefined);
    if (sg === undefined || other === undefined) throw new Error('expected the shape of Singapore and the shape of another country');
    expect(sg.type).toBe('object');
    expect(sg.additionalProperties).toBe(false);
    expect(Object.keys(sg.properties).sort()).toEqual(['building', 'country', 'lines', 'postalCode', 'unit']);
    expect(sg.required).toEqual(['country', 'lines', 'postalCode']);
    expect(sg.properties['country']?.enum).toEqual(['SG']);
    expect(sg.properties['lines']?.maxLength).toBe(200);
    expect(sg.properties['unit']?.maxLength).toBe(20);
    expect(sg.properties['building']?.maxLength).toBe(100);
    expect(sg.properties['postalCode']?.pattern).toBe('^[0-9]{6}$');
    expect(other.additionalProperties).toBe(false);
    expect(Object.keys(other.properties).sort()).toEqual(['country', 'lines', 'postalCode']);
    expect(other.required).toEqual(['country', 'lines']);
    expect(other.properties['country']?.enum).not.toContain('SG');
    expect(other.properties['lines']?.maxLength).toBe(500);
    expect(other.properties['postalCode']?.maxLength).toBe(20);
  });

  it('the schema does not depend on the start country of the question', () => {
    expect(handlerFor('address').schema(make('GB'))).toEqual(handlerFor('address').schema(make()));
  });
});

describe('T-ADR-003: text for people, and the address is never called verified', () => {
  it('shows the parts one to a line, with the country name last', () => {
    const q = make();
    expect(handlerFor('address').render({ country: 'SG', lines: '12 Example Road', unit: '#03-45', building: 'Sample Court', postalCode: '123456' }, q)).toBe('12 Example Road\n#03-45\nSample Court\n123456\nSingapore');
    expect(handlerFor('address').render(ANY, make('GB'))).toBe('1 Example Lane, Sampleton\nAB1 2CD\nUnited Kingdom');
  });

  it('offers no condition rule but "given"', () => {
    expect(handlerFor('address').hasOptions).toBe(false);
    expect(handlerFor('address').oneOfSchema(make(), ['x'])).toBeUndefined();
  });
});

describe('T-SEC-011: a name that is no part is refused even when its text is empty', () => {
  it('{"$gt":""} is refused and is not taken for an empty answer', () => {
    const r = run(make(undefined, false), JSON.parse('{"$gt":""}') as unknown);
    expect(r.ok).toBe(false);
    expect(r.problems.map((p) => p.rule)).toContain('$gt');
  });
});
