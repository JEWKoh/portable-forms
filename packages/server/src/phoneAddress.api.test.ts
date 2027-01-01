import { describe, expect, it } from 'vitest';
import type { Question } from '@portable-forms/core';
import { call, createForm, formBody, makeApp, publish, question } from './testing/app.js';

interface Problem {
  code: string;
  status: number;
  problems?: { path: string; rule: string; message?: string }[];
}

const FORM = 'form-aaaa-0001';
const id = (n: number): string => `answer-${String(n).padStart(8, '0')}`;

const QUESTIONS: Question[] = [
  question('q-aaaa-0001', { type: 'phone', dataName: 'mobile', country: 'MY' }),
  question('q-aaaa-0002', { type: 'address', dataName: 'home', required: true }),
  question('q-aaaa-0003', { type: 'address', dataName: 'abroad', country: 'GB' }),
];

const HOME = { lines: '12 Example Road', postalCode: '123 456' };
const ABROAD = { country: 'GB', lines: '1 Example Lane, Sampleton', postalCode: 'AB1 2CD' };
const GOOD = { mobile: '+60 12-345 6789', home: HOME, abroad: ABROAD };

async function ready(): Promise<Awaited<ReturnType<typeof makeApp>>> {
  const t = await makeApp();
  const created = await createForm(t.app, formBody(FORM, QUESTIONS));
  await publish(t.app, FORM, created.revision);
  return t;
}

type T = Awaited<ReturnType<typeof makeApp>>;
const send = (t: T, values: unknown, n = 1) => call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { raw: JSON.stringify({ id: id(n), version: 1, values }) });
const stored = async (t: T): Promise<number> => (await t.store.list('answers', { limit: 100 })).items.length;

describe('T-PHC-001 T-ADR-001: the phone and the address on the server', () => {
  it('a good answer is stored in international form and as an object with fixed names', async () => {
    const t = await ready();
    expect((await send(t, GOOD)).status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    const item = list.as<{ items: { values: unknown; labels: Record<string, { answer: string }> }[] }>().items[0];
    expect(item?.values).toEqual({ mobile: '+60123456789', home: { country: 'SG', lines: '12 Example Road', postalCode: '123456' }, abroad: ABROAD });
    expect(item?.labels['home']?.answer).toBe('12 Example Road\n123456\nSingapore');
    expect(item?.labels['mobile']?.answer).toBe('+60123456789');
  });

  it.each([
    ['mobile', '81234567'],
    ['mobile', '+658123456'],
    ['mobile', '+999123456789'],
    ['mobile', '+1234567890123456'],
    ['mobile', '555-CALL-NOW'],
    ['home', { lines: '12 Example Road' }],
    ['home', { lines: '12 Example Road', postalCode: '12345' }],
    ['home', { postalCode: '123456' }],
    ['abroad', { country: 'XX', lines: 'x' }],
    // Another country than the start country (GB) alone needs the address. GB alone is no answer (see below).
    ['abroad', { country: 'US' }],
  ])('%s %j is refused with E_VALIDATION, and nothing is stored', async (name, value) => {
    const t = await ready();
    const r = await send(t, { ...GOOD, [name]: value });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_VALIDATION');
    expect(await stored(t)).toBe(0);
  });

  it('each part is named in the problem of an address, the rule is the part', async () => {
    const t = await ready();
    const r = await send(t, { ...GOOD, home: { unit: '#1' } });
    const problems = r.as<Problem>().problems ?? [];
    expect(problems.map((p) => [p.path, p.rule])).toEqual(expect.arrayContaining([['q-aaaa-0002', 'lines'], ['q-aaaa-0002', 'postalCode']]));
  });

  it('a required address that is missing is refused, a not required one may be missing', async () => {
    const t = await ready();
    expect((await send(t, { mobile: GOOD.mobile, abroad: ABROAD })).status).toBe(422);
    expect((await send(t, { home: HOME }, 2)).status).toBe(201);
    expect((await send(t, { home: HOME, abroad: {} }, 3)).status).toBe(201);
  });

  it('only the start country of the question is no answer: a required address refuses it, and a not required one stores nothing', async () => {
    const t = await ready();
    expect((await send(t, { mobile: GOOD.mobile, home: { country: 'SG' } })).status).toBe(422);
    expect((await send(t, { home: HOME, abroad: { country: 'GB' } }, 2)).status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    expect(list.as<{ items: { values: Record<string, unknown> }[] }>().items[0]?.values).not.toHaveProperty('abroad');
    expect((await send(t, { home: HOME, abroad: { country: 'SG' } }, 3)).status).toBe(422);
  });

  it('the country of the answer decides the parts: an address of another country needs no postal code and drops the unit and the building', async () => {
    const t = await ready();
    const malaysia = { country: 'MY', lines: '1 Example Lane\nSampletown', unit: '#03-45', building: 'Sample Court' };
    expect((await send(t, { home: malaysia, abroad: { ...ABROAD, unit: '#1', building: 'B' } })).status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    expect(list.as<{ items: { values: Record<string, unknown> }[] }>().items[0]?.values).toMatchObject({ home: { country: 'MY', lines: '1 Example Lane\nSampletown' }, abroad: ABROAD });
    const values = list.as<{ items: { values: Record<string, Record<string, unknown>> }[] }>().items[0]?.values;
    for (const name of ['home', 'abroad']) {
      expect(values?.[name], name).not.toHaveProperty('unit');
      expect(values?.[name], name).not.toHaveProperty('building');
    }
  });

  it('a question with the start country GB takes an address without a country in the start country', async () => {
    const t = await ready();
    expect((await send(t, { home: HOME, abroad: { lines: '1 Example Lane' } })).status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    expect(list.as<{ items: { values: Record<string, unknown> }[] }>().items[0]?.values).toMatchObject({ abroad: { country: 'GB', lines: '1 Example Lane' } });
  });

  it('the page and the server give the same answer: the international form the page makes is accepted', async () => {
    const t = await ready();
    expect((await send(t, { ...GOOD, mobile: '+60123456789012' })).status).toBe(422);
    expect((await send(t, { ...GOOD, mobile: '+60123456789' }, 2)).status).toBe(201);
  });

  it('the published schema has the pattern of the phone and two shapes of the address with fixed names', async () => {
    const t = await ready();
    const r = await call(t.app, 'GET', `/api/public/forms/${FORM}`);
    type Shape = { additionalProperties?: boolean; required?: string[]; properties?: Record<string, unknown> };
    const schema = r.as<{ answerSchema: { properties: Record<string, { pattern?: string; oneOf?: Shape[] }> } }>().answerSchema;
    expect(schema.properties['mobile']?.pattern).toBe('^\\+[0-9]{7,15}$');
    const shapes = schema.properties['home']?.oneOf ?? [];
    expect(shapes).toHaveLength(2);
    expect(shapes.every((shape) => shape.additionalProperties === false)).toBe(true);
    expect(shapes.map((shape) => Object.keys(shape.properties ?? {}).sort())).toEqual(expect.arrayContaining([['building', 'country', 'lines', 'postalCode', 'unit'], ['country', 'lines', 'postalCode']]));
    expect(schema.properties['abroad']?.oneOf).toHaveLength(2);
  });

  it('a form with a start country or a kind on the wrong type is refused', async () => {
    const t = await makeApp();
    const a = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [question('q-aaaa-0001', { type: 'shortText', country: 'SG' })]) });
    expect(a.status).toBe(422);
    const b = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [question('q-aaaa-0001', { type: 'phone', addressKind: 'sg' })]) });
    expect(b.status).toBe(422);
    const c = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [question('q-aaaa-0001', { type: 'phone', country: 'XX' })]) });
    expect(c.status).toBe(422);
    const d = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [question('q-aaaa-0001', { type: 'address', addressKind: 'any' }), question('q-aaaa-0002', { type: 'phone', country: 'GB' })]) });
    expect(d.status).toBe(201);
    const e = await call(t.app, 'POST', '/api/forms', { body: formBody('form-aaaa-0002', [question('q-aaaa-0001', { type: 'address', country: 'MY' })]) });
    expect(e.status).toBe(201);
    const f = await call(t.app, 'POST', '/api/forms', { body: formBody('form-aaaa-0003', [question('q-aaaa-0001', { type: 'address', country: 'XX' })]) });
    expect(f.status).toBe(422);
  });

  it('an answer with every part at its most is smaller than the body limit and is accepted', async () => {
    const t = await ready();
    const home = { lines: 'x'.repeat(200), unit: 'x'.repeat(20), building: 'x'.repeat(100), postalCode: '123456' };
    const abroad = { country: 'GB', lines: Array.from({ length: 5 }, () => 'x'.repeat(99)).join('\n'), postalCode: 'x'.repeat(20) };
    expect((await send(t, { home, abroad })).status).toBe(201);
  });
});

describe('T-SEC-010 T-SEC-011: hostile and wrong answers to the phone and the address', () => {
  const refused = (status: number): boolean => status >= 400 && status < 500;

  it('an object, a list, a number, a boolean or null in the place of a text or an object is refused, and nothing is stored', async () => {
    const t = await ready();
    let n = 1;
    for (const name of ['mobile', 'home', 'abroad']) {
      const bads: unknown[] = [{ $gt: '' }, { $ne: null }, [{ $gt: '' }], ['a'], [], 1, 1.5, true, null, 'text'];
      for (const value of bads) {
        if (name !== 'mobile' && value === 'text') {
          const r = await send(t, { ...GOOD, [name]: value }, n++);
          expect(r.status, `${name} ${JSON.stringify(value)}`).toSatisfy(refused);
          continue;
        }
        const r = await send(t, { ...GOOD, [name]: value }, n++);
        expect(r.status, `${name} ${JSON.stringify(value)}`).toSatisfy(refused);
        expect(r.status, `${name} ${JSON.stringify(value)}`).not.toBe(500);
      }
    }
    expect(await stored(t)).toBe(0);
  });

  it('a part that is a number, an object, a list or null is refused', async () => {
    const t = await ready();
    let n = 1;
    for (const part of ['country', 'lines', 'unit', 'building', 'postalCode']) {
      for (const value of [1, true, null, { $gt: '' }, ['a'], []]) {
        for (const name of ['home', 'abroad']) {
          const r = await send(t, { ...GOOD, [name]: { ...(name === 'home' ? HOME : ABROAD), [part]: value } }, n++);
          expect(r.status, `${name}.${part} ${JSON.stringify(value)}`).toSatisfy(refused);
        }
      }
    }
    expect(await stored(t)).toBe(0);
  });

  it('a name that is no part is refused', async () => {
    const t = await ready();
    let n = 1;
    for (const key of ['$where', '__proto__', 'constructor', 'city', 'lines.$gt', 'Lines']) {
      for (const name of ['home', 'abroad']) {
        const base = JSON.stringify(name === 'home' ? HOME : ABROAD).slice(0, -1);
        const raw = `{"id":"${id(n++)}","version":1,"values":{"${name}":${base},"${key}":"x"}}`;
        const r = await call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { raw });
        expect(r.status, `${name} ${key}`).toSatisfy(refused);
      }
    }
    expect(await stored(t)).toBe(0);
  });

  it('an address object sent to the phone is refused, and a text sent to an address', async () => {
    const t = await ready();
    expect((await send(t, { ...GOOD, mobile: HOME })).status).toSatisfy(refused);
    expect((await send(t, { ...GOOD, home: '12 Example Road' }, 2)).status).toSatisfy(refused);
    expect(await stored(t)).toBe(0);
  });

  it('a text over the most of each part is refused with E_VALIDATION, and code-like text within the most is stored letter by letter', async () => {
    const t = await ready();
    const over: [string, Record<string, unknown>][] = [
      ['home', { ...HOME, lines: 'x'.repeat(201) }],
      ['home', { ...HOME, unit: 'x'.repeat(21) }],
      ['home', { ...HOME, building: 'x'.repeat(101) }],
      ['home', { ...HOME, postalCode: '1234567' }],
      ['home', { ...HOME, country: 'SGP' }],
      ['abroad', { ...ABROAD, lines: 'x'.repeat(501) }],
      ['abroad', { ...ABROAD, lines: '1\n2\n3\n4\n5\n6' }],
      ['abroad', { ...ABROAD, postalCode: 'x'.repeat(21) }],
      ['abroad', { ...ABROAD, country: 'GBR' }],
      ['abroad', { ...ABROAD, country: '$where' }],
    ];
    let n = 1;
    for (const [name, value] of over) {
      const r = await send(t, { ...GOOD, [name]: value }, n++);
      expect(r.status, `${name} ${JSON.stringify(value).slice(0, 40)}`).toBe(422);
    }
    expect(await stored(t)).toBe(0);
    const hostile = { home: { lines: '<script>alert(1)</script>', unit: '{"$gt":""}', building: 'javascript:alert(1)', postalCode: '123456' }, abroad: { ...ABROAD, postalCode: '=HYPERLINK(1)', lines: "Robert'); DROP TABLE pf_answers;--" } };
    expect((await send(t, hostile, n)).status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    expect(list.as<{ items: { values: Record<string, unknown> }[] }>().items[0]?.values).toMatchObject({ home: { ...hostile.home, country: 'SG' }, abroad: hostile.abroad });
  });

  it('NUL and a lone surrogate in every part are refused with E_BAD_REQUEST', async () => {
    const t = await ready();
    let n = 1;
    for (const part of ['lines', 'unit', 'building', 'postalCode', 'country']) {
      for (const bad of ['\\u0000', '\\ud800', 'x\\u0000y']) {
        const raw = `{"id":"${id(n++)}","version":1,"values":{"home":{"lines":"a","postalCode":"123456","${part}":"${bad}"}}}`;
        const r = await call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { raw });
        expect(r.status, `${part} ${bad}`).toBe(400);
        expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
      }
    }
    const raw = `{"id":"${id(n)}","version":1,"values":{"mobile":"+60\\u0000123"}}`;
    expect((await call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { raw })).status).toBe(400);
    expect(await stored(t)).toBe(0);
  });

  it('a phone with markup or code is refused with a sentence', async () => {
    const t = await ready();
    let n = 1;
    for (const text of ['<script>alert(1)</script>', 'javascript:alert(1)', '{"$gt":""}', '__proto__', "Robert'); DROP TABLE pf_answers;--", '+'.repeat(500), '1'.repeat(5000)]) {
      const r = await send(t, { ...GOOD, mobile: text }, n++);
      expect(r.status, text.slice(0, 20)).toBe(422);
    }
    expect(await stored(t)).toBe(0);
  });
});
