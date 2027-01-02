import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { createMemoryStore, type Form } from '@portable-forms/core';
import { call, createForm, declarationBody, formBody, ifMatch, makeApp, question, spyStore, wizardBody, type CallOptions, type Reply, type TestApp } from './testing/app.js';
import { checkAgainstSpec, operations, seen } from './testing/openapi.js';

const FORM = 'form-aaaa-0001';
const id = (n: number): string => `answer-${String(n).padStart(8, '0')}`;
const YES = 'opt-yes-0001';
const NO = 'opt-no-00001';

/** A call that also checks the reply against the contract. */
async function checked(t: TestApp, method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, options: CallOptions = {}): Promise<Reply> {
  const r = await call(t.app, method, url, options);
  expect(checkAgainstSpec(method, url, r), `${method} ${url} -> ${r.status} ${r.text.slice(0, 200)}`).toEqual([]);
  return r;
}

describe('responses match openapi.yaml', () => {
  it('T-API-001: the checker itself rejects a reply that breaks the contract', () => {
    const reply = (status: number, body: unknown, type = 'application/json'): Reply => ({ status, type, headers: {}, text: JSON.stringify(body), body, as: <T>() => body as T });
    expect(checkAgainstSpec('GET', '/api/health', reply(200, { status: 'ok', step: 1 }))).toEqual([]);
    expect(checkAgainstSpec('GET', '/api/health', reply(200, { status: 'fine', step: 1 })).length).toBeGreaterThan(0);
    expect(checkAgainstSpec('GET', '/api/health', reply(404, { title: 'x', status: 404 }, 'application/problem+json')).length).toBeGreaterThan(0);
    expect(checkAgainstSpec('GET', '/api/health', reply(404, { type: 'about:blank', title: 'x', status: 404, code: 'E_MADE_UP' }, 'application/problem+json')).length).toBeGreaterThan(0);
    expect(checkAgainstSpec('GET', '/api/health', reply(418, {})).length).toBeGreaterThan(0);
  });

  it('T-API-001: every endpoint, in success and in error, answers as the contract says', async () => {
    const t = await makeApp({ step: 1 });
    const enjoy = question('q-enjoy-0001', { type: 'radio', label: 'Did you enjoy it?', dataName: 'enjoy', required: true, options: [{ id: YES, label: 'Yes', value: 'yes' }, { id: NO, label: 'No', value: 'no' }] });
    const wrong = question('q-wrong-0001', { label: 'What went wrong?', dataName: 'wrong', required: true, condition: { questionId: enjoy.id, op: 'oneOf', values: [NO] } });

    expect((await checked(t, 'GET', '/api/health')).as<{ step: number }>().step).toBe(1);
    const created = await checked(t, 'POST', '/api/forms', { body: formBody(FORM, [enjoy, wrong]) });
    expect(created.status).toBe(201);
    expect((await checked(t, 'POST', '/api/forms', { body: formBody(FORM, [enjoy, wrong]) })).status).toBe(200);
    await checked(t, 'POST', '/api/forms', { body: formBody(FORM, [], { title: 'Other' }) });
    await checked(t, 'POST', '/api/forms', { body: { ...formBody('form-bbbb-0002'), title: '' } });
    await checked(t, 'GET', '/api/forms');
    await checked(t, 'GET', '/api/forms?limit=1');
    await checked(t, 'GET', '/api/forms?limit=0');
    await checked(t, 'GET', `/api/forms/${FORM}`);
    await checked(t, 'GET', '/api/forms/form-zzzz-0009');
    const saved = await checked(t, 'PUT', `/api/forms/${FORM}`, { body: formBody(FORM, [enjoy, wrong], { title: 'Renamed' }), headers: ifMatch(1) });
    expect(saved.status).toBe(200);
    await checked(t, 'PUT', `/api/forms/${FORM}`, { body: formBody(FORM), headers: ifMatch(1) });
    await checked(t, 'PUT', `/api/forms/${FORM}`, { body: formBody(FORM) });
    await checked(t, 'GET', `/api/public/forms/${FORM}`);
    await checked(t, 'POST', `/api/forms/${FORM}/close`, { headers: ifMatch(2) });
    const published = await checked(t, 'POST', `/api/forms/${FORM}/publish`, { headers: ifMatch(2) });
    expect(published.status).toBe(200);
    await checked(t, 'POST', `/api/forms/${FORM}/publish`, { headers: ifMatch(2) });
    await checked(t, 'GET', `/api/forms/${FORM}/versions`);
    await checked(t, 'GET', `/api/forms/${FORM}/versions/1`);
    await checked(t, 'GET', `/api/forms/${FORM}/versions/7`);
    await checked(t, 'GET', `/api/public/forms/${FORM}`);
    const answer = { id: id(1), version: 1, values: { enjoy: 'no', wrong: 'Cold' } };
    expect((await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: answer })).status).toBe(201);
    expect((await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: answer })).status).toBe(200);
    await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { ...answer, values: { enjoy: 'yes', wrong: 'x' } } });
    await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(2), version: 1, values: { enjoy: { a: 1 } } } });
    await checked(t, 'GET', `/api/forms/${FORM}/answers`);
    await checked(t, 'GET', `/api/forms/form-zzzz-0009/answers`);
    await checked(t, 'DELETE', `/api/forms/${FORM}/answers/${id(1)}`);
    await checked(t, 'DELETE', `/api/forms/${FORM}/answers/${id(1)}`);
    const closed = await checked(t, 'POST', `/api/forms/${FORM}/close`, { headers: ifMatch(3) });
    expect(closed.as<Form>().status).toBe('closed');
    await checked(t, 'GET', `/api/public/forms/${FORM}`);
    await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { ...answer, id: id(3) } });
    await checked(t, 'GET', '/api/public/forms/form-zzzz-0009');
    const kept = await checked(t, 'GET', `/api/forms/${FORM}/history`);
    const entries = kept.as<{ items: { id: string }[] }>().items;
    expect(entries.length).toBeGreaterThan(1);
    await checked(t, 'GET', `/api/forms/${FORM}/history?limit=1`);
    await checked(t, 'GET', `/api/forms/${FORM}/history?limit=0`);
    await checked(t, 'GET', '/api/forms/form-zzzz-0009/history');
    const oldest = entries[entries.length - 1]?.id ?? '';
    expect((await checked(t, 'GET', `/api/forms/${FORM}/history/${oldest}`)).status).toBe(200);
    await checked(t, 'GET', `/api/forms/${FORM}/history/entry-nothing-01`);
    await checked(t, 'POST', `/api/forms/${FORM}/history/${oldest}/restore`);
    await checked(t, 'POST', `/api/forms/${FORM}/history/${oldest}/restore`, { headers: ifMatch(1) });
    await checked(t, 'POST', `/api/forms/${FORM}/history/entry-nothing-01/restore`, { headers: ifMatch(4) });
    const restored = await checked(t, 'POST', `/api/forms/${FORM}/history/${oldest}/restore`, { headers: ifMatch(4) });
    expect(restored.status).toBe(200);
    expect(restored.as<Form>().revision).toBe(5);
    await checked(t, 'DELETE', `/api/forms/${FORM}`);
    await checked(t, 'DELETE', `/api/forms/${FORM}`);
    await checked(t, 'GET', '/api/nothing');
    await checked(t, 'POST', '/api/forms', { raw: '{' });
  });

  it('T-API-001: frozenNames belong to the form reply, a client value on save is ignored, and a version or public copy must not hold them (D-21)', async () => {
    const t = await makeApp({ step: 1 });
    const q = question('q-mail-00001', { label: 'Mail', dataName: 'mail' });
    await checked(t, 'POST', '/api/forms', { body: { ...formBody(FORM, [q]), frozenNames: { [q.id]: { dataName: 'forged' } } } });
    const live = (await checked(t, 'POST', `/api/forms/${FORM}/publish`, { headers: ifMatch(1) })).as<Form>();
    expect(live.frozenNames).toEqual({ [q.id]: { dataName: 'mail' } });
    const put = await checked(t, 'PUT', `/api/forms/${FORM}`, { body: { ...live, frozenNames: { [q.id]: { dataName: 'forged' } } }, headers: ifMatch(live.revision) });
    expect(put.as<Form>().frozenNames).toEqual({ [q.id]: { dataName: 'mail' } });
    const version = await checked(t, 'GET', `/api/forms/${FORM}/versions/1`);
    expect((version.as<{ form: Form }>()).form.frozenNames).toBeUndefined();
    const pub = await checked(t, 'GET', `/api/public/forms/${FORM}`);
    expect((pub.as<{ form: Form }>()).form.frozenNames).toBeUndefined();
    const leaky = (body: unknown): Reply => ({ status: 200, type: 'application/json', headers: {}, text: JSON.stringify(body), body, as: <T>() => body as T });
    const v = version.as<{ form: Form }>();
    expect(checkAgainstSpec('GET', `/api/forms/${FORM}/versions/1`, leaky({ ...v, form: { ...v.form, frozenNames: live.frozenNames } })).length).toBeGreaterThan(0);
    const p = pub.as<{ form: Form }>();
    expect(checkAgainstSpec('GET', `/api/public/forms/${FORM}`, leaky({ ...p, form: { ...p.form, frozenNames: live.frozenNames } })).length).toBeGreaterThan(0);
  });

  it('T-API-001: a form with a closing date and a limit keeps the contract, open, closed by date and full', async () => {
    let time = Date.parse('2030-01-01T10:00:00Z');
    const t = await makeApp({ step: 1, now: () => new Date(time) });
    const q = question('q-aaaa-0001', { label: 'Name', dataName: 'name' });
    await checked(t, 'POST', '/api/forms', { body: formBody(FORM, [q], { closesAt: '2030-01-01T12:00:00.000Z', maxAnswers: 1 }) });
    await checked(t, 'POST', `/api/forms/${FORM}/publish`, { headers: ifMatch(1) });
    const open = await checked(t, 'GET', `/api/public/forms/${FORM}`);
    expect(open.as<{ closesAt: string }>().closesAt).toBe('2030-01-01T12:00:00.000Z');
    await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(1), version: 1, values: { name: 'Ann' } } });
    const full = await checked(t, 'GET', `/api/public/forms/${FORM}`);
    expect(full.as<{ closedReason: string }>().closedReason).toBe('limit');
    expect((await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(2), version: 1, values: { name: 'Bo' } } })).status).toBe(422);
    await checked(t, 'DELETE', `/api/forms/${FORM}/answers/${id(1)}`);
    time = Date.parse('2030-01-01T12:00:00Z');
    const late = await checked(t, 'GET', `/api/public/forms/${FORM}`);
    expect(late.as<{ closedReason: string }>().closedReason).toBe('date');
    expect((await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(3), version: 1, values: { name: 'Cy' } } })).status).toBe(409);
  });

  it('T-API-001: no operation of the contract is marked x-planned any more, every one is served and covered by the journey', () => {
    expect(readFileSync(resolve(import.meta.dirname, '../../../openapi.yaml'), 'utf8')).not.toContain('x-planned');
    expect(operations.map((o) => o.id)).toEqual(expect.arrayContaining(['listHistory', 'getHistoryEntry', 'restoreHistoryEntry']));
  });

  it('T-API-001: an internal error and a refused host also keep the contract', async () => {
    const failing = spyStore(createMemoryStore(), () => new Error('boom'));
    const t = await makeApp({ store: failing.store });
    await checked(t, 'GET', `/api/forms/${FORM}`);
    await checked(t, 'GET', '/api/health', { headers: { host: 'evil.example' } });
    await checked(t, 'POST', '/api/forms', { raw: 'x', headers: { 'content-type': 'text/plain' } });
  });

  it('T-API-001: every operation of the contract was answered with its success status in this file', () => {
    for (const op of operations) {
      const wins = [...seen].filter((s) => s.startsWith(`${op.id} `) && /^\S+ 20\d$/.test(s));
      expect(wins, op.id).not.toEqual([]);
    }
    expect([...seen].some((s) => s.endsWith(' default'))).toBe(true);
  });
});

describe('format versions through the API', () => {
  const stored = (over: Record<string, unknown>): Record<string, unknown> => ({ ...formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]), ...over });

  it('T-STO-005: a stored form of format 99 is refused on read and on replace and stays as it is', async () => {
    const t = await makeApp();
    const doc = stored({ formatVersion: 99, futureField: { keep: 'me' } });
    await t.store.create('forms', { id: FORM, doc });
    const read = await checked(t, 'GET', `/api/forms/${FORM}`);
    expect(read.status).toBe(422);
    expect(read.as<{ code: string }>().code).toBe('E_FORMAT_TOO_NEW');
    const put = await checked(t, 'PUT', `/api/forms/${FORM}`, { body: formBody(FORM, [], { title: 'Overwrite' }), headers: ifMatch(1) });
    expect(put.status).toBe(422);
    expect(put.as<{ code: string }>().code).toBe('E_FORMAT_TOO_NEW');
    for (const action of ['publish', 'close']) {
      const r = await checked(t, 'POST', `/api/forms/${FORM}/${action}`, { headers: ifMatch(1) });
      expect(r.as<{ code: string }>().code, action).toBe('E_FORMAT_TOO_NEW');
    }
    const after = await t.store.get('forms', FORM);
    expect(after?.revision).toBe(1);
    expect(after?.doc).toEqual(doc);
    const list = await checked(t, 'GET', '/api/forms');
    expect(list.status).toBe(200);
  });

  it('T-STO-005: a sent form of format 99 is refused', async () => {
    const t = await makeApp();
    const r = await checked(t, 'POST', '/api/forms', { body: { ...formBody(FORM), formatVersion: 99 } });
    expect(r.status).toBe(422);
    expect(r.as<{ code: string }>().code).toBe('E_FORMAT_TOO_NEW');
    expect(await t.store.get('forms', FORM)).toBeUndefined();
  });

  it('T-STO-004: a stored form of format 0 is read as format 4', async () => {
    const t = await makeApp();
    await t.store.create('forms', { id: FORM, doc: { id: FORM, title: 'Old form', status: 'draft', revision: 1, formatVersion: 0, questions: [{ id: 'q-old-00001', type: 'text', label: 'Your name', required: true }] } });
    const r = await checked(t, 'GET', `/api/forms/${FORM}`);
    expect(r.status).toBe(200);
    const form = r.as<Form>();
    expect(form.formatVersion).toBe(4);
    expect(form.items['q-old-00001']).toMatchObject({ kind: 'question', type: 'shortText', dataName: 'your_name' });
  });
});

describe('format 4 in the contract', () => {
  const text = readFileSync(resolve(import.meta.dirname, '../../../openapi.yaml'), 'utf8');
  const spec = parse(text) as { components: { schemas: Record<string, { properties: Record<string, Record<string, unknown>> }> } };
  const schema = (name: string): { properties: Record<string, Record<string, unknown>> } => spec.components.schemas[name] as { properties: Record<string, Record<string, unknown>> };

  it('T-FMT-004: the Form names formats 1 to 4 and the layout with its three values', () => {
    expect(schema('Form').properties['formatVersion']).toMatchObject({ minimum: 1, maximum: 4 });
    expect(schema('Form').properties['layout']).toMatchObject({ enum: ['all', 'scroll', 'wizard'] });
  });

  it('T-FMT-004: a container may have the level page or stage', () => {
    expect(schema('Container').properties['level']).toMatchObject({ enum: ['page', 'stage'] });
  });

  it('T-RAT-007: a question may have halfStars, a true or false', () => {
    expect(schema('Question').properties['halfStars']).toMatchObject({ type: 'boolean' });
  });

  it('T-FMT-006: the limits of Pages and Stages are in the words of the contract', () => {
    expect(text).toMatch(/at most 20 Pages/);
    expect(text).toMatch(/at most 10 Stages/);
  });

  it('T-INF-001: the contract has the information text, the declaration, the review switch and the closing words', () => {
    const schemas = spec.components.schemas as unknown as Record<string, { properties?: Record<string, Record<string, unknown>> }>;
    expect(schemas['InfoItem']?.properties?.['kind']).toMatchObject({ enum: ['info'] });
    expect(schemas['InfoItem']?.properties?.['text']).toMatchObject({ type: 'string', minLength: 1, maxLength: 2000 });
    expect(schema('Container').properties['declaration']).toMatchObject({ type: 'boolean' });
    expect(schema('Form').properties['review']).toMatchObject({ type: 'boolean' });
    expect(schema('Form').properties['closing']).toMatchObject({ type: 'string', minLength: 1, maxLength: 2000 });
    expect(text).toMatch(/at most 50 information texts/);
  });

  it('T-DCL-001: a Wizard with a declaration Page keeps the contract on every route that carries a form', async () => {
    const t = await makeApp({ step: 1 });
    await checked(t, 'POST', '/api/forms', { body: declarationBody(FORM) });
    await checked(t, 'PUT', `/api/forms/${FORM}`, { body: declarationBody(FORM, { review: false, title: 'Renamed' }), headers: ifMatch(1) });
    await checked(t, 'POST', `/api/forms/${FORM}/publish`, { headers: ifMatch(2) });
    const pub = await checked(t, 'GET', `/api/public/forms/${FORM}`);
    expect(pub.as<{ form: Form }>().form.closing).toBe('We will write to you within a week.');
    await checked(t, 'GET', `/api/forms/${FORM}/versions/1`);
    await checked(t, 'POST', '/api/forms', { body: { ...declarationBody('form-bbbb-0002'), closing: '' } });
    const sent = await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(1), version: 1, values: { wiz_1: 'a', i_agree: 'true', full_name: 'Ann Lee' } } });
    expect(sent.status).toBe(201);
    await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(2), version: 1, values: { wiz_1: 'a', full_name: 'Ann Lee' } } });
  });

  it('T-FMT-004: a Wizard with Stages and a long form of format 1 both keep the contract on every route that carries a form', async () => {
    const t = await makeApp({ step: 1 });
    await checked(t, 'POST', '/api/forms', { body: wizardBody(FORM, { stages: true }) });
    await checked(t, 'PUT', `/api/forms/${FORM}`, { body: wizardBody(FORM, { stages: true }, { title: 'Renamed' }), headers: ifMatch(1) });
    await checked(t, 'POST', `/api/forms/${FORM}/publish`, { headers: ifMatch(2) });
    const pub = await checked(t, 'GET', `/api/public/forms/${FORM}`);
    expect(pub.as<{ form: Form }>().form.layout).toBe('wizard');
    await checked(t, 'GET', `/api/forms/${FORM}/versions/1`);
    await checked(t, 'POST', '/api/forms', { body: wizardBody('form-bbbb-0002', { extraPages: 19 }) });
    await checked(t, 'POST', '/api/forms', { body: { ...wizardBody('form-cccc-0003'), layout: 'book' } });
    await checked(t, 'POST', '/api/forms', { body: { ...wizardBody('form-dddd-0004'), formatVersion: 5 } });
    const sent = await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(1), version: 1, values: { wiz_1: 'a', wiz_2: 'b', wiz_3: 'c' } } });
    expect(sent.status).toBe(201);
  });
});

describe('server mode as a whole', () => {
  it('T-STO-001: a whole journey through HTTP works and touches only the four collections', async () => {
    const spy = spyStore(createMemoryStore());
    const t = await makeApp({ store: spy.store });
    const created = await createForm(t.app, formBody(FORM, [question('q-aaaa-0001', { label: 'Name', dataName: 'name', required: true })]));
    await checked(t, 'POST', `/api/forms/${FORM}/publish`, { headers: ifMatch(created.revision) });
    const sent = await checked(t, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(1), version: 1, values: { name: 'Ann' } } });
    expect(sent.status).toBe(201);
    const list = await checked(t, 'GET', `/api/forms/${FORM}/answers`);
    expect(list.as<{ items: { labels: unknown }[] }>().items[0]?.labels).toEqual({ name: { question: 'Name', answer: 'Ann' } });
    await checked(t, 'DELETE', `/api/forms/${FORM}`);
    expect([...spy.collections].sort()).toEqual(['answers', 'forms', 'history', 'versions']);
  });
});
