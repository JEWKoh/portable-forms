import { describe, expect, it } from 'vitest';
import type { Container, Form } from '@portable-forms/core';
import { call, createForm, makeApp, publish, question, ROOT, type TestApp } from './testing/app.js';
import { checkAgainstSpec } from './testing/openapi.js';

interface Problem {
  code: string;
  status: number;
  problems?: { path: string; rule: string }[];
}

const FORM = 'form-wiza-0001';
const YES = 'opt-yes-0001';
const NO = 'opt-no-00001';

const enjoy = question('q-enjoy-0001', { type: 'radio', label: 'Did you enjoy it?', dataName: 'enjoy', required: true, options: [{ id: YES, label: 'Yes', value: 'yes' }, { id: NO, label: 'No', value: 'no' }] });
const wrong = question('q-wrong-0001', { label: 'What went wrong?', dataName: 'wrong', required: true });
const mail = question('q-mail-00001', { type: 'email', label: 'Email', dataName: 'mail', required: true });

type Hidden = 'page' | 'stage' | 'section';

/** Page 1 holds the choice. The part that shows only for No holds `wrong`. The last Page holds a required email. */
function wizard(hidden: Hidden): Form {
  const when = { questionId: enjoy.id, op: 'oneOf' as const, values: [NO] };
  const items: Form['items'] = { [enjoy.id]: enjoy, [wrong.id]: wrong, [mail.id]: mail };
  const page = (id: string, title: string, ...children: string[]): Container => ({ id, kind: 'container', level: 'page', title, children });
  let top: string[];
  if (hidden === 'section') {
    items['sect-wrong-001'] = { id: 'sect-wrong-001', kind: 'container', title: 'Reasons', condition: when, children: [wrong.id] };
    items['page-one-0001'] = page('page-one-0001', 'One', enjoy.id, 'sect-wrong-001');
    items['page-two-0001'] = page('page-two-0001', 'Two', mail.id);
    top = ['page-one-0001', 'page-two-0001'];
  } else if (hidden === 'page') {
    items['page-one-0001'] = page('page-one-0001', 'One', enjoy.id);
    items['page-wrong-01'] = { ...page('page-wrong-01', 'Reasons', wrong.id), condition: when };
    items['page-two-0001'] = page('page-two-0001', 'Two', mail.id);
    top = ['page-one-0001', 'page-wrong-01', 'page-two-0001'];
  } else {
    items['page-one-0001'] = page('page-one-0001', 'One', enjoy.id);
    items['page-wrong-01'] = page('page-wrong-01', 'Reasons', wrong.id);
    items['page-two-0001'] = page('page-two-0001', 'Two', mail.id);
    items['stage-one-001'] = { id: 'stage-one-001', kind: 'container', level: 'stage', title: 'Start', children: ['page-one-0001'] };
    items['stage-wrong-1'] = { id: 'stage-wrong-1', kind: 'container', level: 'stage', title: 'Reasons', condition: when, children: ['page-wrong-01'] };
    items['stage-two-001'] = { id: 'stage-two-001', kind: 'container', level: 'stage', title: 'End', children: ['page-two-0001'] };
    top = ['stage-one-001', 'stage-wrong-1', 'stage-two-001'];
  }
  items[ROOT] = { id: ROOT, kind: 'container', children: top };
  return { formatVersion: 4, id: FORM, revision: 0, title: 'Long form', status: 'draft', root: ROOT, layout: 'wizard', items };
}

async function ready(hidden: Hidden = 'page'): Promise<TestApp> {
  const t = await makeApp();
  const created = await createForm(t.app, wizard(hidden));
  await publish(t.app, FORM, created.revision);
  return t;
}

const send = (t: TestApp, n: number, values: unknown) => call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: `answer-${String(n).padStart(8, '0')}`, version: 1, values } });
const stored = async (t: TestApp) => (await t.store.list('answers', { limit: 10 })).items;

describe('T-WIZ-004: a Wizard is sent once and the server checks the whole form again (F-WIZ-04)', () => {
  it('one response with the answers of every Page is stored once', async () => {
    const t = await ready();
    const r = await send(t, 1, { enjoy: 'no', wrong: 'Too slow', mail: 'sam@example.com' });
    expect(r.status).toBe(201);
    expect(checkAgainstSpec('POST', `/api/public/forms/${FORM}/answers`, r)).toEqual([]);
    const items = await stored(t);
    expect(items).toHaveLength(1);
    expect((items[0]?.doc as { values: unknown }).values).toEqual({ enjoy: 'no', wrong: 'Too slow', mail: 'sam@example.com' });
  });

  it('the same answer id sent again stores nothing more', async () => {
    const t = await ready();
    const values = { enjoy: 'yes', mail: 'sam@example.com' };
    expect((await send(t, 1, values)).status).toBe(201);
    expect((await send(t, 1, values)).status).toBe(200);
    expect(await stored(t)).toHaveLength(1);
  });

  it('the answers of the first Pages alone are not enough when a later Page has a required question', async () => {
    const t = await ready();
    const r = await send(t, 1, { enjoy: 'yes' });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_VALIDATION');
    expect(r.as<Problem>().problems?.map((p) => p.path)).toEqual([mail.id]);
    expect(await stored(t)).toHaveLength(0);
  });

  it('a name that is on no Page is refused, and no step is trusted', async () => {
    const t = await ready();
    const r = await send(t, 1, { enjoy: 'yes', mail: 'sam@example.com', step: '3 of 3' });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.[0]?.rule).toBe('unknown');
    expect(await stored(t)).toHaveLength(0);
  });

  it('the published version keeps the layout and the tree with Pages', async () => {
    const t = await ready();
    const read = await call(t.app, 'GET', `/api/public/forms/${FORM}`);
    expect(read.status).toBe(200);
    const form = read.as<{ form: Form }>().form;
    expect(form.layout).toBe('wizard');
    expect((form.items['page-wrong-01'] as Container).condition).toEqual({ questionId: enjoy.id, op: 'oneOf', values: [NO] });
  });
});

describe('T-CND-013: what is hidden is not required, not sent and not stored (F-CND-09)', () => {
  it.each(['page', 'stage', 'section'] as const)('a required question in a hidden %s is not required', async (hidden) => {
    const t = await ready(hidden);
    const r = await send(t, 1, { enjoy: 'yes', mail: 'sam@example.com' });
    expect(r.status).toBe(201);
    expect((await stored(t))[0]?.doc).toMatchObject({ values: { enjoy: 'yes', mail: 'sam@example.com' } });
  });

  it.each(['page', 'stage', 'section'] as const)('an answer to a question in a hidden %s gives E_HIDDEN_ANSWER and nothing is stored', async (hidden) => {
    const t = await ready(hidden);
    const r = await send(t, 1, { enjoy: 'yes', wrong: 'Sneaky', mail: 'sam@example.com' });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_HIDDEN_ANSWER');
    expect(r.as<Problem>().problems?.[0]?.path).toBe(wrong.id);
    expect(await stored(t)).toHaveLength(0);
  });

  it.each(['page', 'stage', 'section'] as const)('the same question is required again when the %s shows', async (hidden) => {
    const t = await ready(hidden);
    const missing = await send(t, 1, { enjoy: 'no', mail: 'sam@example.com' });
    expect(missing.status).toBe(422);
    expect(missing.as<Problem>().problems?.map((p) => p.path)).toEqual([wrong.id]);
    expect((await send(t, 2, { enjoy: 'no', wrong: 'Too slow', mail: 'sam@example.com' })).status).toBe(201);
  });

  it('the condition of a Page is kept by the store, and a broken one stops publishing', async () => {
    const t = await makeApp();
    const body = wizard('page');
    const created = await createForm(t.app, body);
    const read = await call(t.app, 'GET', `/api/forms/${FORM}`);
    expect((read.as<Form>().items['page-wrong-01'] as Container).condition?.questionId).toBe(enjoy.id);
    const broken = { ...read.as<Form>(), items: { ...read.as<Form>().items, 'page-wrong-01': { ...(read.as<Form>().items['page-wrong-01'] as Container), condition: { questionId: 'q-gone-00001', op: 'given' } } } };
    const put = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: broken, headers: { 'if-match': `"${created.revision}"` } });
    expect(put.status).toBe(200);
    const refused = await call(t.app, 'POST', `/api/forms/${FORM}/publish`, { headers: { 'if-match': `"${put.as<Form>().revision}"` } });
    expect(refused.status).toBe(422);
    expect(JSON.stringify(refused.body)).toContain('condition-deleted');
  });

  it('a condition that is not well formed on a Page is refused when the form is stored', async () => {
    const t = await makeApp();
    const body = wizard('page');
    const page = body.items['page-wrong-01'] as Container;
    const r = await call(t.app, 'POST', '/api/forms', { body: { ...body, items: { ...body.items, 'page-wrong-01': { ...page, condition: { questionId: 5 } } } } });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.[0]).toMatchObject({ path: 'page-wrong-01', rule: 'condition' });
  });
});
