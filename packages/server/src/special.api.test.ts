import { describe, expect, it } from 'vitest';
import type { Form } from '@portable-forms/core';
import { call, createForm, declarationBody, ifMatch, makeApp, publish, ROOT, type TestApp } from './testing/app.js';
import { checkAgainstSpec } from './testing/openapi.js';

interface Problem {
  code: string;
  status: number;
  problems?: { path: string; rule: string }[];
}

const FORM = 'form-decl-0001';
const DECLARATION = 'I declare that this is true.';

const send = (t: TestApp, n: number, values: unknown) => call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: `answer-${String(n).padStart(8, '0')}`, version: 1, values } });
const stored = async (t: TestApp) => (await t.store.list('answers', { limit: 10 })).items;
const items = (form: Form): Record<string, Record<string, unknown>> => form.items as unknown as Record<string, Record<string, unknown>>;

async function ready(): Promise<{ t: TestApp; created: Form }> {
  const t = await makeApp();
  const created = await createForm(t.app, declarationBody(FORM));
  await publish(t.app, FORM, created.revision);
  return { t, created };
}

describe('T-DCL-001: a declaration Page on the server (F-DCL-01)', () => {
  it('a form with an information text, a declaration Page, a closing text and the review switch is stored, read and kept by the contract', async () => {
    const t = await makeApp();
    const made = await call(t.app, 'POST', '/api/forms', { body: declarationBody(FORM, { review: false }) });
    expect(made.status).toBe(201);
    expect(checkAgainstSpec('POST', '/api/forms', made)).toEqual([]);
    const read = await call(t.app, 'GET', `/api/forms/${FORM}`);
    expect(checkAgainstSpec('GET', `/api/forms/${FORM}`, read)).toEqual([]);
    const form = read.as<Form>();
    expect(form.review).toBe(false);
    expect(form.closing).toBe('We will write to you within a week.');
    expect(items(form)['info-decl-0001']).toEqual({ id: 'info-decl-0001', kind: 'info', text: DECLARATION });
    expect(items(form)['page-decl-0001']?.['declaration']).toBe(true);
  });

  it('the server refuses an information text in the top of a Wizard and with no text', async () => {
    const t = await makeApp();
    const base = declarationBody(FORM);
    const put = (more: Record<string, unknown>) => call(t.app, 'POST', '/api/forms', { body: { ...base, items: { ...base.items, ...more } } });
    const top = await put({ 'info-top-0001': { id: 'info-top-0001', kind: 'info', text: 'x' }, [ROOT]: { id: ROOT, kind: 'container', children: ['page-wiz-0001', 'page-decl-0001', 'info-top-0001'] } });
    expect(top.status).toBe(422);
    expect(top.as<Problem>().code).toBe('E_VALIDATION');
    const empty = await put({ 'info-decl-0001': { id: 'info-decl-0001', kind: 'info', text: '' } });
    expect(empty.as<Problem>().problems?.[0]).toMatchObject({ path: 'info-decl-0001', rule: 'text' });
    expect(checkAgainstSpec('POST', '/api/forms', empty)).toEqual([]);
  });

  it('the server refuses a declaration flag that is not on a Page, a closing text that is too long or broken, and a review that is not true or false', async () => {
    const t = await makeApp();
    const body = declarationBody(FORM);
    const flagged = await call(t.app, 'POST', '/api/forms', { body: { ...body, items: { ...body.items, [ROOT]: { ...items(body)[ROOT], declaration: true } } } });
    expect(flagged.status).toBe(422);
    expect(flagged.as<Problem>().problems?.[0]).toMatchObject({ path: ROOT, rule: 'declaration' });
    const text = await call(t.app, 'POST', '/api/forms', { body: { ...body, items: { ...body.items, 'page-wiz-0001': { ...items(body)['page-wiz-0001'], declaration: 'yes' } } } });
    expect(text.as<Problem>().problems?.[0]?.rule).toBe('declaration');
    const longer = await call(t.app, 'POST', '/api/forms', { body: { ...body, closing: 'x'.repeat(2001) } });
    expect(longer.status).toBe(422);
    expect(longer.as<Problem>().problems?.[0]?.rule).toBe('closing');
    const nul = await call(t.app, 'POST', '/api/forms', { body: { ...body, closing: 'a\u0000b' } });
    expect(nul.status).toBe(400);
    expect(nul.as<Problem>().code).toBe('E_BAD_REQUEST');
    const review = await call(t.app, 'POST', '/api/forms', { body: { ...body, review: 'no' } });
    expect(review.as<Problem>().problems?.[0]?.rule).toBe('review');
    expect((await call(t.app, 'GET', '/api/forms')).as<{ items: unknown[] }>().items).toHaveLength(0);
  });

  it('"I agree" is required by the server, and a full name too', async () => {
    const { t } = await ready();
    const missing = await send(t, 1, { wiz_1: 'a', full_name: 'Ann Lee' });
    expect(missing.status).toBe(422);
    expect(missing.as<Problem>().problems?.map((p) => p.path)).toEqual(['q-agree-0001']);
    const unticked = await send(t, 2, { wiz_1: 'a', i_agree: 'false', full_name: 'Ann Lee' });
    expect(unticked.status).toBe(422);
    const noName = await send(t, 3, { wiz_1: 'a', i_agree: 'true' });
    expect(noName.as<Problem>().problems?.map((p) => p.path)).toEqual(['q-fname-0001']);
    expect(await stored(t)).toHaveLength(0);
    expect((await send(t, 4, { wiz_1: 'a', i_agree: 'true', full_name: 'Ann Lee' })).status).toBe(201);
  });

  it('a response that holds a key for an information text is refused and nothing is stored', async () => {
    const { t } = await ready();
    const r = await send(t, 1, { wiz_1: 'a', i_agree: 'true', full_name: 'Ann Lee', 'info-decl-0001': 'I declare' });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.[0]).toMatchObject({ path: 'info-decl-0001', rule: 'unknown' });
    expect(await stored(t)).toHaveLength(0);
  });

  it('the wording is frozen: a change of the draft after publishing changes neither the public form nor the check', async () => {
    const { t } = await ready();
    const draft = (await call(t.app, 'GET', `/api/forms/${FORM}`)).as<Form>();
    const changed = { ...draft, closing: 'Other words.', items: { ...draft.items, 'info-decl-0001': { id: 'info-decl-0001', kind: 'info', text: 'Changed words.' }, 'q-agree-0001': { ...items(draft)['q-agree-0001'], required: false } } };
    const put = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: changed, headers: ifMatch(draft.revision) });
    expect(put.status).toBe(200);
    const pub = (await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<{ form: Form }>().form;
    expect(pub.closing).toBe('We will write to you within a week.');
    expect(items(pub)['info-decl-0001']?.['text']).toBe(DECLARATION);
    const version = (await call(t.app, 'GET', `/api/forms/${FORM}/versions/1`)).as<{ form: Form }>().form;
    expect(version.closing).toBe('We will write to you within a week.');
    expect((await send(t, 1, { wiz_1: 'a', full_name: 'Ann Lee' })).status).toBe(422);
  });
});
