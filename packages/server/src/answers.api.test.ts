import { describe, expect, it } from 'vitest';
import type { Form, Store } from '@portable-forms/core';
import { call, createForm, formBody, ifMatch, makeApp, publish, question, type TestApp } from './testing/app.js';

interface Problem {
  code: string;
  status: number;
  problems?: { path: string; rule: string }[];
}
interface Answer {
  id: string;
  formId: string;
  version: number;
  submittedAt: string;
  values: Record<string, string | string[]>;
  labels?: Record<string, { question: string; answer: string }>;
}
interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
interface PublicForm {
  formId: string;
  version: number;
  status: string;
  form: Form;
  answerSchema: { $schema: string };
}

const FORM = 'form-aaaa-0001';
const OTHER = 'form-bbbb-0002';
const YES = 'opt-yes-0001';
const NO = 'opt-no-00001';

const enjoy = question('q-enjoy-0001', { type: 'radio', label: 'Did you enjoy it?', dataName: 'enjoy', required: true, options: [{ id: YES, label: 'Yes', value: 'yes' }, { id: NO, label: 'No', value: 'no' }] });
const wrong = question('q-wrong-0001', { label: 'What went wrong?', dataName: 'wrong', required: true, condition: { questionId: enjoy.id, op: 'oneOf', values: [NO] } });
const mail = question('q-mail-00001', { type: 'email', label: 'Email', dataName: 'mail' });

async function published(t: TestApp, id = FORM): Promise<Form> {
  const form = await createForm(t.app, formBody(id, [enjoy, wrong, mail]));
  return publish(t.app, id, form.revision);
}

const send = (t: TestApp, answerId: string, values: unknown, over: { formId?: string; version?: number } = {}) =>
  call(t.app, 'POST', `/api/public/forms/${over.formId ?? FORM}/answers`, { body: { id: answerId, version: over.version ?? 1, values } });

const id = (n: number): string => `answer-${String(n).padStart(8, '0')}`;

describe('public form and answers API on the memory store', () => {
  it('T-STO-001: the public form gives the latest published version with its schema', async () => {
    const t = await makeApp();
    await published(t);
    const r = await call(t.app, 'GET', `/api/public/forms/${FORM}`);
    expect(r.status).toBe(200);
    const pub = r.as<PublicForm>();
    expect(pub).toMatchObject({ formId: FORM, version: 1, status: 'published' });
    expect(pub.answerSchema.$schema).toBe('https://json-schema.org/draft/2020-12/schema');
    expect(Object.keys(pub.form.items)).toContain(enjoy.id);
  });

  it('T-FIL-006: a draft form gives E_FORM_NOT_PUBLISHED on fetch and on answer, a missing one E_NOT_FOUND', async () => {
    const t = await makeApp();
    await createForm(t.app, formBody(FORM, [enjoy]));
    const fetched = await call(t.app, 'GET', `/api/public/forms/${FORM}`);
    expect(fetched.status).toBe(409);
    expect(fetched.as<Problem>().code).toBe('E_FORM_NOT_PUBLISHED');
    const answered = await send(t, id(1), { enjoy: 'yes' });
    expect(answered.status).toBe(409);
    expect(answered.as<Problem>().code).toBe('E_FORM_NOT_PUBLISHED');
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
    expect((await call(t.app, 'GET', `/api/public/forms/${OTHER}`)).status).toBe(404);
    expect((await send(t, id(1), { enjoy: 'yes' }, { formId: OTHER })).status).toBe(404);
  });

  it('T-FIL-007: a closed form still shows, and takes no answer (E_FORM_CLOSED)', async () => {
    const t = await makeApp();
    const form = await published(t);
    await call(t.app, 'POST', `/api/forms/${FORM}/close`, { headers: ifMatch(form.revision) });
    const shown = await call(t.app, 'GET', `/api/public/forms/${FORM}`);
    expect(shown.status).toBe(200);
    expect(shown.as<PublicForm>().status).toBe('closed');
    const r = await send(t, id(1), { enjoy: 'yes' });
    expect(r.status).toBe(409);
    expect(r.as<Problem>().code).toBe('E_FORM_CLOSED');
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('T-STO-001: an answer is stored with its version and the time, and the body says so', async () => {
    const t = await makeApp({ now: () => new Date('2027-02-03T04:05:06.000Z') });
    await published(t);
    const r = await send(t, id(1), { enjoy: 'yes', mail: 'ann@example.com' });
    expect(r.status).toBe(201);
    expect(r.as<Answer>()).toEqual({ id: id(1), formId: FORM, version: 1, submittedAt: '2027-02-03T04:05:06.000Z', values: { enjoy: 'yes', mail: 'ann@example.com' } });
    expect((await t.store.get('answers', id(1)))?.formId).toBe(FORM);
  });

  it('T-FIL-002: an answer holds the option values, an option id or a label is refused, and the list shows the labels', async () => {
    const t = await makeApp();
    const age = question('q-age-000001', {
      type: 'checkboxes',
      label: 'Which apply?',
      dataName: 'apply',
      options: [
        { id: 'opt-adult-01', label: '18 or over', value: '18_or_over' },
        { id: 'opt-minor-01', label: 'Under 18', value: 'under_18' },
      ],
    });
    const form = await createForm(t.app, formBody(FORM, [age]));
    await publish(t.app, FORM, form.revision);
    for (const bad of [['opt-adult-01'], ['18 or over'], ['Under 18']]) {
      const r = await send(t, id(1), { apply: bad });
      expect(r.status, JSON.stringify(bad)).toBe(422);
      expect(r.as<Problem>().code).toBe('E_VALIDATION');
    }
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
    expect((await send(t, id(2), { apply: ['18_or_over', 'under_18'] })).status).toBe(201);
    expect((await t.store.get('answers', id(2)))?.doc).toMatchObject({ values: { apply: ['18_or_over', 'under_18'] } });
    const listed = (await call(t.app, 'GET', `/api/forms/${FORM}/answers`)).as<Page<Answer>>().items[0];
    expect(listed?.values).toEqual({ apply: ['18_or_over', 'under_18'] });
    expect(listed?.labels).toEqual({ apply: { question: 'Which apply?', answer: '18 or over, Under 18' } });
  });

  it('T-FIL-005: the same answer id sent twice stores one answer and returns the same body', async () => {
    const t = await makeApp();
    await published(t);
    const first = await send(t, id(1), { enjoy: 'yes' });
    const again = await send(t, id(1), { enjoy: 'yes' });
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.as<Answer>()).toEqual(first.as<Answer>());
    expect((await t.store.list('answers', { limit: 10 })).items).toHaveLength(1);
  });

  it('T-FIL-005: a stored answer sent again after the form was closed gives 200 and the stored answer', async () => {
    const t = await makeApp();
    const form = await published(t);
    const first = await send(t, id(1), { enjoy: 'yes' });
    await call(t.app, 'POST', `/api/forms/${FORM}/close`, { headers: ifMatch(form.revision) });
    const again = await send(t, id(1), { enjoy: 'yes' });
    expect(again.status).toBe(200);
    expect(again.as<Answer>()).toEqual(first.as<Answer>());
    const other = await send(t, id(1), { enjoy: 'no', wrong: 'The soup' });
    expect(other.as<Problem>().code).toBe('E_FORM_CLOSED');
    const fresh = await send(t, id(2), { enjoy: 'yes' });
    expect(fresh.as<Problem>().code).toBe('E_FORM_CLOSED');
    expect((await t.store.list('answers', { limit: 10 })).items).toHaveLength(1);
  });

  it('T-FIL-005: an answer id used again with other values gives E_CONFLICT and the first stays', async () => {
    const t = await makeApp();
    await published(t);
    await send(t, id(1), { enjoy: 'yes' });
    const r = await send(t, id(1), { enjoy: 'no', wrong: 'The soup' });
    expect(r.status).toBe(409);
    expect(r.as<Problem>().code).toBe('E_CONFLICT');
    expect((await t.store.get('answers', id(1)))?.doc).toMatchObject({ values: { enjoy: 'yes' } });
  });

  it('T-FIL-005: an answer id of another form is a conflict, not a read of that answer', async () => {
    const t = await makeApp();
    await published(t);
    await published(t, OTHER);
    await send(t, id(1), { enjoy: 'yes' });
    const r = await send(t, id(1), { enjoy: 'yes' }, { formId: OTHER });
    expect(r.status).toBe(409);
    expect(r.as<Problem>().code).toBe('E_CONFLICT');
  });

  it('T-FRM-007: an answer that arrives while its form is deleted is not left behind', async () => {
    const inner = (await makeApp()).store;
    // The form is deleted after the answer passed the checks and before it is written.
    const racing: Store = {
      ...inner,
      create: async (collection, input) => {
        if (collection === 'answers') await inner.delete('forms', FORM);
        return inner.create(collection, input);
      },
    };
    const t = await makeApp({ store: racing });
    await published(t);
    const r = await send(t, id(1), { enjoy: 'yes' });
    expect(r.status).toBe(404);
    expect(r.as<Problem>().code).toBe('E_NOT_FOUND');
    expect((await inner.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('T-FRM-007: deleting a form removes the form first, then its answers and versions', async () => {
    const t = await makeApp();
    await published(t);
    await send(t, id(1), { enjoy: 'yes' });
    const order: string[] = [];
    const inner = t.store;
    const watched: Store = {
      ...inner,
      delete: async (collection, key) => {
        order.push(collection);
        return inner.delete(collection, key);
      },
    };
    const w = await makeApp({ store: watched });
    expect((await call(w.app, 'DELETE', `/api/forms/${FORM}`)).status).toBe(204);
    expect(order[0]).toBe('forms');
    expect(order).toEqual(expect.arrayContaining(['answers', 'versions']));
    expect((await inner.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('T-FIL-008: an answer for version 1 is stored with version 1 after version 2 was published', async () => {
    const t = await makeApp();
    const one = await published(t);
    const changed = formBody(FORM, [enjoy, wrong, mail, question('q-more-00001', { label: 'More', dataName: 'more' })], { status: 'published', publishedVersion: 1 });
    const saved = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: changed, headers: ifMatch(one.revision) });
    await publish(t.app, FORM, saved.as<Form>().revision);
    expect((await call(t.app, 'GET', `/api/public/forms/${FORM}`)).as<PublicForm>().version).toBe(2);
    const old = await send(t, id(1), { enjoy: 'yes' }, { version: 1 });
    expect(old.status).toBe(201);
    expect(old.as<Answer>().version).toBe(1);
    const late = await send(t, id(2), { enjoy: 'yes', more: 'text' }, { version: 1 });
    expect(late.status).toBe(422);
    expect(late.as<Problem>().code).toBe('E_VALIDATION');
    const fresh = await send(t, id(3), { enjoy: 'yes', more: 'text' }, { version: 2 });
    expect(fresh.as<Answer>().version).toBe(2);
    expect((await send(t, id(4), { enjoy: 'yes' }, { version: 3 })).status).toBe(404);
  });

  it('T-CND-004: an answer to a hidden question gives E_HIDDEN_ANSWER and nothing is stored', async () => {
    const t = await makeApp();
    await published(t);
    const r = await send(t, id(1), { enjoy: 'yes', wrong: 'Sneaky' });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_HIDDEN_ANSWER');
    expect(r.as<Problem>().problems?.[0]?.path).toBe(wrong.id);
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('T-CND-004: a hidden required question is not required, and a shown required one is', async () => {
    const t = await makeApp();
    await published(t);
    expect((await send(t, id(1), { enjoy: 'yes' })).status).toBe(201);
    const missing = await send(t, id(2), { enjoy: 'no' });
    expect(missing.status).toBe(422);
    expect(missing.as<Problem>()).toMatchObject({ code: 'E_VALIDATION' });
    expect(missing.as<Problem>().problems?.map((p) => p.path)).toEqual([wrong.id]);
  });

  it('T-STO-001: every mistake is listed at once', async () => {
    const t = await makeApp();
    await published(t);
    const r = await send(t, id(1), { mail: 'not an email' });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.map((p) => p.path).sort()).toEqual([enjoy.id, mail.id].sort());
  });

  it('T-ANS-001: the list gives answers newest first, each with the labels of its own version', async () => {
    const t = await makeApp();
    const one = await published(t);
    await send(t, id(1), { enjoy: 'yes' });
    const renamed = formBody(FORM, [{ ...enjoy, label: 'Did you like it?' }, wrong, mail], { status: 'published', publishedVersion: 1 });
    const saved = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: renamed, headers: ifMatch(one.revision) });
    await publish(t.app, FORM, saved.as<Form>().revision);
    await send(t, id(2), { enjoy: 'no', wrong: 'Cold' }, { version: 2 });
    const r = await call(t.app, 'GET', `/api/forms/${FORM}/answers`);
    expect(r.status).toBe(200);
    const items = r.as<Page<Answer>>().items;
    expect(items.map((a) => a.id)).toEqual([id(2), id(1)]);
    expect(items[0]?.labels).toEqual({ enjoy: { question: 'Did you like it?', answer: 'No' }, wrong: { question: 'What went wrong?', answer: 'Cold' } });
    expect(items[1]?.labels).toEqual({ enjoy: { question: 'Did you enjoy it?', answer: 'Yes' } });
    expect(items[1]?.values).toEqual({ enjoy: 'yes' });
    expect(r.as<Page<Answer>>().nextCursor).toBeNull();
  });

  it('T-ANS-001: the list of a missing form is E_NOT_FOUND, and a form of another id does not show', async () => {
    const t = await makeApp();
    await published(t);
    await published(t, OTHER);
    await send(t, id(1), { enjoy: 'yes' }, { formId: OTHER });
    expect((await call(t.app, 'GET', `/api/forms/form-zzzz-0009/answers`)).status).toBe(404);
    expect((await call(t.app, 'GET', `/api/forms/${FORM}/answers`)).as<Page<Answer>>().items).toEqual([]);
  });

  it('T-ANS-002: 30 answers with limit 10 come in three pages with no repeat', async () => {
    const t = await makeApp();
    await published(t);
    for (let n = 1; n <= 30; n++) await send(t, id(n), { enjoy: 'yes' });
    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const r = await call(t.app, 'GET', `/api/forms/${FORM}/answers?limit=10${cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`}`);
      const page = r.as<Page<Answer>>();
      seen.push(...page.items.map((a) => a.id));
      cursor = page.nextCursor;
      pages++;
    } while (cursor !== null && pages < 10);
    expect(pages).toBe(3);
    expect(seen).toEqual(Array.from({ length: 30 }, (_, i) => id(30 - i)));
  });

  it('T-ANS-003: deleting one answer removes only that one', async () => {
    const t = await makeApp();
    await published(t);
    await send(t, id(1), { enjoy: 'yes' });
    await send(t, id(2), { enjoy: 'yes' });
    const r = await call(t.app, 'DELETE', `/api/forms/${FORM}/answers/${id(1)}`);
    expect(r.status).toBe(204);
    expect((await call(t.app, 'GET', `/api/forms/${FORM}/answers`)).as<Page<Answer>>().items.map((a) => a.id)).toEqual([id(2)]);
    const again = await call(t.app, 'DELETE', `/api/forms/${FORM}/answers/${id(1)}`);
    expect(again.status).toBe(404);
    expect(again.as<Problem>().code).toBe('E_NOT_FOUND');
  });

  it('T-ANS-003: an answer cannot be deleted through another form', async () => {
    const t = await makeApp();
    await published(t);
    await published(t, OTHER);
    await send(t, id(1), { enjoy: 'yes' });
    const r = await call(t.app, 'DELETE', `/api/forms/${OTHER}/answers/${id(1)}`);
    expect(r.status).toBe(404);
    expect(await t.store.get('answers', id(1))).toBeDefined();
  });

  it('T-SEC-005: a wrong shape of the body or of a value gives a problem, never a 500', async () => {
    const t = await makeApp();
    await published(t);
    const bodies: unknown[] = [
      { id: id(1), version: 1, values: { enjoy: { evil: true } } },
      { id: id(1), version: 1, values: { enjoy: 5 } },
      { id: id(1), version: 1, values: { mail: [{ a: 1 }] } },
      { id: id(1), version: 1, values: 'text' },
      { id: id(1), version: 1, values: [] },
      { id: id(1), version: 1 },
      { id: 'x', version: 1, values: {} },
      { id: id(1), version: 1.5, values: {} },
      { id: id(1), version: 1, values: {}, extra: 1 },
      [],
      'text',
    ];
    for (const body of bodies) {
      const r = await call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { body });
      expect([400, 422], JSON.stringify(body)).toContain(r.status);
      expect(r.type).toContain('application/problem+json');
    }
    expect((await t.store.list('answers', { limit: 10 })).items).toEqual([]);
  });
});
