import { describe, expect, it } from 'vitest';
import { createMemoryStore, type Form } from '@portable-forms/core';
import { call, createForm, formBody, ifMatch, makeApp, publish, question, spyStore, type TestApp } from './testing/app.js';

interface Problem {
  code: string;
  status: number;
  problems?: { path: string; rule: string }[];
}
interface PublicForm {
  status: string;
  closedReason?: string;
  closesAt?: string;
  form: Form;
}

const FORM = 'form-aaaa-0001';
const START = Date.parse('2030-01-01T10:00:00Z');
const name = question('q-name-00001', { label: 'Name', dataName: 'name', required: true });
const id = (n: number): string => `answer-${String(n).padStart(8, '0')}`;

async function clocked(): Promise<TestApp & { set(ms: number): void }> {
  let time = START;
  const t = await makeApp({ now: () => new Date(time) });
  return { ...t, set: (ms) => void (time = ms) };
}

const send = (t: TestApp, n: number, extra: Record<string, unknown> = {}) =>
  call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: id(n), version: 1, values: { name: `Person ${n}` }, ...extra } });

async function livePut(t: TestApp, form: Form, over: Record<string, unknown>): Promise<Form> {
  const r = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: { ...form, ...over }, headers: ifMatch(form.revision) });
  if (r.status !== 200) throw new Error(`save failed: ${r.status} ${r.text}`);
  return r.as<Form>();
}

describe('closing date and response limit in the API', () => {
  it('T-CLS-006: a closing date and a limit are saved, read back, and a value of the wrong shape is refused before any store call', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [name]));
    const saved = await livePut(t, made, { closesAt: '2031-03-03T12:00:00.000Z', maxAnswers: 25 });
    expect(saved).toMatchObject({ closesAt: '2031-03-03T12:00:00.000Z', maxAnswers: 25 });
    expect((await call(t.app, 'GET', `/api/forms/${FORM}`)).as<Form>()).toMatchObject({ closesAt: '2031-03-03T12:00:00.000Z', maxAnswers: 25 });
    const bad: Record<string, unknown>[] = [
      { closesAt: 'tomorrow' }, { closesAt: '1999-12-31T23:59:59.000Z' }, { closesAt: '2100-01-01T00:00:01.000Z' }, { closesAt: 20300101 }, { closesAt: { a: 1 } },
      { maxAnswers: 0 }, { maxAnswers: 10001 }, { maxAnswers: 1.5 }, { maxAnswers: '5' }, { maxAnswers: null },
    ];
    for (const over of bad) {
      const r = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: { ...saved, ...over }, headers: ifMatch(saved.revision) });
      expect(r.status, JSON.stringify(over)).toBe(422);
      expect(r.as<Problem>().code).toBe('E_VALIDATION');
    }
    expect((await t.store.get('forms', FORM))?.revision).toBe(saved.revision);
  });

  it('T-CLS-006: text with a NUL character in a closing date is refused before the store', async () => {
    const spy = spyStore(createMemoryStore());
    const t = await makeApp({ store: spy.store });
    const r = await call(t.app, 'POST', '/api/forms', { body: { ...formBody(FORM), closesAt: '2031-03-03T12:00:00.000Z\u0000' } });
    expect(r.status).toBe(400);
    expect(spy.calls).toEqual([]);
  });

  it('T-CLS-001: the closing date is not part of a version or of the public copy, and it is set without publishing again', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [name], { closesAt: '2031-03-03T12:00:00.000Z', maxAnswers: 5 }));
    const live = await publish(t.app, FORM, made.revision);
    expect(live).toMatchObject({ closesAt: '2031-03-03T12:00:00.000Z', maxAnswers: 5 });
    const version = (await call(t.app, 'GET', `/api/forms/${FORM}/versions/1`)).as<{ form: Form }>();
    expect(version.form.closesAt).toBeUndefined();
    expect(version.form.maxAnswers).toBeUndefined();
    const pub = (await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<PublicForm>();
    expect(pub.form.closesAt).toBeUndefined();
    expect(pub.form.maxAnswers).toBeUndefined();
    expect(JSON.stringify(pub)).not.toContain('answerCount');
  });

  it('T-CLS-001: after the closing date a new answer is E_FORM_CLOSED, a stored answer sent again is returned, and the public form says why', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [name], { closesAt: '2030-01-01T11:00:00.000Z' }));
    await publish(t.app, FORM, made.revision);
    expect((await send(t, 1)).status).toBe(201);
    const open = (await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<PublicForm>();
    expect(open).toMatchObject({ status: 'published', closesAt: '2030-01-01T11:00:00.000Z' });
    expect(open.closedReason).toBeUndefined();
    t.set(Date.parse('2030-01-01T11:00:00.000Z'));
    const late = await send(t, 2);
    expect(late.status).toBe(409);
    expect(late.as<Problem>().code).toBe('E_FORM_CLOSED');
    expect((await t.store.get('answers', id(2)))).toBeUndefined();
    expect((await send(t, 1)).status).toBe(200);
    const closed = (await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<PublicForm>();
    expect(closed).toMatchObject({ status: 'closed', closedReason: 'date' });
  });

  it('T-CLS-001: a date set later on a published form takes effect at once and removing it opens the form again', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [name]));
    const live = await publish(t.app, FORM, made.revision);
    const dated = await livePut(t, live, { closesAt: '2030-01-01T09:00:00.000Z' });
    expect((await send(t, 1)).status).toBe(409);
    const without: Record<string, unknown> = { ...dated };
    delete without['closesAt'];
    await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: without, headers: ifMatch(dated.revision) });
    expect((await send(t, 1)).status).toBe(201);
  });

  it('T-FIL-007: closed by the designer is reported as closed, before the date and the limit', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [name], { closesAt: '2030-01-01T09:00:00.000Z', maxAnswers: 1 }));
    const live = await publish(t.app, FORM, made.revision);
    await call(t.app, 'POST', `/api/forms/${FORM}/close`, { headers: ifMatch(live.revision) });
    expect((await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<PublicForm>()).toMatchObject({ status: 'closed', closedReason: 'closed' });
    const r = await send(t, 1);
    expect(r.status).toBe(409);
    expect(r.as<Problem>().code).toBe('E_FORM_CLOSED');
  });

  it('T-CLS-002: when the limit is reached a new answer is E_LIMIT, a stored one sent again is returned, and deleting one frees a place', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [name], { maxAnswers: 2 }));
    await publish(t.app, FORM, made.revision);
    expect((await send(t, 1)).status).toBe(201);
    expect((await send(t, 2)).status).toBe(201);
    const full = await send(t, 3);
    expect(full.status).toBe(422);
    expect(full.as<Problem>().code).toBe('E_LIMIT');
    expect(await t.store.get('answers', id(3))).toBeUndefined();
    expect((await send(t, 2)).status).toBe(200);
    const pub = (await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<PublicForm>();
    expect(pub).toMatchObject({ status: 'closed', closedReason: 'limit' });
    expect(JSON.stringify(pub)).not.toMatch(/answerCount|"count"/);
    expect((await call(t.app, 'DELETE', `/api/forms/${FORM}/answers/${id(1)}`)).status).toBe(204);
    expect((await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<PublicForm>().status).toBe('published');
    expect((await send(t, 3)).status).toBe(201);
    expect((await send(t, 4)).status).toBe(422);
  });

  it('T-CLS-002: raising the limit on a published form takes effect without publishing', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [name], { maxAnswers: 1 }));
    const live = await publish(t.app, FORM, made.revision);
    await send(t, 1);
    expect((await send(t, 2)).status).toBe(422);
    await livePut(t, live, { maxAnswers: 3 });
    expect((await send(t, 2)).status).toBe(201);
  });

  it('T-CLS-003: two answers for the last place at the same time keep one and refuse the other with E_LIMIT', async () => {
    for (let round = 0; round < 5; round++) {
      const t = await clocked();
      const made = await createForm(t.app, formBody(FORM, [name], { maxAnswers: 1 }));
      await publish(t.app, FORM, made.revision);
      const replies = await Promise.all([send(t, 1), send(t, 2), send(t, 3)]);
      expect(replies.map((r) => r.status).sort(), `round ${round}`).toEqual([201, 422, 422]);
      expect(replies.filter((r) => r.status === 422).every((r) => r.as<Problem>().code === 'E_LIMIT')).toBe(true);
      const stored = await t.store.list('answers', { limit: 10, formId: FORM });
      expect(stored.items).toHaveLength(1);
    }
  });

  it('T-CLS-001: a draft is still not published, whatever the limit says', async () => {
    const t = await clocked();
    await createForm(t.app, formBody(FORM, [name], { closesAt: '2031-01-01T09:00:00.000Z', maxAnswers: 1 }));
    const r = await send(t, 1);
    expect(r.as<Problem>().code).toBe('E_FORM_NOT_PUBLISHED');
    const draft = await call(t.app, 'GET', `/api/public/forms/${FORM}`);
    expect(draft.as<Problem>().code).toBe('E_FORM_NOT_PUBLISHED');
  });
});
