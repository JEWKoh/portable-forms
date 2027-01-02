import { describe, expect, it } from 'vitest';
import type { Form, Question } from '@portable-forms/core';
import { call, createForm, formBody, makeApp, publish, question } from './testing/app.js';

interface Problem {
  code: string;
  status: number;
  problems?: { path: string; rule: string; message?: string }[];
}

const FORM = 'form-aaaa-0001';
const id = (n: number): string => `answer-${String(n).padStart(8, '0')}`;

const OPTIONS = ['Tea', 'Coffee', 'Water'].map((label, i) => ({ id: `opt-${i + 1}-0001`, label, value: label.toLowerCase() }));

/** One question of each of the other inputs. */
const QUESTIONS: Question[] = [
  question('q-aaaa-0001', { type: 'slider', dataName: 'slide', min: '0', max: '10', step: '2' }),
  question('q-aaaa-0002', { type: 'rangeSlider', dataName: 'span', min: '0', max: '100', step: '5' }),
  question('q-aaaa-0003', { type: 'date', dataName: 'day', earliest: '2024-01-01', latest: '2024-12-31' }),
  question('q-aaaa-0004', { type: 'dateRange', dataName: 'stay' }),
  question('q-aaaa-0005', { type: 'time', dataName: 'at', earliest: '09:00', latest: '17:00' }),
  question('q-aaaa-0006', { type: 'datetime', dataName: 'when' }),
  question('q-aaaa-0007', { type: 'ranking', dataName: 'order', options: OPTIONS }),
];

const GOOD = {
  slide: '4',
  span: ['10', '40'],
  day: '2024-02-29',
  stay: ['2024-03-01', '2024-03-05'],
  at: '09:30',
  when: '2024-02-29T10:30+08:00',
  order: ['water', 'tea', 'coffee'],
};

async function ready(): Promise<Awaited<ReturnType<typeof makeApp>>> {
  const t = await makeApp();
  const created = await createForm(t.app, formBody(FORM, QUESTIONS));
  await publish(t.app, FORM, created.revision);
  return t;
}

const send = (t: Awaited<ReturnType<typeof makeApp>>, values: unknown, n = 1) => call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { raw: JSON.stringify({ id: id(n), version: 1, values }) });

describe('the other inputs on the server', () => {
  it('T-INP-001: a good answer to every one of them is stored as sent, and shown in words in the list', async () => {
    const t = await ready();
    expect((await send(t, GOOD)).status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    const first = list.as<{ items: { values: unknown; labels: Record<string, { answer: string }> }[] }>().items[0];
    expect(first?.values).toEqual(GOOD);
    expect(first?.labels['order']?.answer).toBe('Water, Tea, Coffee');
    expect(first?.labels['span']?.answer).toBe('10 to 40');
    expect(first?.labels['when']?.answer).toBe('2024-02-29 10:30 +08:00');
  });

  it.each([
    ['slide', '5', /step/i],
    ['slide', '12', /at most 10/i],
    ['slide', 'abc', /digits/i],
    ['span', ['40', '10'], /higher than/i],
    ['span', ['10'], /both/i],
    ['span', ['10', '42'], /step/i],
    ['day', '2023-02-29', /real day/i],
    ['day', '2025-01-01', /2024-12-31/],
    ['day', '2024-1-5', /real day/i],
    ['stay', ['2024-03-05', '2024-03-01'], /end/i],
    ['stay', ['2024-03-01'], /both/i],
    ['at', '24:00', /time like 09:30/],
    ['at', '18:00', /17:00/],
    ['when', '2024-03-01T10:30', /both a day and a time/i],
    ['when', '2023-02-29T10:30Z', /both a day and a time/i],
    ['order', ['water', 'tea'], /rank every option/i],
    ['order', ['water', 'water', 'tea'], /rank every option/i],
    ['order', ['water', 'tea', 'juice'], /rank every option/i],
  ])('T-SLD-001 T-DAT-001 T-RNK-001: %s %j is refused with E_VALIDATION and a sentence, and nothing is stored', async (name, value, message) => {
    const t = await ready();
    const r = await send(t, { ...GOOD, [name]: value });
    expect(r.status).toBe(422);
    const problem = r.as<Problem>();
    expect(problem.code).toBe('E_VALIDATION');
    expect(problem.problems?.[0]?.message).toMatch(message);
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('T-LIM-010: a form with a wrong setting is refused on save', async () => {
    const t = await makeApp();
    const bad: Partial<Question>[] = [
      { type: 'slider', min: '10', max: '0' },
      { type: 'slider', step: '0' },
      { type: 'slider', min: '0', max: '10', step: '3' },
      { type: 'date', earliest: '2023-02-29' },
      { type: 'date', earliest: '2024-05-01', latest: '2024-04-01' },
      { type: 'time', earliest: '24:00' },
      { type: 'datetime', latest: '2024-01-01T10:00' },
      { type: 'shortText', step: '1' },
      { type: 'number', earliest: '2024-01-01' },
      { type: 'ranking' },
    ];
    for (const q of bad) {
      const r = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [question('q-aaaa-0001', q)]) });
      expect(r.status, JSON.stringify(q)).toBe(422);
      expect(r.as<Problem>().code).toBe('E_VALIDATION');
    }
  });

  it('T-RNK-001: publishing is refused for a ranking with one option', async () => {
    const t = await makeApp();
    const created = await createForm(t.app, formBody(FORM, [question('q-aaaa-0001', { type: 'ranking', options: OPTIONS.slice(0, 1) })]));
    const r = await call(t.app, 'POST', `/api/forms/${FORM}/publish`, { headers: { 'if-match': `"${created.revision}"` } });
    expect(r.status).toBe(422);
  });

  it('the answer schema of a version carries the new inputs', async () => {
    const t = await ready();
    const r = await call(t.app, 'GET', `/api/public/forms/${FORM}`);
    const schema = r.as<{ answerSchema: { properties: Record<string, Record<string, unknown>> } }>().answerSchema.properties;
    expect(schema['span']).toMatchObject({ type: 'array', minItems: 2, maxItems: 2 });
    expect(schema['order']).toMatchObject({ type: 'array', uniqueItems: true, minItems: 3, maxItems: 3 });
    expect(schema['day']).toMatchObject({ type: 'string' });
    expect(schema['day']?.['x-latest']).toBe('2024-12-31');
  });
});

describe('T-SEC-011: wrong shapes are refused for every other input', () => {
  const refused = (status: number): boolean => status >= 400 && status < 500;
  const NAMES = QUESTIONS.map((q) => q.dataName);

  it('an object, a number, a boolean, null or a list of objects in the place of a value is refused, and nothing is stored', async () => {
    const t = await ready();
    let n = 1;
    for (const name of NAMES) {
      for (const value of [{ $gt: '' }, { $ne: null }, { $where: 'sleep(1000)' }, [{ $gt: '' }], [[]], 1, 1.5, true, null, { toString: 'x' }, { __proto__: 'x' }, [1, 2], ['a', { b: 1 }]]) {
        const r = await send(t, { ...GOOD, [name]: value }, n++);
        expect(r.status, `${name} ${JSON.stringify(value)}`).toSatisfy(refused);
        expect(r.status, `${name} ${JSON.stringify(value)}`).not.toBe(500);
      }
    }
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('a list where one text belongs, and one text where a list belongs, is refused', async () => {
    const t = await ready();
    let n = 1;
    for (const name of ['slide', 'day', 'at', 'when']) expect((await send(t, { ...GOOD, [name]: ['x'] }, n++)).status, name).toBe(422);
    for (const name of ['span', 'stay', 'order']) expect((await send(t, { ...GOOD, [name]: 'x' }, n++)).status, name).toBe(422);
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('text that looks like code is refused by the rule of its input and stays text', async () => {
    const t = await ready();
    let n = 1;
    for (const text of ['<script>alert(1)</script>', 'javascript:alert(1)', '{"$gt":""}', '__proto__', "Robert'); DROP TABLE pf_answers;--"]) {
      for (const name of ['slide', 'day', 'at', 'when']) expect((await send(t, { ...GOOD, [name]: text }, n++)).status, `${name} ${text}`).toBe(422);
      for (const name of ['span', 'stay', 'order']) expect((await send(t, { ...GOOD, [name]: [text, text] }, n++)).status, `${name} ${text}`).toBe(422);
    }
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('NUL and a lone surrogate are refused with E_BAD_REQUEST in every one of them', async () => {
    const t = await ready();
    let n = 1;
    for (const name of NAMES) {
      for (const bad of ['\\u0000', '\\ud800', 'x\\u0000y']) {
        const list = ['span', 'stay', 'order'].includes(name);
        const value = list ? `["${bad}","a"]` : `"${bad}"`;
        const raw = JSON.stringify({ id: id(n++), version: 1, values: {} }).replace('"values":{}', `"values":{"${name}":${value}}`);
        const r = await call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { raw });
        expect(r.status, `${name} ${bad}`).toBe(400);
        expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
      }
    }
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('hostile text in a label, a help text and a ranking option is stored and returned as text', async () => {
    const t = await makeApp();
    const text = '<img src=x onerror=alert(1)> javascript:alert(1)';
    const hostile = [
      question('q-aaaa-0001', { type: 'ranking', dataName: 'order', label: text, help: text, options: [{ id: 'opt-1-0001', label: text, value: 'one' }, { id: 'opt-2-0001', label: '{"$gt":""}', value: 'two' }] }),
      question('q-aaaa-0002', { type: 'date', dataName: 'day', label: text, help: text }),
    ];
    expect((await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, hostile) })).status).toBe(201);
    const back = (await call(t.app, 'GET', `/api/forms/${FORM}`)).as<Form>();
    expect((back.items['q-aaaa-0001'] as Question).label).toBe(text);
    expect((back.items['q-aaaa-0001'] as Question).options?.[0]?.label).toBe(text);
  });
});
