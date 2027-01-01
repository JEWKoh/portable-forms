import { describe, expect, it } from 'vitest';
import { createMemoryStore, type Form, type Store } from '@portable-forms/core';
import { call, createForm, formBody, ifMatch, makeApp, publish, question, type TestApp } from './testing/app.js';

interface Problem {
  code: string;
  status: number;
}
interface Summary {
  id: string;
  formId: string;
  kind: string;
  startedAt: string;
  at: string;
  summary: string[];
  version?: number;
  restoredFrom?: string;
  closed: boolean;
  form?: Form;
}
interface Entry extends Summary {
  form: Form;
}
interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

const FORM = 'form-aaaa-0001';
const OTHER = 'form-bbbb-0002';
const MINUTE = 60_000;
const START = Date.parse('2030-01-01T10:00:00Z');

/** An app with a clock the test moves by hand. */
async function clocked(over: { store?: Store } = {}): Promise<TestApp & { at(minutes: number): void }> {
  let time = START;
  const t = await makeApp({ ...over, now: () => new Date(time) });
  return { ...t, at: (minutes) => void (time = START + minutes * MINUTE) };
}

const history = async (t: TestApp, id = FORM, query = ''): Promise<Page<Summary>> => (await call(t.app, 'GET', `/api/forms/${id}/history${query}`)).as<Page<Summary>>();

async function save(t: TestApp, form: Form, changes: Partial<Form>): Promise<Form> {
  const r = await call(t.app, 'PUT', `/api/forms/${form.id}`, { body: { ...form, ...changes }, headers: ifMatch(form.revision) });
  if (r.status !== 200) throw new Error(`save failed: ${r.status} ${r.text}`);
  return r.as<Form>();
}

/** A store that refuses every call on the history collection. */
function historyFails(inner: Store): Store {
  const refuse = (name: string): Promise<never> => Promise.reject(new Error(`history ${name} failed`));
  return {
    get: (c, id) => (c === 'history' ? refuse('get') : inner.get(c, id)),
    create: (c, input) => (c === 'history' ? refuse('create') : inner.create(c, input)),
    replace: (c, id, rev, doc) => (c === 'history' ? refuse('replace') : inner.replace(c, id, rev, doc)),
    delete: (c, id) => (c === 'history' ? refuse('delete') : inner.delete(c, id)),
    list: (c, options) => (c === 'history' ? refuse('list') : inner.list(c, options)),
  };
}

describe('history API on the memory store', () => {
  it('T-HIS-004: create, save and publish write entries, newest first, and the list holds no snapshot', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]));
    t.at(1);
    const saved = await save(t, made, { title: 'Lunch orders' });
    t.at(2);
    await publish(t.app, FORM, saved.revision);
    const page = await history(t);
    expect(page.items.map((e) => e.kind)).toEqual(['publish', 'edit', 'create']);
    expect(page.items[0]).toMatchObject({ formId: FORM, version: 1, closed: true });
    expect(page.items[0]?.summary).toEqual(['Published version 1']);
    expect(page.items[1]?.closed).toBe(true);
    expect(page.items[2]?.summary).toEqual(['Form created']);
    for (const item of page.items) expect(item.form).toBeUndefined();
    expect(page.nextCursor).toBeNull();
  });

  it('T-HIS-004: saves less than ten minutes apart are one entry that keeps its start, a later save is a new entry', async () => {
    const t = await clocked();
    let form = await createForm(t.app, formBody(FORM));
    t.at(1);
    form = await save(t, form, { title: 'One' });
    t.at(6);
    form = await save(t, form, { title: 'Two' });
    let page = await history(t);
    expect(page.items.map((e) => e.kind)).toEqual(['edit', 'create']);
    expect(page.items[0]).toMatchObject({ startedAt: new Date(START + MINUTE).toISOString(), at: new Date(START + 6 * MINUTE).toISOString(), closed: false });
    t.at(16);
    await save(t, form, { title: 'Three' });
    page = await history(t);
    expect(page.items.map((e) => e.kind)).toEqual(['edit', 'edit', 'create']);
  });

  it('T-HIS-004: the list is paged with a cursor and a bad limit or cursor is E_BAD_REQUEST', async () => {
    const t = await clocked();
    let form = await createForm(t.app, formBody(FORM));
    for (let n = 1; n <= 3; n++) {
      t.at(n * 11);
      form = await save(t, form, { title: `Title ${n}` });
    }
    const first = await history(t, FORM, '?limit=3');
    expect(first.items).toHaveLength(3);
    expect(first.nextCursor).toEqual(expect.any(String));
    const second = await history(t, FORM, `?limit=3&cursor=${encodeURIComponent(first.nextCursor ?? '')}`);
    expect(second.items).toHaveLength(1);
    expect(second.items[0]?.kind).toBe('create');
    expect(second.nextCursor).toBeNull();
    for (const query of ['limit=0', 'limit=101', 'cursor=nonsense']) {
      const r = await call(t.app, 'GET', `/api/forms/${FORM}/history?${query}`);
      expect(r.status, query).toBe(400);
      expect(r.as<Problem>().code).toBe('E_BAD_REQUEST');
    }
  });

  it('T-HIS-004: an entry is read with its snapshot, a snapshot has no frozen names or published version, and a wrong id is not found', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]));
    t.at(1);
    await publish(t.app, FORM, made.revision);
    const page = await history(t);
    const entry = (await call(t.app, 'GET', `/api/forms/${FORM}/history/${page.items[0]?.id}`)).as<Entry>();
    expect(entry.kind).toBe('publish');
    expect(entry.form.id).toBe(FORM);
    expect(entry.form.frozenNames).toBeUndefined();
    expect(entry.form.publishedVersion).toBeUndefined();
    expect(Object.keys(entry.form.items)).toContain('q-aaaa-0001');
    for (const path of [`/api/forms/${FORM}/history/entry-nothing-01`, `/api/forms/${FORM}/history/x`, `/api/forms/form-zzzz-0009/history`, `/api/forms/form-zzzz-0009/history/entry-nothing-01`]) {
      const r = await call(t.app, 'GET', path);
      expect(r.status, path).toBe(404);
      expect(r.as<Problem>().code).toBe('E_NOT_FOUND');
    }
  });

  it('T-HIS-004: an entry of another form is not found under this form', async () => {
    const t = await clocked();
    await createForm(t.app, formBody(FORM));
    await createForm(t.app, formBody(OTHER));
    const theirs = (await history(t, OTHER)).items[0]?.id ?? '';
    expect((await call(t.app, 'GET', `/api/forms/${FORM}/history/${theirs}`)).status).toBe(404);
    const restore = await call(t.app, 'POST', `/api/forms/${FORM}/history/${theirs}/restore`, { headers: ifMatch(1) });
    expect(restore.status).toBe(404);
  });

  it('T-HIS-004: a form made with Part 1 (format 1, no history) opens and has an empty history, the first save adds its earlier state and the first entry', async () => {
    const t = await clocked();
    await t.store.create('forms', { id: FORM, doc: { ...formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]), revision: 1, createdAt: '2029-01-01T00:00:00.000Z', updatedAt: '2029-01-01T00:00:00.000Z' } });
    const read = await call(t.app, 'GET', `/api/forms/${FORM}`);
    expect(read.status).toBe(200);
    expect(read.as<Form>().formatVersion).toBe(2);
    const empty = await call(t.app, 'GET', `/api/forms/${FORM}/history`);
    expect(empty.status).toBe(200);
    expect(empty.as<Page<Summary>>()).toEqual({ items: [], nextCursor: null });
    await save(t, read.as<Form>(), { title: 'Renamed' });
    expect((await history(t)).items.map((e) => e.kind)).toEqual(['edit', 'edit']);
  });

  it('T-HIS-011: the first save of a form made before Part 2 keeps its earlier state as the first entry, and the words name only the change', async () => {
    const t = await clocked();
    const stored = { ...formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' }), question('q-aaaa-0002', { dataName: 'side' })]), revision: 1, createdAt: '2029-01-01T00:00:00.000Z', updatedAt: '2029-01-01T00:00:00.000Z' };
    await t.store.create('forms', { id: FORM, doc: stored });
    const read = (await call(t.app, 'GET', `/api/forms/${FORM}`)).as<Form>();
    t.at(1);
    await save(t, read, { title: 'Renamed' });
    const page = await history(t);
    expect(page.items.map((e) => e.kind)).toEqual(['edit', 'edit']);
    expect(page.items[0]?.summary).not.toContain('2 questions added');
    expect(page.items[0]?.summary).toEqual(['title changed']);
    expect(page.items[1]).toMatchObject({ closed: true, at: '2029-01-01T00:00:00.000Z' });
    const first = (await call(t.app, 'GET', `/api/forms/${FORM}/history/${page.items[1]?.id}`)).as<Entry>();
    expect(first.form.title).toBe(read.title);
    expect(Object.keys(first.form.items)).toEqual(expect.arrayContaining(['q-aaaa-0001', 'q-aaaa-0002']));
    // The way back exists: restoring the first entry gives the title of Part 1.
    const now = (await call(t.app, 'GET', `/api/forms/${FORM}`)).as<Form>();
    const back = await call(t.app, 'POST', `/api/forms/${FORM}/history/${first.id}/restore`, { headers: ifMatch(now.revision) });
    expect(back.as<Form>().title).toBe(read.title);
  });

  it('T-HIS-011: a form made before Part 2 that is published first gets the earlier state too, and a form with history gets no extra entry', async () => {
    const t = await clocked();
    await t.store.create('forms', { id: FORM, doc: { ...formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]), revision: 1, createdAt: '2029-01-01T00:00:00.000Z', updatedAt: '2029-01-01T00:00:00.000Z' } });
    t.at(1);
    await publish(t.app, FORM, 1);
    expect((await history(t)).items.map((e) => e.kind)).toEqual(['publish', 'edit']);
    const made = await createForm(t.app, formBody(OTHER));
    t.at(2);
    await save(t, made, { title: 'Again' });
    expect((await history(t, OTHER)).items.map((e) => e.kind)).toEqual(['edit', 'create']);
  });

  it('T-HIS-003: every publish entry stays and of the others the newest 50, and the list says so', async () => {
    const t = await clocked();
    let form = await createForm(t.app, formBody(FORM, [question('q-aaaa-0001', { dataName: 'name' })]));
    let minute = 0;
    const later = (): void => t.at((minute += 11));
    later();
    form = await publish(t.app, FORM, form.revision);
    for (let n = 1; n <= 55; n++) {
      later();
      form = await save(t, form, { title: `Title ${n}` });
    }
    later();
    form = await publish(t.app, FORM, form.revision);
    for (let n = 56; n <= 60; n++) {
      later();
      form = await save(t, form, { title: `Title ${n}` });
    }
    const items = (await history(t, FORM, '?limit=100')).items;
    expect(items.filter((e) => e.kind === 'publish').map((e) => e.version)).toEqual([2, 1]);
    expect(items.filter((e) => e.kind !== 'publish')).toHaveLength(50);
    expect(items.map((e) => e.kind)).not.toContain('create');
    expect(items).toHaveLength(52);
  });

  it('T-HIS-006: deleting a form deletes its history and leaves the history of other forms', async () => {
    const t = await clocked();
    const a = await createForm(t.app, formBody(FORM));
    await createForm(t.app, formBody(OTHER));
    t.at(1);
    await save(t, a, { title: 'Changed' });
    expect((await history(t)).items.length).toBeGreaterThan(0);
    expect((await call(t.app, 'DELETE', `/api/forms/${FORM}`)).status).toBe(204);
    expect((await t.store.list('history', { limit: 100, formId: FORM })).items).toEqual([]);
    expect((await t.store.list('history', { limit: 100, formId: OTHER })).items).toHaveLength(1);
    expect((await call(t.app, 'GET', `/api/forms/${FORM}/history`)).status).toBe(404);
  });

  it('T-HIS-006: a delete that stopped before the history was removed can be repeated and removes it', async () => {
    const t = await clocked();
    await createForm(t.app, formBody(FORM));
    await t.store.delete('forms', FORM);
    expect((await t.store.list('history', { limit: 10, formId: FORM })).items).toHaveLength(1);
    expect((await call(t.app, 'DELETE', `/api/forms/${FORM}`)).status).toBe(204);
    expect((await t.store.list('history', { limit: 10, formId: FORM })).items).toEqual([]);
    expect((await call(t.app, 'DELETE', `/api/forms/${FORM}`)).status).toBe(404);
  });

  it('T-HIS-009: a history write that fails does not fail the save, and the log names no content', async () => {
    const secret = 'Secret title 4711';
    const inner = createMemoryStore();
    const t = await clocked({ store: historyFails(inner) });
    const made = await call(t.app, 'POST', '/api/forms', { body: formBody(FORM, [question('q-aaaa-0001', { label: secret, dataName: 'name' })]) });
    expect(made.status).toBe(201);
    const form = made.as<Form>();
    const saved = await call(t.app, 'PUT', `/api/forms/${FORM}`, { body: { ...form, title: secret }, headers: ifMatch(form.revision) });
    expect(saved.status).toBe(200);
    const published = await call(t.app, 'POST', `/api/forms/${FORM}/publish`, { headers: ifMatch(saved.as<Form>().revision) });
    expect(published.status).toBe(200);
    expect((await inner.get('forms', FORM))?.revision).toBe(3);
    const log = t.logs.join('');
    expect(log).not.toContain(secret);
    expect(log).not.toContain('history create failed');
    const kept = t.logs.filter((l) => l.includes('history entry not kept'));
    expect(kept.length).toBeGreaterThanOrEqual(3);
    for (const line of kept) expect(Object.keys(JSON.parse(line) as object).sort()).toEqual(['hostname', 'level', 'msg', 'pid', 'reqId', 'route', 'time']);
  });

  it('T-TEC-16: a foreign Host or Origin is refused on the three history routes', async () => {
    const t = await clocked();
    await createForm(t.app, formBody(FORM));
    const id = (await history(t)).items[0]?.id ?? '';
    for (const [method, path] of [['GET', `/api/forms/${FORM}/history`], ['GET', `/api/forms/${FORM}/history/${id}`], ['POST', `/api/forms/${FORM}/history/${id}/restore`]] as const) {
      const host = await call(t.app, method, path, { headers: { host: 'evil.example', ...ifMatch(1) } });
      expect(host.status, path).toBe(403);
      expect(host.as<Problem>().code).toBe('E_HOST_FORBIDDEN');
    }
    const origin = await call(t.app, 'POST', `/api/forms/${FORM}/history/${id}/restore`, { headers: { origin: 'http://evil.example', ...ifMatch(1) } });
    expect(origin.status).toBe(403);
    expect((await t.store.get('forms', FORM))?.revision).toBe(1);
  });
});

describe('restore on the memory store', () => {
  const mail = (name: string, label = 'Mail'): ReturnType<typeof question> => question('q-mail-00001', { label, dataName: name });

  it('T-RST-001: a restore makes the snapshot the draft, adds a restore entry, raises the revision and removes no entry', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [mail('mail')], { title: 'First title' }));
    t.at(1);
    const changed = await save(t, made, { title: 'Second title' });
    t.at(30);
    const before = (await history(t)).items;
    const target = before.find((e) => e.kind === 'create');
    const restored = await call(t.app, 'POST', `/api/forms/${FORM}/history/${target?.id}/restore`, { headers: ifMatch(changed.revision) });
    expect(restored.status).toBe(200);
    expect(restored.headers['etag']).toBe(`"${changed.revision + 1}"`);
    const form = restored.as<Form>();
    expect(form).toMatchObject({ id: FORM, title: 'First title', status: 'draft', revision: changed.revision + 1 });
    expect(form.createdAt).toBe(changed.createdAt);
    expect(((await call(t.app, 'GET', `/api/forms/${FORM}`)).as<Form>()).title).toBe('First title');
    const after = (await history(t)).items;
    expect(after).toHaveLength(before.length + 1);
    expect(after[0]).toMatchObject({ kind: 'restore', restoredFrom: target?.id, closed: true });
    expect(after.slice(1).map((e) => e.id)).toEqual(before.map((e) => e.id));
  });

  it('T-RST-003: a stale revision is E_CONFLICT and a missing one is E_PRECONDITION_REQUIRED, and the form stays', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [], { title: 'First title' }));
    t.at(1);
    const changed = await save(t, made, { title: 'Second title' });
    const target = (await history(t)).items.find((e) => e.kind === 'create')?.id;
    const stale = await call(t.app, 'POST', `/api/forms/${FORM}/history/${target}/restore`, { headers: ifMatch(made.revision) });
    expect(stale.status).toBe(409);
    expect(stale.as<Problem>().code).toBe('E_CONFLICT');
    const none = await call(t.app, 'POST', `/api/forms/${FORM}/history/${target}/restore`);
    expect(none.status).toBe(428);
    expect(none.as<Problem>().code).toBe('E_PRECONDITION_REQUIRED');
    const stored = await t.store.get('forms', FORM);
    expect(stored?.revision).toBe(changed.revision);
    expect((stored?.doc as Form).title).toBe('Second title');
    expect((await history(t)).items.map((e) => e.kind)).toEqual(['edit', 'create']);
  });

  it('T-RST-001: a restore after a publish changes the draft only, status, version, frozen names, versions and answers stay byte for byte', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [mail('mail')], { title: 'First title' }));
    t.at(1);
    const live = await publish(t.app, FORM, made.revision);
    const sent = await call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: 'answer-0000001', version: 1, values: { mail: 'a@example.org' } } });
    expect(sent.status).toBe(201);
    t.at(40);
    const edited = await save(t, live, { title: 'Second title' });
    const versions = JSON.stringify((await t.store.list('versions', { limit: 100, formId: FORM })).items);
    const answers = JSON.stringify((await t.store.list('answers', { limit: 100, formId: FORM })).items);
    const target = (await history(t)).items.find((e) => e.kind === 'create')?.id;
    t.at(50);
    const r = await call(t.app, 'POST', `/api/forms/${FORM}/history/${target}/restore`, { headers: ifMatch(edited.revision) });
    expect(r.status).toBe(200);
    const form = r.as<Form>();
    expect(form).toMatchObject({ title: 'First title', status: 'published', publishedVersion: 1, revision: edited.revision + 1 });
    expect(form.frozenNames).toEqual(live.frozenNames);
    expect(JSON.stringify((await t.store.list('versions', { limit: 100, formId: FORM })).items)).toBe(versions);
    expect(JSON.stringify((await t.store.list('answers', { limit: 100, formId: FORM })).items)).toBe(answers);
  });

  it('T-TEC-15: a restore after a publish of a second version leaves both versions and every answer unchanged', async () => {
    const t = await clocked();
    let form = await createForm(t.app, formBody(FORM, [mail('mail')]));
    form = await publish(t.app, FORM, form.revision);
    t.at(1);
    form = await save(t, form, { title: 'Version two' });
    form = await publish(t.app, FORM, form.revision);
    await call(t.app, 'POST', `/api/public/forms/${FORM}/answers`, { body: { id: 'answer-0000002', version: 2, values: { mail: 'b@example.org' } } });
    const snapshot = async (): Promise<string> => JSON.stringify([(await t.store.list('versions', { limit: 100, formId: FORM })).items, (await t.store.list('answers', { limit: 100, formId: FORM })).items]);
    const kept = await snapshot();
    const target = (await history(t)).items.find((e) => e.kind === 'publish' && e.version === 1)?.id;
    t.at(60);
    expect((await call(t.app, 'POST', `/api/forms/${FORM}/history/${target}/restore`, { headers: ifMatch(form.revision) })).status).toBe(200);
    expect(await snapshot()).toBe(kept);
  });

  it('T-RST-002: a restored question gets its frozen name back, and the entry it came from is not changed', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM, [mail('mail')]));
    t.at(1);
    const renamed = await save(t, made, { items: { ...made.items, 'q-mail-00001': mail('address') } });
    t.at(2);
    const live = await publish(t.app, FORM, renamed.revision);
    expect(live.frozenNames).toEqual({ 'q-mail-00001': { dataName: 'address' } });
    const target = (await history(t)).items.find((e) => e.kind === 'create')?.id ?? '';
    const before = (await call(t.app, 'GET', `/api/forms/${FORM}/history/${target}`)).text;
    t.at(60);
    const r = await call(t.app, 'POST', `/api/forms/${FORM}/history/${target}/restore`, { headers: ifMatch(live.revision) });
    expect(r.status).toBe(200);
    const question = r.as<Form>().items['q-mail-00001'];
    expect(question?.kind === 'question' && question.dataName).toBe('address');
    expect(r.as<Form>().frozenNames).toEqual(live.frozenNames);
    expect((await call(t.app, 'GET', `/api/forms/${FORM}/history/${target}`)).text).toBe(before);
  });

  it('T-RST-001: an entry whose snapshot has a newer format is refused with E_FORMAT_TOO_NEW and the form stays', async () => {
    const t = await clocked();
    const made = await createForm(t.app, formBody(FORM));
    const entry = (await history(t)).items[0];
    const stored = await t.store.get('history', entry?.id ?? '');
    const doc = stored?.doc as { form: Form };
    await t.store.replace('history', entry?.id ?? '', stored?.revision ?? 0, { ...doc, form: { ...doc.form, formatVersion: 99 } });
    const read = await call(t.app, 'GET', `/api/forms/${FORM}/history/${entry?.id}`);
    expect(read.status).toBe(422);
    expect(read.as<Problem>().code).toBe('E_FORMAT_TOO_NEW');
    const r = await call(t.app, 'POST', `/api/forms/${FORM}/history/${entry?.id}/restore`, { headers: ifMatch(made.revision) });
    expect(r.status).toBe(422);
    expect(r.as<Problem>().code).toBe('E_FORMAT_TOO_NEW');
    expect((await t.store.get('forms', FORM))?.revision).toBe(made.revision);
  });
});
