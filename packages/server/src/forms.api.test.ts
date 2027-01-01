import { describe, expect, it } from 'vitest';
import { addQuestion, createMemoryStore, deleteQuestion, type Form, type Store, type Version } from '@portable-forms/core';
import { call, createForm, formBody, ifMatch, makeApp, publish, question, ROOT, spyStore } from './testing/app.js';

interface Problem {
  type: string;
  title: string;
  status: number;
  code: string;
  problems?: { path: string; rule: string; message?: string }[];
}
interface Page<T> {
  items: T[];
  nextCursor: string | null;
}
interface Summary {
  id: string;
  title: string;
  status: string;
  revision: number;
  answerCount: number;
}

/** The form as a client sends it back: the frozenNames are the store's and a client may leave them out. */
function bare(form: Form): Form {
  const rest: Form = { ...form };
  delete rest.frozenNames;
  return rest;
}

function must<T>(result: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!result.ok) throw new Error(`refused: ${result.code}`);
  return result.value;
}

const A = 'form-aaaa-0001';
const B = 'form-bbbb-0002';
const C = 'form-cccc-0003';

describe('forms API on the memory store', () => {
  it('T-FRM-001: the list gives the newest form first, with answer counts and a cursor over the limit', async () => {
    const { app, store } = await makeApp();
    for (const id of [A, B, C]) await createForm(app, formBody(id));
    await store.create('answers', { id: 'answer-0000001', formId: B, doc: {} });
    await store.create('answers', { id: 'answer-0000002', formId: B, doc: {} });
    const first = await call(app, 'GET', '/api/forms?limit=2');
    expect(first.status).toBe(200);
    const page = first.as<Page<Summary>>();
    expect(page.items.map((s) => s.id)).toEqual([C, B]);
    expect(page.items[1]).toMatchObject({ title: 'Lunch order', status: 'draft', revision: 1, answerCount: 2 });
    expect(page.items[0]?.answerCount).toBe(0);
    expect(page.nextCursor).toEqual(expect.any(String));
    const second = await call(app, 'GET', `/api/forms?limit=2&cursor=${encodeURIComponent(page.nextCursor ?? '')}`);
    expect(second.as<Page<Summary>>().items.map((s) => s.id)).toEqual([A]);
    expect(second.as<Page<Summary>>().nextCursor).toBeNull();
  });

  it('T-FRM-001: a bad limit or cursor gives E_BAD_REQUEST', async () => {
    const { app } = await makeApp();
    for (const query of ['limit=0', 'limit=101', 'limit=x', 'cursor=nonsense']) {
      const r = await call(app, 'GET', `/api/forms?${query}`);
      expect(r.status, query).toBe(400);
      expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
    }
  });

  it('T-FRM-002: create with a client id gives 201, revision 1, draft and no questions', async () => {
    const { app } = await makeApp();
    const r = await call(app, 'POST', '/api/forms', { body: formBody(A) });
    expect(r.status).toBe(201);
    expect(r.headers['etag']).toBe('"1"');
    expect(r.as<Form>()).toMatchObject({ id: A, revision: 1, status: 'draft', formatVersion: 2, root: ROOT });
    expect(r.as<Form>().items[ROOT]).toEqual({ id: ROOT, kind: 'container', children: [] });
    const read = await call(app, 'GET', `/api/forms/${A}`);
    expect(read.status).toBe(200);
    expect(read.headers['etag']).toBe('"1"');
    expect(read.as<Form>()).toEqual(r.as<Form>());
  });

  it('T-FRM-002: a form cannot claim to be published when it is created', async () => {
    const { app } = await makeApp();
    const r = await call(app, 'POST', '/api/forms', { body: formBody(A, [], { status: 'published', publishedVersion: 3 }) });
    expect(r.status).toBe(201);
    expect(r.as<Form>().status).toBe('draft');
    expect(r.as<Form>().publishedVersion).toBeUndefined();
  });

  it('T-FRM-003: the same create again gives 200 and one form, other content gives E_CONFLICT', async () => {
    const { app } = await makeApp();
    const first = await call(app, 'POST', '/api/forms', { body: formBody(A) });
    const again = await call(app, 'POST', '/api/forms', { body: formBody(A) });
    expect(again.status).toBe(200);
    expect(again.as<Form>()).toEqual(first.as<Form>());
    expect((await call(app, 'GET', '/api/forms')).as<Page<Summary>>().items).toHaveLength(1);
    const other = await call(app, 'POST', '/api/forms', { body: formBody(A, [], { title: 'Something else' }) });
    expect(other.status).toBe(409);
    expect(other.as<Problem>().code).toBe('E_CONFLICT');
    expect((await call(app, 'GET', `/api/forms/${A}`)).as<Form>().title).toBe('Lunch order');
  });

  it('T-FRM-004: replace with If-Match "1" stores the form at revision 2', async () => {
    const { app } = await makeApp();
    await createForm(app, formBody(A));
    const next = formBody(A, [question('q-aaaa-0001', { label: 'Name' })], { title: 'New title' });
    const r = await call(app, 'PUT', `/api/forms/${A}`, { body: next, headers: ifMatch(1) });
    expect(r.status).toBe(200);
    expect(r.headers['etag']).toBe('"2"');
    expect(r.as<Form>()).toMatchObject({ revision: 2, title: 'New title' });
    expect((await call(app, 'GET', `/api/forms/${A}`)).as<Form>().items['q-aaaa-0001']).toMatchObject({ label: 'Name' });
  });

  it('T-FRM-004: a save that changes the data name of a published question gives E_VALIDATION and changes nothing', async () => {
    const { app } = await makeApp();
    const q = question('q-aaaa-0001', { label: 'Your email', dataName: 'your_email' });
    const made = await createForm(app, formBody(A, [q]));
    const live = await publish(app, A, made.revision);
    const renamed = { ...live, items: { ...live.items, [q.id]: { ...q, dataName: 'contact_address' } } };
    const r = await call(app, 'PUT', `/api/forms/${A}`, { body: renamed, headers: ifMatch(live.revision) });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_VALIDATION');
    expect(r.as<Problem>().problems?.[0]?.path).toBe(`items.${q.id}.dataName`);
    expect((await call(app, 'GET', `/api/forms/${A}`)).as<Form>()).toMatchObject({ revision: live.revision, items: { [q.id]: { dataName: 'your_email' } } });
    const label = { ...live, items: { ...live.items, [q.id]: { ...q, label: 'Contact address' } } };
    expect((await call(app, 'PUT', `/api/forms/${A}`, { body: label, headers: ifMatch(live.revision) })).status).toBe(200);
  });

  it('T-FRM-004: a question removed in a later version keeps its data name from the older version', async () => {
    const { app } = await makeApp();
    const keep = question('q-aaaa-0001', { label: 'Your email', dataName: 'your_email' });
    const gone = question('q-aaaa-0002', { label: 'Phone', dataName: 'phone' });
    const made = await createForm(app, formBody(A, [keep, gone]));
    const one = await publish(app, A, made.revision);
    const without = { ...one, items: { ...one.items, [ROOT]: { id: ROOT, kind: 'container' as const, children: [keep.id] } } };
    delete (without.items as Record<string, unknown>)[gone.id];
    const saved = await call(app, 'PUT', `/api/forms/${A}`, { body: without, headers: ifMatch(one.revision) });
    expect(saved.status).toBe(200);
    const two = await publish(app, A, saved.as<Form>().revision);
    const back = { ...two, items: { ...two.items, [ROOT]: { id: ROOT, kind: 'container' as const, children: [keep.id, gone.id] }, [gone.id]: { ...gone, dataName: 'phone_number' } } };
    const r = await call(app, 'PUT', `/api/forms/${A}`, { body: back, headers: ifMatch(two.revision) });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.[0]?.path).toBe(`items.${gone.id}.dataName`);
    const same = { ...back, items: { ...back.items, [gone.id]: gone } };
    expect((await call(app, 'PUT', `/api/forms/${A}`, { body: same, headers: ifMatch(two.revision) })).status).toBe(200);
  });

  it('T-FRM-004: the store owns frozenNames: what a client sends on create and on save is ignored, also a bad shape', async () => {
    const { app } = await makeApp();
    const q = question('q-aaaa-0001', { label: 'Your email', dataName: 'your_email' });
    const forged = { 'q-aaaa-0001': { dataName: 'other_name' } };
    const made = await call(app, 'POST', '/api/forms', { body: { ...formBody(A, [q]), frozenNames: forged } });
    expect(made.status).toBe(201);
    expect(made.as<Form>().frozenNames).toBeUndefined();
    const bad = await call(app, 'PUT', `/api/forms/${A}`, { body: { ...formBody(A, [q]), frozenNames: 'nonsense' }, headers: ifMatch(1) });
    expect(bad.status).toBe(200);
    const live = await publish(app, A, bad.as<Form>().revision);
    expect(live.frozenNames).toEqual({ [q.id]: { dataName: 'your_email' } });
    const wider = { ...live, frozenNames: { [q.id]: { dataName: 'other_name' }, 'q-aaaa-0002': { dataName: 'extra' } } };
    const r = await call(app, 'PUT', `/api/forms/${A}`, { body: wider, headers: ifMatch(live.revision) });
    expect(r.status).toBe(200);
    expect(r.as<Form>().frozenNames).toEqual({ [q.id]: { dataName: 'your_email' } });
    const gone = await call(app, 'PUT', `/api/forms/${A}`, { body: { ...r.as<Form>(), frozenNames: {} }, headers: ifMatch(r.as<Form>().revision) });
    expect(gone.as<Form>().frozenNames).toEqual({ [q.id]: { dataName: 'your_email' } });
  });

  it('T-FRM-004: publish writes frozenNames into the form and not into the version, and a later publish keeps the names of deleted questions', async () => {
    const { app } = await makeApp();
    const keep = question('q-aaaa-0001', { label: 'Your email', dataName: 'your_email' });
    const gone = question('q-aaaa-0002', { label: 'Phone', dataName: 'phone' });
    const made = await createForm(app, formBody(A, [keep, gone]));
    const one = await publish(app, A, made.revision);
    expect(one.frozenNames).toEqual({ [keep.id]: { dataName: 'your_email' }, [gone.id]: { dataName: 'phone' } });
    expect((await call(app, 'GET', `/api/forms/${A}`)).as<Form>().frozenNames).toEqual(one.frozenNames);
    const version = (await call(app, 'GET', `/api/forms/${A}/versions/1`)).as<Version>();
    expect(version.form.frozenNames).toBeUndefined();
    const without = must(deleteQuestion(one, gone.id));
    const saved = await call(app, 'PUT', `/api/forms/${A}`, { body: without, headers: ifMatch(one.revision) });
    const two = await publish(app, A, saved.as<Form>().revision);
    expect(two.frozenNames).toEqual(one.frozenNames);
    expect((await call(app, 'GET', `/api/forms/${A}/versions/2`)).as<Version>().form.frozenNames).toBeUndefined();
  });

  it('T-FRM-004: a save of a published form does not read the versions, it checks the stored frozenNames', async () => {
    const spy = spyStore(createMemoryStore());
    const { app } = await makeApp({ store: spy.store });
    const q = question('q-aaaa-0001', { label: 'Your email', dataName: 'your_email' });
    const made = await createForm(app, formBody(A, [q]));
    const live = await publish(app, A, made.revision);
    spy.collections.clear();
    const saved = await call(app, 'PUT', `/api/forms/${A}`, { body: { ...live, title: 'Other title' }, headers: ifMatch(live.revision) });
    expect(saved.status).toBe(200);
    const renamed = { ...live, items: { ...live.items, [q.id]: { ...q, dataName: 'contact_address' } } };
    expect((await call(app, 'PUT', `/api/forms/${A}`, { body: renamed, headers: ifMatch(saved.as<Form>().revision) })).status).toBe(422);
    // The save keeps a history entry since Part 2. The versions are still not read.
    expect([...spy.collections].sort()).toEqual(['forms', 'history']);
  });

  it('T-FRM-004: a deleted question that returns with another name is refused from frozenNames alone, also when no version is left to read', async () => {
    const { app, store } = await makeApp();
    const keep = question('q-aaaa-0001', { label: 'Your email', dataName: 'your_email' });
    const gone = question('q-aaaa-0002', { label: 'Phone', dataName: 'phone' });
    const made = await createForm(app, formBody(A, [keep, gone]));
    const one = await publish(app, A, made.revision);
    const saved = await call(app, 'PUT', `/api/forms/${A}`, { body: must(deleteQuestion(one, gone.id)), headers: ifMatch(one.revision) });
    const two = await publish(app, A, saved.as<Form>().revision);
    for (const n of [1, 2]) await store.delete('versions', `${A}:${n}`);
    const back = { ...bare(two), items: { ...two.items, [ROOT]: { id: ROOT, kind: 'container' as const, children: [keep.id, gone.id] }, [gone.id]: { ...gone, dataName: 'phone_number' } } };
    const r = await call(app, 'PUT', `/api/forms/${A}`, { body: back, headers: ifMatch(two.revision) });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_VALIDATION');
    expect(r.as<Problem>().problems?.[0]).toMatchObject({ path: `items.${gone.id}.dataName`, rule: 'frozen' });
    const same = { ...back, items: { ...back.items, [gone.id]: gone } };
    expect((await call(app, 'PUT', `/api/forms/${A}`, { body: same, headers: ifMatch(two.revision) })).status).toBe(200);
  });

  it('T-FRM-004: a new question with the label of a deleted one gets the next free name, and another id cannot take the frozen name', async () => {
    const { app } = await makeApp();
    const mail = question('q-aaaa-0001', { label: 'Mail', dataName: 'mail' });
    const made = await createForm(app, formBody(A, [mail]));
    const one = await publish(app, A, made.revision);
    const emptied = await call(app, 'PUT', `/api/forms/${A}`, { body: must(deleteQuestion(one, mail.id)), headers: ifMatch(one.revision) });
    const two = await publish(app, A, emptied.as<Form>().revision);
    const added = must(addQuestion(two, { type: 'shortText', label: 'Mail' }));
    expect(added.form.items[added.id]).toMatchObject({ dataName: 'mail_2' });
    const ok = await call(app, 'PUT', `/api/forms/${A}`, { body: added.form, headers: ifMatch(two.revision) });
    expect(ok.status).toBe(200);
    const steal = { ...bare(added.form), items: { ...added.form.items, [added.id]: { ...(added.form.items[added.id] as object), dataName: 'mail' } } };
    const r = await call(app, 'PUT', `/api/forms/${A}`, { body: steal, headers: ifMatch(ok.as<Form>().revision) });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().problems?.[0]?.rule).toBe('frozen');
    const stored = await call(app, 'GET', `/api/forms/${A}`);
    expect(stored.status).toBe(200);
    expect(stored.as<Form>()).toMatchObject({ revision: ok.as<Form>().revision, items: { [added.id]: { dataName: 'mail_2' } } });
  });

  it('T-FRM-005: a stale revision gives 409 E_CONFLICT and a missing one gives 428, the stored form stays', async () => {
    const { app } = await makeApp();
    await createForm(app, formBody(A));
    await call(app, 'PUT', `/api/forms/${A}`, { body: formBody(A, [], { title: 'Second saver waits' }), headers: ifMatch(1) });
    const stale = await call(app, 'PUT', `/api/forms/${A}`, { body: formBody(A, [], { title: 'Lost' }), headers: ifMatch(1) });
    expect(stale.status).toBe(409);
    expect(stale.type).toContain('application/problem+json');
    expect(stale.as<Problem>()).toMatchObject({ code: 'E_CONFLICT', status: 409 });
    const none = await call(app, 'PUT', `/api/forms/${A}`, { body: formBody(A, [], { title: 'Lost' }) });
    expect(none.status).toBe(428);
    expect(none.as<Problem>().code).toBe('E_PRECONDITION_REQUIRED');
    const kept = (await call(app, 'GET', `/api/forms/${A}`)).as<Form>();
    expect(kept).toMatchObject({ revision: 2, title: 'Second saver waits' });
  });

  it('T-FRM-005: an If-Match that is not a quoted number gives E_BAD_REQUEST', async () => {
    const { app } = await makeApp();
    await createForm(app, formBody(A));
    for (const value of ['1', '"x"', '*', '"1", "2"']) {
      const r = await call(app, 'PUT', `/api/forms/${A}`, { body: formBody(A), headers: { 'if-match': value } });
      expect(r.status, value).toBe(400);
      expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
    }
  });

  it('T-FRM-005: replace cannot change the id, the status or the published version', async () => {
    const { app } = await makeApp();
    await createForm(app, formBody(A));
    const wrongId = await call(app, 'PUT', `/api/forms/${A}`, { body: formBody(B), headers: ifMatch(1) });
    expect(wrongId.status).toBe(422);
    expect(wrongId.as<Problem>().code).toBe('E_VALIDATION');
    const faked = await call(app, 'PUT', `/api/forms/${A}`, { body: formBody(A, [], { status: 'closed', publishedVersion: 7 }), headers: ifMatch(1) });
    expect(faked.status).toBe(200);
    expect(faked.as<Form>().status).toBe('draft');
    expect(faked.as<Form>().publishedVersion).toBeUndefined();
  });

  it('T-FRM-005: a form that breaks a rule is refused with every problem listed', async () => {
    const { app } = await makeApp();
    const bad = formBody(A, [], { title: '' });
    const r = await call(app, 'POST', '/api/forms', { body: { ...bad, surprise: true } });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_VALIDATION');
    expect(r.as<Problem>().problems?.map((p) => p.path)).toEqual(expect.arrayContaining(['title', 'surprise']));
    expect((await call(app, 'GET', `/api/forms/${A}`)).status).toBe(404);
  });

  it('T-FRM-005: a missing form gives E_NOT_FOUND, also for an id that cannot exist', async () => {
    const { app } = await makeApp();
    for (const id of [A, 'x', 'a%20b']) {
      const r = await call(app, 'GET', `/api/forms/${id}`);
      expect(r.status, id).toBe(404);
      expect(r.as<Problem>().code).toBe('E_NOT_FOUND');
    }
    const put = await call(app, 'PUT', `/api/forms/${A}`, { body: formBody(A), headers: ifMatch(1) });
    expect(put.status).toBe(404);
  });

  it('T-FRM-006: publishing twice with a change between gives versions 1 and 2, version 1 stays as it was', async () => {
    const { app } = await makeApp();
    const first = await createForm(app, formBody(A, [question('q-aaaa-0001', { label: 'Name' })]));
    const one = await publish(app, A, first.revision);
    expect(one).toMatchObject({ status: 'published', publishedVersion: 1, revision: 2 });
    const changed = formBody(A, [question('q-aaaa-0001', { label: 'Full name' })], { status: 'published', publishedVersion: 1 });
    const saved = await call(app, 'PUT', `/api/forms/${A}`, { body: changed, headers: ifMatch(one.revision) });
    expect(saved.status).toBe(200);
    expect(saved.as<Form>()).toMatchObject({ status: 'published', publishedVersion: 1 });
    const two = await publish(app, A, saved.as<Form>().revision);
    expect(two.publishedVersion).toBe(2);
    const list = (await call(app, 'GET', `/api/forms/${A}/versions`)).as<Page<Version>>();
    expect(list.items.map((v) => v.version)).toEqual([2, 1]);
    const v1 = (await call(app, 'GET', `/api/forms/${A}/versions/1`)).as<Version>();
    expect(v1.form.items['q-aaaa-0001']).toMatchObject({ label: 'Name' });
    expect(v1.answerSchema).toMatchObject({ $schema: 'https://json-schema.org/draft/2020-12/schema' });
    const v2 = (await call(app, 'GET', `/api/forms/${A}/versions/2`)).as<Version>();
    expect(v2.form.items['q-aaaa-0001']).toMatchObject({ label: 'Full name' });
    expect((await call(app, 'GET', `/api/forms/${A}/versions/3`)).status).toBe(404);
  });

  it('T-FRM-006: publish needs the current revision', async () => {
    const { app } = await makeApp();
    await createForm(app, formBody(A));
    const none = await call(app, 'POST', `/api/forms/${A}/publish`);
    expect(none.status).toBe(428);
    const stale = await call(app, 'POST', `/api/forms/${A}/publish`, { headers: ifMatch(5) });
    expect(stale.status).toBe(409);
    expect(stale.as<Problem>().code).toBe('E_CONFLICT');
    expect((await call(app, 'GET', `/api/forms/${A}`)).as<Form>()).toMatchObject({ status: 'draft', revision: 1 });
    expect((await call(app, 'GET', `/api/forms/${A}/versions`)).as<Page<Version>>().items).toEqual([]);
  });

  it('T-FRM-007: publishing a form with a broken condition gives E_VALIDATION naming the question', async () => {
    const { app } = await makeApp();
    const first = question('q-aaaa-0001', { label: 'Shown by the later one', condition: { questionId: 'q-aaaa-0002', op: 'given' } });
    const later = question('q-aaaa-0002', { label: 'Later' });
    const form = await createForm(app, formBody(A, [first, later]));
    const r = await call(app, 'POST', `/api/forms/${A}/publish`, { headers: ifMatch(form.revision) });
    expect(r.status).toBe(422);
    const problem = r.as<Problem>();
    expect(problem.code).toBe('E_VALIDATION');
    expect(problem.problems?.[0]?.path).toBe('q-aaaa-0001');
    expect(problem.problems?.[0]?.message).toContain('Shown by the later one');
    expect((await call(app, 'GET', `/api/forms/${A}/versions`)).as<Page<Version>>().items).toEqual([]);
    expect((await call(app, 'GET', `/api/forms/${A}`)).as<Form>().status).toBe('draft');
  });

  it('T-FRM-014: publishing a choice with fewer than 2 options with a text gives E_VALIDATION and publishes nothing', async () => {
    const { app } = await makeApp();
    const choice = question('q-aaaa-0001', {
      type: 'radio',
      label: 'Will you come?',
      dataName: 'come',
      options: [
        { id: 'opt-a-0001', value: 'yes', label: 'Yes' },
        { id: 'opt-b-0001', value: 'option_2', label: 'Option 2' },
      ],
    });
    const form = await createForm(app, formBody(A, [choice]));
    const r = await call(app, 'POST', `/api/forms/${A}/publish`, { headers: ifMatch(form.revision) });
    expect(r.status).toBe(422);
    const problem = r.as<Problem>();
    expect(problem.code).toBe('E_VALIDATION');
    expect(problem.problems?.map((p) => [p.path, p.message])).toEqual([['q-aaaa-0001', 'Question 1 needs at least 2 options.']]);
    expect((await call(app, 'GET', `/api/forms/${A}/versions`)).as<Page<Version>>().items).toEqual([]);
    expect((await call(app, 'GET', `/api/forms/${A}`)).as<Form>().status).toBe('draft');
  });

  it('T-FRM-008: close works on a published form and gives E_FORM_NOT_PUBLISHED on a draft', async () => {
    const { app } = await makeApp();
    await createForm(app, formBody(A));
    const draft = await call(app, 'POST', `/api/forms/${A}/close`, { headers: ifMatch(1) });
    expect(draft.status).toBe(409);
    expect(draft.as<Problem>().code).toBe('E_FORM_NOT_PUBLISHED');
    const published = await publish(app, A, 1);
    const closed = await call(app, 'POST', `/api/forms/${A}/close`, { headers: ifMatch(published.revision) });
    expect(closed.status).toBe(200);
    expect(closed.as<Form>()).toMatchObject({ status: 'closed', revision: published.revision + 1 });
    expect((await call(app, 'GET', `/api/forms/${A}`)).as<Form>().status).toBe('closed');
    const missing = await call(app, 'POST', `/api/forms/${B}/close`, { headers: ifMatch(1) });
    expect(missing.status).toBe(404);
  });

  it('T-FRM-009: deleting a form removes its versions and answers, a second delete gives E_NOT_FOUND', async () => {
    const { app, store } = await makeApp();
    await createForm(app, formBody(A));
    await createForm(app, formBody(B));
    await publish(app, A, 1);
    await store.create('answers', { id: 'answer-0000001', formId: A, doc: {} });
    await store.create('answers', { id: 'answer-0000002', formId: A, doc: {} });
    await store.create('answers', { id: 'answer-0000003', formId: B, doc: {} });
    const r = await call(app, 'DELETE', `/api/forms/${A}`);
    expect(r.status).toBe(204);
    expect(r.text).toBe('');
    expect((await call(app, 'GET', `/api/forms/${A}`)).status).toBe(404);
    expect((await store.list('answers', { limit: 10, formId: A })).items).toEqual([]);
    expect((await store.list('versions', { limit: 10, formId: A })).items).toEqual([]);
    expect((await store.list('answers', { limit: 10, formId: B })).items).toHaveLength(1);
    expect((await call(app, 'GET', `/api/forms/${B}`)).status).toBe(200);
    const again = await call(app, 'DELETE', `/api/forms/${A}`);
    expect(again.status).toBe(404);
    expect(again.as<Problem>().code).toBe('E_NOT_FOUND');
  });

  it('T-FRM-009: a delete that stopped halfway can be repeated and then removes the rest', async () => {
    const inner = (await makeApp()).store;
    let failOnce = true;
    const flaky: Store = {
      ...inner,
      delete: async (collection, key) => {
        if (collection === 'answers' && failOnce) {
          failOnce = false;
          throw new Error('the store stopped');
        }
        return inner.delete(collection, key);
      },
    };
    const { app } = await makeApp({ store: flaky });
    await createForm(app, formBody(A));
    await publish(app, A, 1);
    await inner.create('answers', { id: 'answer-0000001', formId: A, doc: {} });
    await inner.create('answers', { id: 'answer-0000002', formId: A, doc: {} });
    expect((await call(app, 'DELETE', `/api/forms/${A}`)).status).toBe(500);
    expect((await inner.list('answers', { limit: 10, formId: A })).items.length).toBeGreaterThan(0);
    const again = await call(app, 'DELETE', `/api/forms/${A}`);
    expect(again.status).toBe(204);
    expect((await inner.list('answers', { limit: 10, formId: A })).items).toEqual([]);
    expect((await inner.list('versions', { limit: 10, formId: A })).items).toEqual([]);
    expect((await call(app, 'DELETE', `/api/forms/${A}`)).status).toBe(404);
  });

  it('T-QST-009: 101 questions give E_LIMIT on create and on replace, 100 are fine', async () => {
    const { app } = await makeApp();
    const many = (n: number): ReturnType<typeof question>[] => Array.from({ length: n }, (_, i) => question(`q-many-${String(i + 1).padStart(4, '0')}`, { dataName: `question_${i + 1}` }));
    const refused = await call(app, 'POST', '/api/forms', { body: formBody(A, many(101)) });
    expect(refused.status).toBe(422);
    expect(refused.as<Problem>().code).toBe('E_LIMIT');
    expect((await call(app, 'GET', `/api/forms/${A}`)).status).toBe(404);
    const made = await call(app, 'POST', '/api/forms', { body: formBody(A, many(100)) });
    expect(made.status).toBe(201);
    const replaced = await call(app, 'PUT', `/api/forms/${A}`, { body: formBody(A, many(101)), headers: ifMatch(1) });
    expect(replaced.status).toBe(422);
    expect(replaced.as<Problem>().code).toBe('E_LIMIT');
  });

  it('T-FRM-005: every error is one problem shape with a fixed code and no detail of the program', async () => {
    const { app } = await makeApp();
    const r = await call(app, 'GET', `/api/forms/${A}`);
    expect(r.type).toContain('application/problem+json');
    const problem = r.as<Problem>();
    expect(problem).toMatchObject({ type: 'about:blank', status: 404, code: 'E_NOT_FOUND' });
    expect(Object.keys(problem).sort()).toEqual(['code', 'detail', 'status', 'title', 'type']);
  });
});
