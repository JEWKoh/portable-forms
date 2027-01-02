import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Form } from '@portable-forms/core';
import { call, createForm, formBody, ifMatch, makeApp, publish, question, type TestApp } from './testing/app.js';

interface Problem {
  code: string;
  status: number;
  problems?: { path: string; rule: string; message?: string }[];
}

const FORM = 'form-aaaa-0001';
const NAME = 'q-name-00001';
const id = (n: number): string => `answer-${String(n).padStart(8, '0')}`;

const name = (over: Parameters<typeof question>[1] = {}) => question(NAME, { label: 'Name', dataName: 'name', ...over });

async function publishedWith(t: TestApp, over: Parameters<typeof question>[1]): Promise<Form> {
  const form = await createForm(t.app, formBody(FORM, [name(over)]));
  return publish(t.app, FORM, form.revision);
}

const send = (t: TestApp, n: number, value: string, version = 1) => call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(n), version, values: { name: value } } });

describe('limits of text questions on the server (F-LIM-03)', () => {
  it('T-LIM-004: an answer over the most is refused with E_VALIDATION and the sentence of the fill page', async () => {
    const t = await makeApp();
    await publishedWith(t, { maxLength: 5 });
    const ok = await send(t, 1, 'abcde');
    expect(ok.status).toBe(201);
    const r = await send(t, 2, 'abcdef');
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_VALIDATION');
    expect(r.as<Problem>().problems?.[0]).toMatchObject({ path: NAME, message: 'Your answer is 1 character too long' });
    expect((await t.store.list('answers', { limit: 10 })).items).toHaveLength(1);
  });

  it('T-LIM-004: an answer under the fewest is refused, and an empty optional answer is stored', async () => {
    const t = await makeApp();
    await publishedWith(t, { minLength: 3 });
    const r = await send(t, 1, 'a');
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.[0]?.message).toBe('Your answer is 2 characters too short');
    const empty = await call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(2), version: 1, values: {} } });
    expect(empty.status).toBe(201);
  });

  it('T-LIM-004: emoji count one each, as in the browser', async () => {
    const t = await makeApp();
    await publishedWith(t, { maxLength: 3 });
    expect((await send(t, 1, '😀😀😀')).status).toBe(201);
    const r = await send(t, 2, '😀😀😀😀');
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.[0]?.message).toBe('Your answer is 1 character too long');
  });

  it('T-LIM-004: a form with no limits still takes 500 characters and refuses 501', async () => {
    const t = await makeApp();
    await publishedWith(t, {});
    expect((await send(t, 1, 'a'.repeat(500))).status).toBe(201);
    expect((await send(t, 2, 'a'.repeat(501))).status).toBe(422);
  });

  it('T-LIM-004: version 1 keeps its limits while the draft changes', async () => {
    const t = await makeApp();
    const form = await publishedWith(t, { maxLength: 5 });
    const draft = formBody(FORM, [name({ maxLength: 50 })], { revision: form.revision, status: form.status, publishedVersion: 1 });
    const saved = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: draft, headers: ifMatch(form.revision) });
    expect(saved.status).toBe(200);
    const r = await send(t, 1, 'a'.repeat(6), 1);
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.[0]?.message).toBe('Your answer is 1 character too long');
    const pub = await call(t.app, 'GET', `/api/public/forms/${FORM}`);
    const version = pub.as<{ form: Form }>();
    expect(version.form.items[NAME]).toMatchObject({ maxLength: 5 });
  });

  it('T-LIM-004: the public form carries the limits for the fill page', async () => {
    const t = await makeApp();
    await publishedWith(t, { minLength: 3, maxLength: 100 });
    const pub = (await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<{ form: Form }>();
    expect(pub.form.items[NAME]).toMatchObject({ minLength: 3, maxLength: 100 });
  });
});

describe('a form with limits is saved and published, or refused (F-LIM-01, F-LIM-04)', () => {
  it('T-LIM-001: limits are saved with the form and come back', async () => {
    const t = await makeApp();
    const created = await createForm(t.app, formBody(FORM, [name({ minLength: 3, maxLength: 100 })]));
    expect(created.items[NAME]).toMatchObject({ minLength: 3, maxLength: 100 });
    const read = await call(t.app, 'GET', `/api/forms/${FORM}`);
    expect(read.as<Form>().items[NAME]).toMatchObject({ minLength: 3, maxLength: 100 });
  });

  it.each([
    ['a most above the cap', { maxLength: 501 }],
    ['a fewest above the most', { minLength: 10, maxLength: 5 }],
    ['a fewest above the cap', { minLength: 501 }],
    ['a most of zero', { maxLength: 0 }],
    ['a number with decimals', { minLength: 2.5 }],
  ])('T-LIM-001: %s is refused when the form is created', async (_what, over) => {
    const t = await makeApp();
    const r = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [name(over)]) });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_VALIDATION');
    expect(r.as<Problem>().problems?.some((p) => p.path === NAME)).toBe(true);
  });

  it('T-LIM-001: a message box may have a most up to 5000, and 5001 is refused on save', async () => {
    const t = await makeApp();
    await createForm(t.app, formBody(FORM, [name({ type: 'longText', maxLength: 5000 })]));
    const bad = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: formBody(FORM, [name({ type: 'longText', maxLength: 5001 })]), headers: ifMatch(1) });
    expect(bad.status).toBe(422);
    expect(bad.as<Problem>().code).toBe('E_VALIDATION');
  });

  it.each(['email', 'radio', 'checkboxes'] as const)('T-LIM-001: a %s question with minLength is refused', async (type) => {
    const t = await makeApp();
    const options = [{ id: 'opt-1-00001', label: 'A', value: 'a' }, { id: 'opt-2-00001', label: 'B', value: 'b' }];
    const q = name({ type, minLength: 1, ...(type === 'email' ? {} : { options }) });
    const r = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [q]) });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_VALIDATION');
  });

  it('T-LIM-004: a form of Part 1 without limits is saved and published as before', async () => {
    const t = await makeApp();
    const form = await createForm(t.app, formBody(FORM, [name()]));
    expect((await publish(t.app, FORM, form.revision)).status).toBe('published');
  });
});

describe('the contract names the limits (F-LIM-03)', () => {
  it('T-LIM-004: openapi.yaml has minLength and maxLength on the question, described as code points', () => {
    const text = readFileSync(resolve(__dirname, '../../../openapi.yaml'), 'utf8');
    const question = text.slice(text.indexOf('    Question:'));
    expect(question).toMatch(/\n {8}minLength:\n {10}type: integer\n {10}minimum: 1\n {10}maximum: 5000/);
    expect(question).toMatch(/\n {8}maxLength:\n {10}type: integer\n {10}minimum: 1\n {10}maximum: 5000/);
    expect(question).toContain('code points');
  });
});
