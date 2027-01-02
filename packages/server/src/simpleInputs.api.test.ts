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

const OPTIONS = ['Berlin', 'Bonn', 'Bremen'].map((label, i) => ({ id: `opt-${i + 1}-0001`, label, value: label.toLowerCase() }));

/** One question of each simple input. */
const QUESTIONS: Question[] = [
  question('q-aaaa-0001', { type: 'phone', dataName: 'phone' }),
  question('q-aaaa-0002', { type: 'url', dataName: 'site' }),
  question('q-aaaa-0003', { type: 'number', dataName: 'amount', unit: 'SGD', min: '0', max: '1000', decimals: 2 }),
  question('q-aaaa-0004', { type: 'yesNo', dataName: 'happy' }),
  question('q-aaaa-0005', { type: 'dropdown', dataName: 'city', options: OPTIONS }),
  question('q-aaaa-0006', { type: 'rating', dataName: 'stars', stars: 5 }),
  question('q-aaaa-0007', { type: 'agree', dataName: 'terms', required: true }),
];

const GOOD = { phone: '+65 6123-4567', site: 'https://example.org/a?b=1', amount: '12.50', happy: 'no', city: 'bonn', stars: '4', terms: 'true' };

async function ready(): Promise<Awaited<ReturnType<typeof makeApp>>> {
  const t = await makeApp();
  const created = await createForm(t.app, formBody(FORM, QUESTIONS));
  await publish(t.app, FORM, created.revision);
  return t;
}

const send = (t: Awaited<ReturnType<typeof makeApp>>, values: unknown, n = 1) => call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { raw: JSON.stringify({ id: id(n), version: 1, values }) });

describe('the simple inputs on the server', () => {
  it('T-INP-001: a good answer to every simple input is stored, and the phone without its separators', async () => {
    const t = await ready();
    const r = await send(t, GOOD);
    expect(r.status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    expect(list.as<{ items: { values: unknown; labels: Record<string, { answer: string }> }[] }>().items[0]?.values).toEqual({ ...GOOD, phone: '+6561234567' });
    const labels = list.as<{ items: { labels: Record<string, { answer: string }> }[] }>().items[0]?.labels ?? {};
    expect(labels['stars']?.answer).toBe('4 of 5 stars');
    expect(labels['happy']?.answer).toBe('No');
    expect(labels['city']?.answer).toBe('Bonn');
  });

  it.each([
    ['phone', '12345', /phone/i],
    ['phone', '555-CALL-NOW', /phone/i],
    ['site', 'javascript:alert(1)', /web address/i],
    ['site', 'data:text/html,hi', /web address/i],
    ['site', 'file:///etc/passwd', /web address/i],
    ['site', 'https://', /web address/i],
    ['amount', '1e5', /digits/i],
    ['amount', '-1', /at least 0/i],
    ['amount', '1000.01', /at most 1000/i],
    ['amount', '1.234', /2 decimals/i],
    ['happy', 'maybe', /yes or no/i],
    ['city', 'hamburg', /one of/i],
    ['stars', '6', /1 to 5/],
    ['terms', 'false', /tick/i],
  ])('T-PHN-001 T-URL-001 T-NUM-001: %s %j is refused with E_VALIDATION and a sentence, and nothing is stored', async (name, value, message) => {
    const t = await ready();
    const r = await send(t, { ...GOOD, [name]: value });
    expect(r.status).toBe(422);
    const problem = r.as<Problem>();
    expect(problem.code).toBe('E_VALIDATION');
    expect(problem.problems?.[0]?.message).toMatch(message);
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('T-AGR-001: a required "I agree" that is missing is refused', async () => {
    const t = await ready();
    const rest: Record<string, string> = { ...GOOD };
    delete rest['terms'];
    const r = await send(t, rest);
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.[0]).toMatchObject({ path: 'q-aaaa-0007', rule: 'required' });
    expect(r.as<Problem>().problems?.[0]?.message).toMatch(/tick/i);
  });

  it('T-URL-001: a web address is stored unchanged and comes back as text', async () => {
    const t = await ready();
    const text = 'https://example.org/<script>alert(1)</script>?q={"$gt":""}';
    expect((await send(t, { ...GOOD, site: text })).status).toBe(201);
    const list = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    expect(list.as<{ items: { values: { site: string } }[] }>().items[0]?.values.site).toBe(text);
  });

  it('T-LIM-010: a form with a wrong setting is refused on save', async () => {
    const t = await makeApp();
    for (const bad of [{ type: 'rating', stars: 2 }, { type: 'number', min: '9', max: '1' }, { type: 'shortText', unit: 'x' }, { type: 'yesNo', options: OPTIONS }] as Partial<Question>[]) {
      const r = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [question('q-aaaa-0001', bad)]) });
      expect(r.status, JSON.stringify(bad)).toBe(422);
      expect(r.as<Problem>().code).toBe('E_VALIDATION');
    }
  });

  it('T-TYP-007: publishing is refused for a dropdown with one option', async () => {
    const t = await makeApp();
    const created = await createForm(t.app, formBody(FORM, [question('q-aaaa-0001', { type: 'dropdown', options: OPTIONS.slice(0, 1) })]));
    const r = await call(t.app, 'POST', `/api/forms/${FORM}/publish`, { headers: { 'if-match': `"${created.revision}"` } });
    expect(r.status).toBe(422);
  });

  it('T-FMT-003: the server answers with format 4, and a form of format 2 is read as format 4', async () => {
    const t = await makeApp();
    await t.store.create('forms', { id: FORM, doc: { ...formBody(FORM, [question('q-aaaa-0001')]), formatVersion: 2, revision: 1 } });
    const r = await call(t.app, 'GET', `/api/forms/${FORM}`);
    expect(r.as<Form>().formatVersion).toBe(4);
  });
});

describe('T-SEC-011: wrong shapes are refused for every simple input', () => {
  const refused = (status: number): boolean => status >= 400 && status < 500;
  const NAMES = QUESTIONS.map((q) => q.dataName);

  it('an object, a list, a number, a boolean or null in the place of a text is refused before any rule, and nothing is stored', async () => {
    const t = await ready();
    let n = 1;
    for (const name of NAMES) {
      for (const value of [{ $gt: '' }, { $ne: null }, { $where: 'sleep(1000)' }, [{ $gt: '' }], ['a'], [], 1, 1.5, true, null, { toString: 'x' }, { __proto__: 'x' }]) {
        const r = await send(t, { ...GOOD, [name]: value }, n++);
        expect(r.status, `${name} ${JSON.stringify(value)}`).toSatisfy(refused);
        expect(r.status, `${name} ${JSON.stringify(value)}`).not.toBe(500);
      }
    }
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('text that looks like code is refused by the rule of its input, or stored letter by letter where any text is allowed', async () => {
    const t = await ready();
    let n = 1;
    for (const text of ['<script>alert(1)</script>', 'javascript:alert(1)', '{"$gt":""}', '__proto__', "Robert'); DROP TABLE pf_answers;--"]) {
      for (const name of ['phone', 'site', 'amount', 'happy', 'city', 'stars', 'terms']) {
        const r = await send(t, { ...GOOD, [name]: text }, n++);
        expect(r.status, `${name} ${text}`).toBe(422);
      }
    }
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('NUL and a lone surrogate are refused with E_BAD_REQUEST in every simple input', async () => {
    const t = await ready();
    let n = 1;
    for (const name of NAMES) {
      for (const bad of ['\\u0000', '\\ud800', 'x\\u0000y']) {
        const raw = JSON.stringify({ id: id(n++), version: 1, values: {} }).replace('"values":{}', `"values":{"${name}":"${bad}"}`);
        const r = await call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { raw });
        expect(r.status, `${name} ${bad}`).toBe(400);
        expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
      }
    }
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('a key that is no question is refused', async () => {
    const t = await ready();
    for (const key of ['$where', '__proto__', 'constructor', 'phone.$gt', 'unit', 'stars2']) {
      const r = await send(t, JSON.parse(`{"${key}":"x"}`) as unknown, 1);
      expect(r.status, key).toSatisfy(refused);
    }
  });

  it('the settings of a question are text, not code: a unit with markup is stored as text', async () => {
    const t = await makeApp();
    const unit = '<b>&"';
    const r = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [question('q-aaaa-0001', { type: 'number', dataName: 'amount', unit })]) });
    expect(r.status).toBe(201);
    const back = await call(t.app, 'GET', `/api/forms/${FORM}`);
    expect((back.as<Form>().items['q-aaaa-0001'] as Question).unit).toBe(unit);
  });
});
