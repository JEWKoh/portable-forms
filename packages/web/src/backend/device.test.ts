import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { beforeEach, describe, expect, it } from 'vitest';
import { addQuestion, createMemoryStore, deleteQuestion, newId, type Form, type Store, type Version } from '@portable-forms/core';
import { createDeviceBackend } from './device';
import { openIdbStore } from './idb';
import { BackendError, type FormsBackend } from './types';
import { buildForm, must, survey } from '../testing/fixtures';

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

  it('T-FRM-001: the list shows newest first with the number of answers', async () => {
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
    expect([...collections]).toEqual(['forms']);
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

  it('T-STO-004: a form of format 0 is read as format 2', async () => {
    // Format 0 was a flat list of questions and had no formatVersion.
    await store.create('forms', { id: 'form-000001', doc: { id: 'form-000001', title: 'Old form', questions: [{ id: 'question-0001', type: 'text', label: 'Main dish' }] } });
    const read = await backend.getForm('form-000001');
    expect(read.formatVersion).toBe(2);
    expect(read.items['question-0001']).toMatchObject({ kind: 'question', type: 'shortText', label: 'Main dish' });
  });
}

describe('device backend on the memory store', () => {
  rulesOf(() => Promise.resolve(createMemoryStore()));
});

describe('device backend on the browser store', () => {
  rulesOf(() => openIdbStore(new IDBFactory()));
});
