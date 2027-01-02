import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { addQuestion, createMemoryStore, deleteQuestion, newId, type Form, type Store, type Version } from '@portable-forms/core';
import { createDeviceBackend } from './device';
import { openIdbStore } from './idb';
import { BackendError, type FormsBackend } from './types';
import { buildForm, must, survey, wizardOf } from '../testing/fixtures';

async function failure(promise: Promise<unknown>): Promise<BackendError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof BackendError) return error;
    throw error;
  }
  throw new Error('Expected a BackendError, but the call worked.');
}

/** The same rules as the server, run in the browser (F-STO-02). Each test names the server test it mirrors. */
function rulesOf(makeStore: () => Promise<Store>): void {
  let store: Store;
  let backend: FormsBackend;
  let clock = Date.parse('2030-01-01T10:00:00Z');

  beforeEach(async () => {
    store = await makeStore();
    clock = Date.parse('2030-01-01T10:00:00Z');
    backend = createDeviceBackend(store, () => new Date((clock += 1000)));
  });

  it('T-FRM-002: create gives revision 1, draft, and the same body again gives the same form', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    expect(made).toMatchObject({ id: form.id, revision: 1, status: 'draft', title: 'Lunch order' });
    expect(await backend.createForm(form)).toEqual(made);
    await expect(backend.createForm({ ...form, title: 'Other' })).rejects.toMatchObject({ code: 'E_CONFLICT' });
  });

  it('T-FRM-004: a save with the right revision raises it, a stale one is a conflict and changes nothing', async () => {
    const { form } = buildForm('Lunch order', []);
    const made = await backend.createForm(form);
    const saved = await backend.saveForm({ ...made, title: 'Lunch orders' }, 1);
    expect(saved.revision).toBe(2);
    const error = await failure(backend.saveForm({ ...made, title: 'Stale' }, 1));
    expect(error.code).toBe('E_CONFLICT');
    expect((await backend.getForm(form.id)).title).toBe('Lunch orders');
  });

  it('T-FRM-004: a save that changes the data name of a published question is refused and changes nothing', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Your email', type: 'email' }]);
    const made = await backend.createForm(form);
    const live = await backend.publishForm(form.id, made.revision);
    const id = ids['Your email'] ?? '';
    const item = live.items[id];
    if (item?.kind !== 'question') throw new Error('question expected');
    const renamed = { ...live, items: { ...live.items, [id]: { ...item, dataName: 'contact_address' } } };
    expect((await failure(backend.saveForm(renamed, live.revision))).code).toBe('E_VALIDATION');
    expect(await backend.getForm(form.id)).toEqual(live);
    const label = { ...live, items: { ...live.items, [id]: { ...item, label: 'Contact address' } } };
    expect((await backend.saveForm(label, live.revision)).revision).toBe(live.revision + 1);
  });

  it('T-FRM-001: the list shows newest first with the number of responses', async () => {
    const a = buildForm('First', [], 'aaa');
    const b = buildForm('Second', [], 'bbb');
    await backend.createForm(a.form);
    await backend.createForm(b.form);
    const page = await backend.listForms();
    expect(page.items.map((f) => f.title)).toEqual(['Second', 'First']);
    expect(page.items[0]).toMatchObject({ status: 'draft', answerCount: 0, revision: 1 });
    expect(page.nextCursor).toBeNull();
  });

  it('T-FRM-006: publish freezes versions, a second publish makes version 2 and leaves version 1 as it was', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    const first = await backend.publishForm(form.id, made.revision);
    expect(first).toMatchObject({ status: 'published', publishedVersion: 1 });
    const changed = await backend.saveForm({ ...first, title: 'Lunch orders' }, first.revision);
    const second = await backend.publishForm(form.id, changed.revision);
    expect(second.publishedVersion).toBe(2);
    const one = (await store.get('versions', `${form.id}:1`))?.doc as { form: Form };
    expect(one.form.title).toBe('Lunch order');
    expect(Object.keys(one.form.items)).toContain(ids['Main dish']);
  });

  it('T-FRM-007: publish is refused with the list of broken conditions', async () => {
    const { form, ids } = survey();
    const made = await backend.createForm(form);
    const root = made.items[made.root];
    if (root?.kind !== 'container') throw new Error('no root');
    const first = root.children[0];
    const broken: Form = { ...made, items: { ...made.items, [made.root]: { ...root, children: root.children.filter((c) => c !== first) } } };
    delete broken.items[ids['Did you enjoy it?'] ?? ''];
    const saved = await backend.saveForm(broken, made.revision);
    const error = await failure(backend.publishForm(form.id, saved.revision));
    expect(error.code).toBe('E_VALIDATION');
    expect(error.problems[0]?.message).toContain('What went wrong?');
    expect((await backend.getForm(form.id)).status).toBe('draft');
  });

  it('T-FRM-008: close needs a published form', async () => {
    const { form } = buildForm('Lunch order', []);
    const made = await backend.createForm(form);
    expect((await failure(backend.closeForm(form.id, made.revision))).code).toBe('E_FORM_NOT_PUBLISHED');
    const published = await backend.publishForm(form.id, made.revision);
    expect((await backend.closeForm(form.id, published.revision)).status).toBe('closed');
  });

  it('T-FRM-009: deleting a form takes its versions and answers, a second delete is not found', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    await backend.publishForm(form.id, made.revision);
    await backend.sendAnswer(form.id, { id: newId(), version: 1, values: { main_dish: 'Soup' } });
    await backend.deleteForm(form.id);
    expect(await store.get('versions', `${form.id}:1`)).toBeUndefined();
    expect((await store.list('answers', { limit: 10 })).items).toHaveLength(0);
    expect((await failure(backend.deleteForm(form.id))).code).toBe('E_NOT_FOUND');
  });

  it('T-FRM-009: a delete that stopped halfway can be repeated and then removes the rest', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    await backend.publishForm(form.id, made.revision);
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { main_dish: 'Soup' } });
    let failOnce = true;
    const flaky: Store = {
      ...store,
      delete: async (collection, key) => {
        if (collection === 'answers' && failOnce) {
          failOnce = false;
          throw new Error('the store stopped');
        }
        return store.delete(collection, key);
      },
    };
    const other = createDeviceBackend(flaky);
    await expect(other.deleteForm(form.id)).rejects.toBeDefined();
    expect((await store.list('answers', { limit: 10 })).items).toHaveLength(1);
    await other.deleteForm(form.id);
    expect((await store.list('answers', { limit: 10 })).items).toEqual([]);
    expect((await store.list('versions', { limit: 10 })).items).toEqual([]);
    expect((await failure(other.deleteForm(form.id))).code).toBe('E_NOT_FOUND');
  });

  it('T-FRM-004: a question removed in a later version keeps its data name from the older version', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Your email', type: 'email' }, { label: 'Phone' }]);
    const made = await backend.createForm(form);
    const one = await backend.publishForm(form.id, made.revision);
    const phone = ids['Phone'] ?? '';
    const item = one.items[phone];
    if (item?.kind !== 'question') throw new Error('question expected');
    const root = one.items[one.root];
    if (root?.kind !== 'container') throw new Error('container expected');
    const items = { ...one.items };
    delete items[phone];
    items[one.root] = { ...root, children: root.children.filter((c) => c !== phone) };
    const saved = await backend.saveForm({ ...one, items }, one.revision);
    const two = await backend.publishForm(form.id, saved.revision);
    const back = { ...two, items: { ...two.items, [phone]: { ...item, dataName: 'phone_number' }, [one.root]: root } };
    expect((await failure(backend.saveForm(back, two.revision))).code).toBe('E_VALIDATION');
    expect((await backend.saveForm({ ...back, items: { ...back.items, [phone]: item } }, two.revision)).revision).toBe(two.revision + 1);
  });

  it('T-FRM-004: the store owns frozenNames: what the editor sends on create and on save is ignored, also a bad shape', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Your email', type: 'email' }]);
    const id = ids['Your email'] ?? '';
    const made = await backend.createForm({ ...form, frozenNames: { [id]: { dataName: 'other_name' } } });
    expect(made.frozenNames).toBeUndefined();
    const saved = await backend.saveForm({ ...made, frozenNames: 'nonsense' } as unknown as Form, made.revision);
    const live = await backend.publishForm(form.id, saved.revision);
    expect(live.frozenNames).toEqual({ [id]: { dataName: 'your_email' } });
    const wider = await backend.saveForm({ ...live, frozenNames: { [id]: { dataName: 'other_name' }, 'q-other-0001': { dataName: 'extra' } } }, live.revision);
    expect(wider.frozenNames).toEqual({ [id]: { dataName: 'your_email' } });
    const emptied = await backend.saveForm({ ...wider, frozenNames: {} }, wider.revision);
    expect(emptied.frozenNames).toEqual({ [id]: { dataName: 'your_email' } });
  });

  it('T-FRM-004: publish writes frozenNames into the form and not into the version, and a later publish keeps the names of deleted questions', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Your email', type: 'email' }, { label: 'Phone' }]);
    const made = await backend.createForm(form);
    const one = await backend.publishForm(form.id, made.revision);
    const frozen = { [ids['Your email'] ?? '']: { dataName: 'your_email' }, [ids['Phone'] ?? '']: { dataName: 'phone' } };
    expect(one.frozenNames).toEqual(frozen);
    expect((await store.get('versions', `${form.id}:1`))?.doc as Version).not.toHaveProperty('form.frozenNames');
    const saved = await backend.saveForm(must(deleteQuestion(one, ids['Phone'] ?? '')), one.revision);
    const two = await backend.publishForm(form.id, saved.revision);
    expect(two.frozenNames).toEqual(frozen);
    expect((await store.get('versions', `${form.id}:2`))?.doc as Version).not.toHaveProperty('form.frozenNames');
  });

  it('T-FRM-004: a save of a published form does not read the versions, it checks the stored frozenNames', async () => {
    const collections = new Set<string>();
    const spy: Store = {
      get: (c, id) => (collections.add(c), store.get(c, id)),
      create: (c, r) => (collections.add(c), store.create(c, r)),
      replace: (c, id, rev, doc) => (collections.add(c), store.replace(c, id, rev, doc)),
      delete: (c, id) => (collections.add(c), store.delete(c, id)),
      list: (c, q) => (collections.add(c), store.list(c, q)),
    };
    const watched = createDeviceBackend(spy, () => new Date((clock += 1000)));
    const { form, ids } = buildForm('Lunch order', [{ label: 'Your email', type: 'email' }]);
    const made = await watched.createForm(form);
    const live = await watched.publishForm(form.id, made.revision);
    collections.clear();
    const saved = await watched.saveForm({ ...live, title: 'Other title' }, live.revision);
    const item = live.items[ids['Your email'] ?? ''];
    if (item?.kind !== 'question') throw new Error('question expected');
    const renamed = { ...live, items: { ...live.items, [item.id]: { ...item, dataName: 'contact_address' } } };
    expect((await failure(watched.saveForm(renamed, saved.revision))).code).toBe('E_VALIDATION');
    // The save keeps a history entry since Part 2. The versions are still not read.
    expect([...collections].sort()).toEqual(['forms', 'history']);
  });

  it('T-FRM-004: a deleted question that returns with another name is refused from frozenNames alone, also when no version is left to read', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Your email', type: 'email' }, { label: 'Phone' }]);
    const made = await backend.createForm(form);
    const one = await backend.publishForm(form.id, made.revision);
    const phone = ids['Phone'] ?? '';
    const item = one.items[phone];
    const root = one.items[one.root];
    if (item?.kind !== 'question' || root?.kind !== 'container') throw new Error('question expected');
    const saved = await backend.saveForm(must(deleteQuestion(one, phone)), one.revision);
    const two = await backend.publishForm(form.id, saved.revision);
    for (const n of [1, 2]) await store.delete('versions', `${form.id}:${n}`);
    const bare: Form = { ...two };
    delete bare.frozenNames;
    const back = { ...bare, items: { ...two.items, [phone]: { ...item, dataName: 'phone_number' }, [one.root]: root } };
    const refused = await failure(backend.saveForm(back, two.revision));
    expect(refused.code).toBe('E_VALIDATION');
    expect(refused.problems?.[0]).toMatchObject({ path: `items.${phone}.dataName`, rule: 'frozen' });
    expect((await backend.saveForm({ ...back, items: { ...back.items, [phone]: item } }, two.revision)).revision).toBe(two.revision + 1);
  });

  it('T-FRM-004: a new question with the label of a deleted one gets the next free name, and another id cannot take the frozen name', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Mail' }]);
    const made = await backend.createForm(form);
    const one = await backend.publishForm(form.id, made.revision);
    const emptied = await backend.saveForm(must(deleteQuestion(one, ids['Mail'] ?? '')), one.revision);
    const two = await backend.publishForm(form.id, emptied.revision);
    const added = must(addQuestion(two, { type: 'shortText', label: 'Mail' }));
    expect(added.form.items[added.id]).toMatchObject({ dataName: 'mail_2' });
    const ok = await backend.saveForm(added.form, two.revision);
    const bare: Form = { ...added.form };
    delete bare.frozenNames;
    const steal = { ...bare, items: { ...bare.items, [added.id]: { ...(bare.items[added.id] as object), dataName: 'mail' } } } as Form;
    expect((await failure(backend.saveForm(steal, ok.revision))).code).toBe('E_VALIDATION');
    const stored = await backend.getForm(form.id);
    expect(stored).toMatchObject({ revision: ok.revision, items: { [added.id]: { dataName: 'mail_2' } } });
  });

  it('T-FIL-006: a draft has no fill page and a missing form is not found', async () => {
    const { form } = buildForm('Lunch order', []);
    await backend.createForm(form);
    expect((await failure(backend.getPublicForm(form.id))).code).toBe('E_FORM_NOT_PUBLISHED');
    expect((await failure(backend.getPublicForm('missing-form-1'))).code).toBe('E_NOT_FOUND');
  });

  it('T-FIL-005: the same answer id twice stores one answer, other values with that id are a conflict', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    await backend.publishForm(form.id, made.revision);
    const input = { id: 'answer-00001', version: 1, values: { main_dish: 'Soup' } };
    const one = await backend.sendAnswer(form.id, input);
    const again = await backend.sendAnswer(form.id, input);
    expect(again).toEqual(one);
    expect((await backend.listAnswers(form.id)).items).toHaveLength(1);
    expect((await failure(backend.sendAnswer(form.id, { ...input, values: { main_dish: 'Salad' } }))).code).toBe('E_CONFLICT');
  });

  it('T-FIL-005: a stored answer sent again after the form was closed returns the stored answer', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    const published = await backend.publishForm(form.id, made.revision);
    const input = { id: 'answer-00001', version: 1, values: { main_dish: 'Soup' } };
    const one = await backend.sendAnswer(form.id, input);
    await backend.closeForm(form.id, published.revision);
    expect(await backend.sendAnswer(form.id, input)).toEqual(one);
    expect((await failure(backend.sendAnswer(form.id, { ...input, values: { main_dish: 'Salad' } }))).code).toBe('E_FORM_CLOSED');
    expect((await failure(backend.sendAnswer(form.id, { ...input, id: 'answer-00002' }))).code).toBe('E_FORM_CLOSED');
    expect((await backend.listAnswers(form.id)).items).toHaveLength(1);
  });

  it('T-FRM-007: an answer that arrives while its form is deleted is not left behind', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    await backend.publishForm(form.id, made.revision);
    const racing: Store = {
      ...store,
      create: async (collection, input) => {
        if (collection === 'answers') await store.delete('forms', form.id);
        return store.create(collection, input);
      },
    };
    const other = createDeviceBackend(racing);
    expect((await failure(other.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { main_dish: 'Soup' } }))).code).toBe('E_NOT_FOUND');
    expect((await store.list('answers', { limit: 10 })).items).toEqual([]);
  });

  it('T-FIL-007: a closed form takes no answers', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    const published = await backend.publishForm(form.id, made.revision);
    await backend.closeForm(form.id, published.revision);
    expect((await failure(backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: {} }))).code).toBe('E_FORM_CLOSED');
    expect((await backend.getPublicForm(form.id)).status).toBe('closed');
  });

  it('T-CND-004: an answer to a hidden question is refused and nothing is stored', async () => {
    const { form, ids } = survey();
    const made = await backend.createForm(form);
    await backend.publishForm(form.id, made.revision);
    const yes = (made.items[ids['Did you enjoy it?'] ?? ''] as { options: { id: string; label: string }[] }).options.find((o) => o.label === 'Yes');
    const error = await failure(backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { did_you_enjoy_it: yes?.id ?? '', what_went_wrong: 'Too slow' } }));
    expect(error.code).toBe('E_HIDDEN_ANSWER');
    expect((await backend.listAnswers(form.id)).items).toHaveLength(0);
  });

  it('T-ANS-001: answers come newest first with the labels of their version', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish', type: 'radio', options: ['Soup', 'Salad'] }]);
    const made = await backend.createForm(form);
    const published = await backend.publishForm(form.id, made.revision);
    const version = (await store.get('versions', `${form.id}:1`))?.doc as { form: Form };
    const soup = Object.values(version.form.items).flatMap((i) => (i.kind === 'question' ? (i.options ?? []) : [])).find((o) => o.label === 'Soup');
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { main_dish: soup?.value ?? '' } });
    await backend.sendAnswer(form.id, { id: 'answer-00002', version: 1, values: {} });
    const page = await backend.listAnswers(form.id);
    expect(page.items.map((a) => a.id)).toEqual(['answer-00002', 'answer-00001']);
    expect(page.items[1]?.labels?.['main_dish']).toEqual({ question: 'Main dish', answer: 'Soup' });
    expect(published.status).toBe('published');
  });

  it('T-ANS-002: the cursor pages cover every answer once', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    await backend.publishForm(form.id, made.revision);
    for (let i = 1; i <= 7; i++) await backend.sendAnswer(form.id, { id: `answer-0000${i}`, version: 1, values: { main_dish: `Dish ${i}` } });
    const seen: string[] = [];
    let cursor: string | undefined;
    do {
      const page = await backend.listAnswers(form.id, cursor, 3);
      seen.push(...page.items.map((a) => a.id));
      cursor = page.nextCursor ?? undefined;
    } while (cursor !== undefined);
    expect(seen).toEqual(['answer-00007', 'answer-00006', 'answer-00005', 'answer-00004', 'answer-00003', 'answer-00002', 'answer-00001']);
  });

  it('T-ANS-003: deleting one answer leaves the other, and a gone answer is not found', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    await backend.publishForm(form.id, made.revision);
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { main_dish: 'A' } });
    await backend.sendAnswer(form.id, { id: 'answer-00002', version: 1, values: { main_dish: 'B' } });
    await backend.deleteAnswer(form.id, 'answer-00001');
    expect((await backend.listAnswers(form.id)).items.map((a) => a.id)).toEqual(['answer-00002']);
    expect((await failure(backend.deleteAnswer(form.id, 'answer-00001'))).code).toBe('E_NOT_FOUND');
  });

  it('T-QST-009: a form with 101 questions is refused with E_LIMIT', async () => {
    const { form } = buildForm('Big', []);
    const root = form.items[form.root];
    if (root?.kind !== 'container') throw new Error('no root');
    const items = { ...form.items };
    const children: string[] = [];
    for (let i = 0; i < 101; i++) {
      const id = `question-${String(i).padStart(4, '0')}`;
      items[id] = { id, kind: 'question', type: 'shortText', label: `Q${i}`, required: false, dataName: `q_${i}` };
      children.push(id);
    }
    items[form.root] = { ...root, children };
    expect((await failure(backend.createForm({ ...form, items }))).code).toBe('E_LIMIT');
  });

  it('T-STO-005: a form of a newer format is refused and left as it is', async () => {
    const { form } = buildForm('Lunch order', []);
    await store.create('forms', { id: form.id, doc: { ...form, formatVersion: 99 } });
    expect((await failure(backend.getForm(form.id))).code).toBe('E_FORMAT_TOO_NEW');
    expect((await failure(backend.saveForm({ ...form, revision: 1 }, 1))).code).toBe('E_FORMAT_TOO_NEW');
    expect((await store.get('forms', form.id))?.doc).toMatchObject({ formatVersion: 99 });
  });

  it('T-STO-004: a form of format 0 is read as format 4', async () => {
    // Format 0 was a flat list of questions and had no formatVersion.
    await store.create('forms', { id: 'form-000001', doc: { id: 'form-000001', title: 'Old form', questions: [{ id: 'question-0001', type: 'text', label: 'Main dish' }] } });
    const read = await backend.getForm('form-000001');
    expect(read.formatVersion).toBe(4);
    expect(read.items['question-0001']).toMatchObject({ kind: 'question', type: 'shortText', label: 'Main dish' });
  });

  const minutes = (n: number): void => void (clock += n * 60_000);
  const kinds = async (id: string): Promise<string[]> => (await backend.listHistory(id)).items.map((e) => e.kind);

  /** The same steps as the server tests, so the same entries come out (F-HIS-01 R4). */
  it('T-HIS-007: create, save and publish write entries, newest first, and the list holds no snapshot', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    minutes(1);
    const saved = await backend.saveForm({ ...made, title: 'Lunch orders' }, made.revision);
    minutes(1);
    await backend.publishForm(form.id, saved.revision);
    const page = await backend.listHistory(form.id);
    expect(page.items.map((e) => e.kind)).toEqual(['publish', 'edit', 'create']);
    expect(page.items[0]).toMatchObject({ formId: form.id, version: 1, closed: true, summary: ['Published version 1'] });
    expect(page.items[2]?.summary).toEqual(['Form created']);
    for (const item of page.items) expect(item).not.toHaveProperty('form');
    expect(page.nextCursor).toBeNull();
  });

  it('T-HIS-007: saves under ten minutes apart are one entry that keeps its start, a later save is a new entry', async () => {
    const { form } = buildForm('Lunch order', []);
    let current = await backend.createForm(form);
    minutes(1);
    current = await backend.saveForm({ ...current, title: 'One' }, current.revision);
    minutes(5);
    current = await backend.saveForm({ ...current, title: 'Two' }, current.revision);
    expect(await kinds(form.id)).toEqual(['edit', 'create']);
    const open = (await backend.listHistory(form.id)).items[0];
    expect(open?.closed).toBe(false);
    expect(Date.parse(open?.at ?? '') - Date.parse(open?.startedAt ?? '')).toBeGreaterThan(5 * 60_000);
    minutes(11);
    await backend.saveForm({ ...current, title: 'Three' }, current.revision);
    expect(await kinds(form.id)).toEqual(['edit', 'edit', 'create']);
  });

  it('T-HIS-007: the list is paged, and one entry is read with its snapshot', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    let current = await backend.createForm(form);
    for (let n = 1; n <= 3; n++) {
      minutes(11);
      current = await backend.saveForm({ ...current, title: `Title ${n}` }, current.revision);
    }
    const first = await backend.listHistory(form.id, undefined, 3);
    expect(first.items).toHaveLength(3);
    const second = await backend.listHistory(form.id, first.nextCursor ?? undefined, 3);
    expect(second.items.map((e) => e.kind)).toEqual(['create']);
    expect(second.nextCursor).toBeNull();
    const entry = await backend.getHistoryEntry(form.id, first.items[0]?.id ?? '');
    expect(entry.form.title).toBe('Title 3');
    expect(entry.form.frozenNames).toBeUndefined();
    expect((await failure(backend.getHistoryEntry(form.id, 'entry-nothing-01'))).code).toBe('E_NOT_FOUND');
    expect((await failure(backend.getHistoryEntry(form.id, 'x'))).code).toBe('E_NOT_FOUND');
    expect((await failure(backend.listHistory('missing-form-1'))).code).toBe('E_NOT_FOUND');
  });

  it('T-HIS-007: every publish entry stays and of the others the newest 50', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    let current = await backend.createForm(form);
    minutes(11);
    current = await backend.publishForm(form.id, current.revision);
    for (let n = 1; n <= 55; n++) {
      minutes(11);
      current = await backend.saveForm({ ...current, title: `Title ${n}` }, current.revision);
    }
    const items: Awaited<ReturnType<FormsBackend['listHistory']>>['items'] = [];
    let cursor: string | undefined;
    do {
      const page = await backend.listHistory(form.id, cursor, 100);
      items.push(...page.items);
      cursor = page.nextCursor ?? undefined;
    } while (cursor !== undefined);
    expect(items.filter((e) => e.kind === 'publish')).toHaveLength(1);
    expect(items.filter((e) => e.kind !== 'publish')).toHaveLength(50);
  });

  it('T-HIS-004: a form made with Part 1 (format 1, no history) opens with an empty history, the first save adds its earlier state and the first entry', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    await store.create('forms', { id: form.id, doc: { ...form, formatVersion: 1, revision: 1, createdAt: '2029-01-01T00:00:00.000Z', updatedAt: '2029-01-01T00:00:00.000Z' } });
    const read = await backend.getForm(form.id);
    expect(read.formatVersion).toBe(4);
    expect(await backend.listHistory(form.id)).toEqual({ items: [], nextCursor: null });
    await backend.saveForm({ ...read, title: 'Renamed' }, read.revision);
    expect(await kinds(form.id)).toEqual(['edit', 'edit']);
  });

  it('T-HIS-011: the first save of a form made before Part 2 keeps its earlier state as the first entry, and the words name only the change', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }, { label: 'Side' }]);
    await store.create('forms', { id: form.id, doc: { ...form, formatVersion: 1, revision: 1, createdAt: '2029-01-01T00:00:00.000Z', updatedAt: '2029-01-01T00:00:00.000Z' } });
    const read = await backend.getForm(form.id);
    minutes(1);
    await backend.saveForm({ ...read, title: 'Renamed' }, read.revision);
    const page = await backend.listHistory(form.id);
    expect(page.items.map((e) => e.kind)).toEqual(['edit', 'edit']);
    expect(page.items[0]?.summary).toEqual(['title changed']);
    expect(page.items[1]).toMatchObject({ closed: true, at: '2029-01-01T00:00:00.000Z' });
    const first = await backend.getHistoryEntry(form.id, page.items[1]?.id ?? '');
    expect(first.form.title).toBe('Lunch order');
    expect(Object.keys(first.form.items)).toHaveLength(Object.keys(read.items).length);
    const now = await backend.getForm(form.id);
    expect((await backend.restoreHistoryEntry(form.id, first.id, now.revision)).title).toBe('Lunch order');
  });

  it('T-HIS-011: a form made before Part 2 that is published first gets the earlier state too', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    await store.create('forms', { id: form.id, doc: { ...form, formatVersion: 1, revision: 1, createdAt: '2029-01-01T00:00:00.000Z', updatedAt: '2029-01-01T00:00:00.000Z' } });
    minutes(1);
    await backend.publishForm(form.id, 1);
    expect(await kinds(form.id)).toEqual(['publish', 'edit']);
  });

  it('T-HIS-006: deleting a form deletes its history and leaves the history of other forms, a repeated delete removes what is left', async () => {
    const a = buildForm('First', [], 'aaa');
    const b = buildForm('Second', [], 'bbb');
    await backend.createForm(a.form);
    await backend.createForm(b.form);
    await backend.deleteForm(a.form.id);
    expect((await store.list('history', { limit: 10, formId: a.form.id })).items).toEqual([]);
    expect((await store.list('history', { limit: 10, formId: b.form.id })).items).toHaveLength(1);
    expect((await failure(backend.listHistory(a.form.id))).code).toBe('E_NOT_FOUND');
    await store.create('history', { id: 'entry-left-0001', formId: a.form.id, doc: {} });
    await backend.deleteForm(a.form.id);
    expect((await store.list('history', { limit: 10, formId: a.form.id })).items).toEqual([]);
    expect((await failure(backend.deleteForm(a.form.id))).code).toBe('E_NOT_FOUND');
  });

  it('T-HIS-009: a history write that fails does not fail the save or the publish', async () => {
    const refuse = (): Promise<never> => Promise.reject(new Error('history failed'));
    const failing: Store = { ...store, get: (c, id) => (c === 'history' ? refuse() : store.get(c, id)), list: (c, o) => (c === 'history' ? refuse() : store.list(c, o)), create: (c, i) => (c === 'history' ? refuse() : store.create(c, i)), replace: (c, id, r, d) => (c === 'history' ? refuse() : store.replace(c, id, r, d)) };
    const other = createDeviceBackend(failing, () => new Date((clock += 1000)));
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await other.createForm(form);
    const saved = await other.saveForm({ ...made, title: 'Changed' }, made.revision);
    const live = await other.publishForm(form.id, saved.revision);
    expect(live).toMatchObject({ status: 'published', title: 'Changed', revision: 3 });
    expect((await store.list('history', { limit: 10, formId: form.id })).items).toEqual([]);
  });

  it('T-RST-001: a restore makes the snapshot the draft, adds a restore entry, raises the revision and removes no entry', async () => {
    const { form } = buildForm('First title', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    minutes(1);
    const changed = await backend.saveForm({ ...made, title: 'Second title' }, made.revision);
    minutes(30);
    const before = (await backend.listHistory(form.id)).items;
    const target = before.find((e) => e.kind === 'create');
    const restored = await backend.restoreHistoryEntry(form.id, target?.id ?? '', changed.revision);
    expect(restored).toMatchObject({ id: form.id, title: 'First title', status: 'draft', revision: changed.revision + 1 });
    expect(restored.createdAt).toBe(changed.createdAt);
    expect((await backend.getForm(form.id)).title).toBe('First title');
    const after = (await backend.listHistory(form.id)).items;
    expect(after[0]).toMatchObject({ kind: 'restore', restoredFrom: target?.id, closed: true });
    expect(after.slice(1).map((e) => e.id)).toEqual(before.map((e) => e.id));
  });

  it('T-RST-003: a stale revision is E_CONFLICT and the form stays, an entry of another form is not found', async () => {
    const a = buildForm('First', [], 'aaa');
    const b = buildForm('Second', [], 'bbb');
    const made = await backend.createForm(a.form);
    await backend.createForm(b.form);
    minutes(1);
    const changed = await backend.saveForm({ ...made, title: 'Changed' }, made.revision);
    const target = (await backend.listHistory(a.form.id)).items.find((e) => e.kind === 'create')?.id ?? '';
    expect((await failure(backend.restoreHistoryEntry(a.form.id, target, made.revision))).code).toBe('E_CONFLICT');
    expect((await backend.getForm(a.form.id)).title).toBe('Changed');
    const theirs = (await backend.listHistory(b.form.id)).items[0]?.id ?? '';
    expect((await failure(backend.restoreHistoryEntry(a.form.id, theirs, changed.revision))).code).toBe('E_NOT_FOUND');
    expect((await failure(backend.getHistoryEntry(a.form.id, theirs))).code).toBe('E_NOT_FOUND');
  });

  it('T-TEC-15: a restore after a publish leaves status, version, frozen names, versions and answers unchanged', async () => {
    const { form } = buildForm('First title', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    minutes(1);
    const live = await backend.publishForm(form.id, made.revision);
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { main_dish: 'Soup' } });
    minutes(40);
    const edited = await backend.saveForm({ ...live, title: 'Second title' }, live.revision);
    const snapshot = async (): Promise<string> => JSON.stringify([(await store.list('versions', { limit: 100, formId: form.id })).items, (await store.list('answers', { limit: 100, formId: form.id })).items]);
    const kept = await snapshot();
    const target = (await backend.listHistory(form.id)).items.find((e) => e.kind === 'create')?.id ?? '';
    minutes(10);
    const restored = await backend.restoreHistoryEntry(form.id, target, edited.revision);
    expect(restored).toMatchObject({ title: 'First title', status: 'published', publishedVersion: 1 });
    expect(restored.frozenNames).toEqual(live.frozenNames);
    expect(await snapshot()).toBe(kept);
  });

  it('T-RST-002: a restored question gets its frozen name back', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Mail' }]);
    const made = await backend.createForm(form);
    const id = ids['Mail'] ?? '';
    const item = made.items[id];
    if (item?.kind !== 'question') throw new Error('question expected');
    minutes(1);
    const renamed = await backend.saveForm({ ...made, items: { ...made.items, [id]: { ...item, dataName: 'address' } } }, made.revision);
    minutes(1);
    const live = await backend.publishForm(form.id, renamed.revision);
    const target = (await backend.listHistory(form.id)).items.find((e) => e.kind === 'create')?.id ?? '';
    minutes(60);
    const restored = await backend.restoreHistoryEntry(form.id, target, live.revision);
    const back = restored.items[id];
    expect(back?.kind === 'question' && back.dataName).toBe('address');
    expect(restored.frozenNames).toEqual(live.frozenNames);
  });

  it('T-RST-001: an entry whose snapshot has a newer format is refused with E_FORMAT_TOO_NEW and the form stays', async () => {
    const { form } = buildForm('Lunch order', []);
    const made = await backend.createForm(form);
    const entry = (await backend.listHistory(form.id)).items[0];
    const stored = await store.get('history', entry?.id ?? '');
    const doc = stored?.doc as { form: Form };
    await store.replace('history', entry?.id ?? '', stored?.revision ?? 0, { ...doc, form: { ...doc.form, formatVersion: 99 } });
    expect((await failure(backend.getHistoryEntry(form.id, entry?.id ?? ''))).code).toBe('E_FORMAT_TOO_NEW');
    expect((await failure(backend.restoreHistoryEntry(form.id, entry?.id ?? '', made.revision))).code).toBe('E_FORMAT_TOO_NEW');
    expect((await backend.getForm(form.id)).revision).toBe(made.revision);
  });

  it('T-CLS-006: a closing date and a limit are saved, read back, and a value of the wrong shape is refused', async () => {
    const { form } = buildForm('Lunch order', []);
    const made = await backend.createForm(form);
    const saved = await backend.saveForm({ ...made, closesAt: '2031-03-03T12:00:00.000Z', maxAnswers: 25 }, made.revision);
    expect(await backend.getForm(form.id)).toMatchObject({ closesAt: '2031-03-03T12:00:00.000Z', maxAnswers: 25 });
    for (const over of [{ closesAt: 'tomorrow' }, { closesAt: '1999-12-31T23:59:59.000Z' }, { maxAnswers: 0 }, { maxAnswers: 10001 }, { maxAnswers: 1.5 }, { maxAnswers: '5' }]) {
      expect((await failure(backend.saveForm({ ...saved, ...over } as Form, saved.revision))).code, JSON.stringify(over)).toBe('E_VALIDATION');
    }
    expect((await backend.getForm(form.id)).revision).toBe(saved.revision);
  });

  it('T-CLS-001: the closing date is not part of a version, and after it a new answer is E_FORM_CLOSED while a stored one is returned', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm({ ...form, closesAt: new Date(clock + 3_600_000).toISOString() });
    await backend.publishForm(form.id, made.revision);
    const version = await store.get('versions', `${form.id}:1`);
    expect((version?.doc as Version).form.closesAt).toBeUndefined();
    const pub = await backend.getPublicForm(form.id);
    expect(pub.closesAt).toEqual(expect.any(String));
    expect(pub.closedReason).toBeUndefined();
    const input = { id: 'answer-00001', version: 1, values: { main_dish: 'Soup' } };
    const one = await backend.sendAnswer(form.id, input);
    minutes(61);
    expect((await failure(backend.sendAnswer(form.id, { ...input, id: 'answer-00002' }))).code).toBe('E_FORM_CLOSED');
    expect(await backend.sendAnswer(form.id, input)).toEqual(one);
    expect(await backend.getPublicForm(form.id)).toMatchObject({ status: 'closed', closedReason: 'date' });
  });

  it('T-CLS-001: a date set later on a published form takes effect at once', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    const live = await backend.publishForm(form.id, made.revision);
    await backend.saveForm({ ...live, closesAt: new Date(clock - 3_600_000).toISOString() }, live.revision);
    expect((await failure(backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { main_dish: 'Soup' } }))).code).toBe('E_FORM_CLOSED');
  });

  it('T-FIL-007: closed by the designer is reported as closed, before the date and the limit', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm({ ...form, closesAt: new Date(clock - 3_600_000).toISOString(), maxAnswers: 1 });
    const live = await backend.publishForm(form.id, made.revision);
    await backend.closeForm(form.id, live.revision);
    expect(await backend.getPublicForm(form.id)).toMatchObject({ status: 'closed', closedReason: 'closed' });
  });

  it('T-CLS-002: when the limit is reached a new answer is E_LIMIT, a stored one is returned, and deleting one frees a place', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm({ ...form, maxAnswers: 2 });
    await backend.publishForm(form.id, made.revision);
    const send = (n: number) => backend.sendAnswer(form.id, { id: `answer-0000${n}`, version: 1, values: { main_dish: `Dish ${n}` } });
    await send(1);
    await send(2);
    expect((await failure(send(3))).code).toBe('E_LIMIT');
    expect(await store.get('answers', 'answer-00003')).toBeUndefined();
    expect((await send(2)).id).toBe('answer-00002');
    const pub = await backend.getPublicForm(form.id);
    expect(pub).toMatchObject({ status: 'closed', closedReason: 'limit' });
    expect(JSON.stringify(pub)).not.toMatch(/answerCount|"count"/);
    await backend.deleteAnswer(form.id, 'answer-00001');
    expect((await backend.getPublicForm(form.id)).status).toBe('published');
    await send(3);
    expect((await failure(send(4))).code).toBe('E_LIMIT');
  });

  it('T-CLS-003: two answers for the last place keep one and refuse the other with E_LIMIT', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm({ ...form, maxAnswers: 1 });
    await backend.publishForm(form.id, made.revision);
    const send = (n: number) => backend.sendAnswer(form.id, { id: `answer-0000${n}`, version: 1, values: { main_dish: `Dish ${n}` } }).then(() => 'stored', (e: unknown) => (e as BackendError).code);
    const results = await Promise.all([send(1), send(2), send(3)]);
    expect([...results].sort()).toEqual(['E_LIMIT', 'E_LIMIT', 'stored']);
    expect((await store.list('answers', { limit: 10, formId: form.id })).items).toHaveLength(1);
  });

  it('T-CPY-001: a copy names the title of the old form in its entry, a form opened from a file says so, and a gone source has neutral words', async () => {
    const { form } = buildForm('Event feedback', [{ label: 'Main dish' }]);
    await backend.createForm(form);
    const copy = { ...form, id: 'form-copy-0001', title: 'Copy of Event feedback' };
    await backend.createForm(copy, { kind: 'copy', from: form.id });
    const gone = { ...form, id: 'form-copy-0002' };
    await backend.createForm(gone, { kind: 'copy', from: 'form-missing-1' });
    const file = { ...form, id: 'form-file-0001' };
    await backend.createForm(file, { kind: 'import' });
    const first = async (id: string) => (await backend.listHistory(id)).items[0];
    expect(await first(copy.id)).toMatchObject({ kind: 'copy', summary: ['Copied from Event feedback'] });
    expect(await first(gone.id)).toMatchObject({ kind: 'copy', summary: ['Copied from another form'] });
    expect(await first(file.id)).toMatchObject({ kind: 'import', summary: ['Opened from a file'] });
    await backend.createForm(file, { kind: 'import' });
    expect((await backend.listHistory(file.id)).items).toHaveLength(1);
  });

  it('T-CLS-004: a form closed by its date says the date, a form closed by hand or by the limit does not', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm({ ...form, closesAt: '2030-01-01T10:00:30.000Z', maxAnswers: 1 });
    const live = await backend.publishForm(form.id, made.revision);
    expect(await backend.getPublicForm(form.id)).toMatchObject({ status: 'published', closesAt: '2030-01-01T10:00:30.000Z' });
    clock += 60_000;
    expect(await backend.getPublicForm(form.id)).toMatchObject({ status: 'closed', closedReason: 'date', closesAt: '2030-01-01T10:00:30.000Z' });
    await backend.saveForm({ ...live, closesAt: '2040-01-01T10:00:30.000Z' }, live.revision);
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { main_dish: 'Soup' } });
    const full = await backend.getPublicForm(form.id);
    expect(full).toMatchObject({ status: 'closed', closedReason: 'limit' });
    expect(full.closesAt).toBeUndefined();
  });

  it('T-CSV-001: a frozen version can be read for the CSV, and an unknown one is not found', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const made = await backend.createForm(form);
    await backend.publishForm(form.id, made.revision);
    const version = await backend.getVersion(form.id, 1);
    expect(version).toMatchObject({ formId: form.id, version: 1 });
    expect(version.form.closesAt).toBeUndefined();
    expect((await failure(backend.getVersion(form.id, 2))).code).toBe('E_NOT_FOUND');
    expect((await failure(backend.getVersion('form-missing-1', 1))).code).toBe('E_NOT_FOUND');
  });

  it('T-CLS-001: a draft is still not published, whatever the limit says', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    await backend.createForm({ ...form, maxAnswers: 1 });
    expect((await failure(backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: {} }))).code).toBe('E_FORM_NOT_PUBLISHED');
  });

  /** A Wizard of format 4: two Pages, the second with a Section. With `extraPages` more empty Pages, with `extraStages` more Stages. */
  const wizard = (options: { stages?: boolean; extraPages?: number; extraStages?: number } = {}): Form => {
    const { form, ids } = buildForm('Long form', [{ label: 'First' }, { label: 'Second' }, { label: 'Third' }], 'wiz');
    const [a, b, c] = [ids['First'] ?? '', ids['Second'] ?? '', ids['Third'] ?? ''];
    const items: Form['items'] = { ...form.items };
    delete items[form.root];
    items['sect-wiz-0001'] = { id: 'sect-wiz-0001', kind: 'container', title: 'Extras', children: [c] };
    items['page-wiz-0001'] = { id: 'page-wiz-0001', kind: 'container', level: 'page', title: 'Your details', children: [a, b] };
    items['page-wiz-0002'] = { id: 'page-wiz-0002', kind: 'container', level: 'page', title: 'More', children: ['sect-wiz-0001'] };
    const pages = ['page-wiz-0001', 'page-wiz-0002'];
    for (let i = 0; i < (options.extraPages ?? 0); i++) {
      items[`page-extra-${i}00`] = { id: `page-extra-${i}00`, kind: 'container', level: 'page', title: `Extra ${i}`, children: [] };
      pages.push(`page-extra-${i}00`);
    }
    let top = pages;
    if (options.stages || options.extraStages) {
      top = [];
      for (let i = 0; i < (options.extraStages ?? 0) + 2; i++) {
        items[`stage-wiz-000${i}`] = { id: `stage-wiz-000${i}`, kind: 'container', level: 'stage', title: `Part ${i}`, children: i === 0 ? pages : [] };
        top.push(`stage-wiz-000${i}`);
      }
    }
    items[form.root] = { id: form.root, kind: 'container', children: top };
    return { ...form, formatVersion: 4, layout: 'wizard', items };
  };

  it('T-FMT-004: a Wizard with Stages is stored, read back, published, and its version keeps the layout and the levels', async () => {
    const form = wizard({ stages: true });
    const made = await backend.createForm(form);
    expect(await backend.getForm(form.id)).toMatchObject({ formatVersion: 4, layout: 'wizard' });
    await backend.publishForm(form.id, made.revision);
    const version = await backend.getVersion(form.id, 1);
    expect(version.form.layout).toBe('wizard');
    expect(version.form.items['page-wiz-0001']).toMatchObject({ level: 'page' });
    expect(version.form.items['stage-wiz-0000']).toMatchObject({ level: 'stage' });
  });

  it('T-FMT-004: the answers of a Wizard are flat, and a name of a Page is refused', async () => {
    const form = wizard();
    const made = await backend.createForm(form);
    await backend.publishForm(form.id, made.revision);
    const values = { first: 'a', second: 'b', third: 'c' };
    expect((await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values })).values).toEqual(values);
    expect((await failure(backend.sendAnswer(form.id, { id: 'answer-00002', version: 1, values: { ...values, 'page-wiz-0001': 'x' } }))).code).toBe('E_VALIDATION');
    expect((await backend.listAnswers(form.id)).items).toHaveLength(1);
  });

  it('T-FMT-006: 21 Pages and 11 Stages are E_LIMIT and nothing is stored, 20 Pages and 10 Stages are stored', async () => {
    const tooManyPages = wizard({ extraPages: 19 });
    expect((await failure(backend.createForm(tooManyPages))).code).toBe('E_LIMIT');
    expect(await store.get('forms', tooManyPages.id)).toBeUndefined();
    const tooManyStages = wizard({ extraStages: 9 });
    expect((await failure(backend.createForm(tooManyStages))).code).toBe('E_LIMIT');
    expect(await store.get('forms', tooManyStages.id)).toBeUndefined();
    const fine = wizard({ extraPages: 18, extraStages: 8 });
    expect((await backend.createForm(fine)).id).toBe(fine.id);
  });

  it('T-FMT-004: a layout outside the three values and a Page inside a Page are E_VALIDATION', async () => {
    const good = wizard();
    expect((await failure(backend.createForm({ ...good, layout: 'book' as unknown as 'all' }))).code).toBe('E_VALIDATION');
    const page = good.items['page-wiz-0001'];
    if (page?.kind !== 'container') throw new Error('page expected');
    const nested = { ...good, items: { ...good.items, 'page-wiz-0001': { ...page, children: ['page-wiz-0002'] } } };
    expect((await failure(backend.createForm(nested))).code).toBe('E_VALIDATION');
  });

  it('T-FMT-004: a form of format 5 is refused and left as it is', async () => {
    const form = wizard();
    await store.create('forms', { id: form.id, doc: { ...form, formatVersion: 5, revision: 1 } });
    expect((await failure(backend.getForm(form.id))).code).toBe('E_FORMAT_TOO_NEW');
    expect((await store.get('forms', form.id))?.doc).toMatchObject({ formatVersion: 5 });
  });

  it.each([1, 2, 3])('T-FMT-004: a form of format %i stored on this device before format 4 opens, publishes and takes answers', async (format) => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    await store.create('forms', { id: form.id, doc: { ...form, formatVersion: format, revision: 1, createdAt: '2029-01-01T00:00:00.000Z', updatedAt: '2029-01-01T00:00:00.000Z' } });
    const read = await backend.getForm(form.id);
    expect(read.formatVersion).toBe(4);
    expect(read).not.toHaveProperty('layout');
    await backend.publishForm(form.id, read.revision);
    expect((await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { main_dish: 'Rice' } })).values).toEqual({ main_dish: 'Rice' });
    expect((await backend.getVersion(form.id, 1)).form).not.toHaveProperty('layout');
  });

  it('T-DCL-001: a form with an information text, a declaration Page, a closing text and the review switch works on this device, and the wording is frozen', async () => {
    const { form } = wizardOf('Visit', [
      { title: 'Details', questions: [{ label: 'Your name' }] },
      { title: 'Declaration', declaration: true, info: ['I declare that this is true.'], questions: [{ label: 'I agree', type: 'agree', required: true }] },
    ]);
    const made = await backend.createForm({ ...form, closing: 'We will write to you.', review: false });
    expect(made).toMatchObject({ closing: 'We will write to you.', review: false });
    const live = await backend.publishForm(form.id, made.revision);
    expect((await backend.getVersion(form.id, 1)).form).toMatchObject({ closing: 'We will write to you.', review: false });
    const info = Object.values(live.items).find((item) => item.kind === ('info' as string));
    expect(info).toMatchObject({ text: 'I declare that this is true.' });
    await backend.saveForm({ ...live, closing: 'Changed.' }, live.revision);
    expect((await backend.getPublicForm(form.id)).form.closing).toBe('We will write to you.');
    expect((await failure(backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { your_name: 'Sam' } }))).code).toBe('E_VALIDATION');
    expect((await failure(backend.sendAnswer(form.id, { id: 'answer-00002', version: 1, values: { your_name: 'Sam', i_agree: 'true', [(info as { id: string }).id]: 'x' } }))).code).toBe('E_VALIDATION');
    expect((await backend.sendAnswer(form.id, { id: 'answer-00003', version: 1, values: { your_name: 'Sam', i_agree: 'true' } })).values).toEqual({ your_name: 'Sam', i_agree: 'true' });
  });

  it('T-HIS-008: history keeps the layout, and a restore of an old snapshot gives format 4', async () => {
    const form = wizard();
    const made = await backend.createForm(form);
    minutes(1);
    const flat = buildForm('Long form', [{ label: 'First' }], 'wiz').form;
    const saved = await backend.saveForm({ ...flat, id: form.id, revision: made.revision }, made.revision);
    const entries = (await backend.listHistory(form.id)).items;
    const first = entries[entries.length - 1];
    if (!first) throw new Error('an entry was expected');
    expect((await backend.getHistoryEntry(form.id, first.id)).form.layout).toBe('wizard');
    const restored = await backend.restoreHistoryEntry(form.id, first.id, saved.revision);
    expect(restored).toMatchObject({ formatVersion: 4, layout: 'wizard' });
  });
}

describe('device backend on the memory store', () => {
  rulesOf(() => Promise.resolve(createMemoryStore()));
});

describe('device backend on the browser store', () => {
  rulesOf(() => openIdbStore(new IDBFactory()));
});
