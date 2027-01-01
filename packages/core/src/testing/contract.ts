import { describe, expect, it } from 'vitest';
import type { Collection, Store } from '../store/types.js';

const COLLECTIONS: Collection[] = ['forms', 'versions', 'answers', 'history'];

/**
 * The one contract every store must pass (D-05, F-STO-03): memory, browser storage, PostgreSQL, MongoDB.
 * `makeStore` returns an empty store that nothing else uses. Each test calls it again.
 * Test names carry T-STO-003 (the contract), T-STO-009 (nested frozenNames), T-DATA-001 (order and exactness of ids) and T-HIS-010 (the history collection).
 */
export function storeContract(makeStore: () => Store | Promise<Store>, name = 'store'): void {
  describe(`${name} follows the store contract`, () => {
    it('T-STO-003: a missing record is undefined', async () => {
      const store = await makeStore();
      for (const c of COLLECTIONS) expect(await store.get(c, 'missing-0001')).toBeUndefined();
    });

    it('T-STO-003: create stores a record at revision 1 and get returns it', async () => {
      const store = await makeStore();
      const made = await store.create('forms', { id: 'form-000001', doc: { title: 'A' } });
      expect(made.created).toBe(true);
      expect(made.record).toMatchObject({ id: 'form-000001', revision: 1, doc: { title: 'A' } });
      expect(typeof made.record.createdAt).toBe('string');
      expect(Number.isNaN(Date.parse(made.record.createdAt))).toBe(false);
      expect(await store.get('forms', 'form-000001')).toEqual(made.record);
    });

    it('T-STO-003: create keeps the form id of a version or an answer', async () => {
      const store = await makeStore();
      const made = await store.create('answers', { id: 'answer-00001', formId: 'form-000001', doc: { values: {} } });
      expect(made.record.formId).toBe('form-000001');
      expect((await store.get('answers', 'answer-00001'))?.formId).toBe('form-000001');
    });

    it('T-STO-003: create of an id that exists changes nothing and says so', async () => {
      const store = await makeStore();
      const first = await store.create('forms', { id: 'form-000001', doc: { title: 'A' } });
      const second = await store.create('forms', { id: 'form-000001', doc: { title: 'Other' } });
      expect(second.created).toBe(false);
      expect(second.record).toEqual(first.record);
      expect((await store.get('forms', 'form-000001'))?.doc).toEqual({ title: 'A' });
    });

    it('T-STO-003: replace with the right revision stores the new document at the next revision', async () => {
      const store = await makeStore();
      const first = await store.create('forms', { id: 'form-000001', doc: { title: 'A' } });
      const done = await store.replace('forms', 'form-000001', 1, { title: 'B' });
      expect(done.ok).toBe(true);
      if (!done.ok) return;
      expect(done.record).toMatchObject({ revision: 2, doc: { title: 'B' }, createdAt: first.record.createdAt });
      expect(await store.get('forms', 'form-000001')).toEqual(done.record);
    });

    it('T-STO-003: replace with an old revision is a conflict and changes nothing', async () => {
      const store = await makeStore();
      await store.create('forms', { id: 'form-000001', doc: { title: 'A' } });
      await store.replace('forms', 'form-000001', 1, { title: 'B' });
      const stale = await store.replace('forms', 'form-000001', 1, { title: 'C' });
      expect(stale).toEqual({ ok: false, reason: 'conflict' });
      expect((await store.get('forms', 'form-000001'))?.doc).toEqual({ title: 'B' });
    });

    it('T-STO-003: replace of a missing record is not-found', async () => {
      const store = await makeStore();
      expect(await store.replace('forms', 'missing-0001', 1, {})).toEqual({ ok: false, reason: 'not-found' });
    });

    it('T-STO-003: delete removes the record, and says whether there was one', async () => {
      const store = await makeStore();
      await store.create('forms', { id: 'form-000001', doc: {} });
      expect(await store.delete('forms', 'form-000001')).toBe(true);
      expect(await store.get('forms', 'form-000001')).toBeUndefined();
      expect(await store.delete('forms', 'form-000001')).toBe(false);
    });

    it('T-STO-003: the collections are apart', async () => {
      const store = await makeStore();
      for (const c of COLLECTIONS) await store.create(c, { id: 'same-id-0001', doc: { in: c } });
      for (const c of COLLECTIONS) expect((await store.get(c, 'same-id-0001'))?.doc).toEqual({ in: c });
      await store.delete('versions', 'same-id-0001');
      expect(await store.get('forms', 'same-id-0001')).toBeDefined();
      expect(await store.get('answers', 'same-id-0001')).toBeDefined();
      expect((await store.list('versions', { limit: 10 })).items).toEqual([]);
      await store.delete('history', 'same-id-0001');
      expect(await store.get('answers', 'same-id-0001')).toBeDefined();
    });

    it('T-STO-003: documents come back as they went in, with any JSON value and any text', async () => {
      const store = await makeStore();
      const doc = { text: 'é 日本語 👍 "quoted" \\ back\nline', n: [1, 2.5, -3, 0], nested: { a: [{ b: null }], t: true, f: false }, empty: {}, list: [] };
      await store.create('forms', { id: 'form-000001', doc });
      expect((await store.get('forms', 'form-000001'))?.doc).toEqual(doc);
    });

    it('T-STO-009: a form with frozenNames keeps the nested maps of ids and option values through create and replace (D-21)', async () => {
      const store = await makeStore();
      const frozen = { 'q-000001': { dataName: 'age', options: { 'o-000001': '18_or_over', 'o-000002': 'under_18' } }, 'q-000002': { dataName: 'mail' } };
      await store.create('forms', { id: 'form-000001', doc: { title: 'One', frozenNames: frozen } });
      expect((await store.get('forms', 'form-000001'))?.doc).toEqual({ title: 'One', frozenNames: frozen });
      const more = { ...frozen, 'q-000003': { dataName: 'mail_2' } };
      const done = await store.replace('forms', 'form-000001', 1, { title: 'Two', frozenNames: more });
      expect(done.ok).toBe(true);
      expect((await store.get('forms', 'form-000001'))?.doc).toEqual({ title: 'Two', frozenNames: more });
    });

    it('T-STO-003: changing what was returned or given does not change the stored record', async () => {
      const store = await makeStore();
      const doc = { list: ['a'] };
      await store.create('forms', { id: 'form-000001', doc });
      doc.list.push('changed-after-create');
      const got = await store.get('forms', 'form-000001');
      (got?.doc as { list: string[] }).list.push('changed-after-get');
      expect((await store.get('forms', 'form-000001'))?.doc).toEqual({ list: ['a'] });
    });

    it('T-STO-003: list gives the newest first', async () => {
      const store = await makeStore();
      for (const id of ['form-000001', 'form-000002', 'form-000003']) await store.create('forms', { id, doc: {} });
      const page = await store.list('forms', { limit: 10 });
      expect(page.items.map((r) => r.id)).toEqual(['form-000003', 'form-000002', 'form-000001']);
      expect(page.nextCursor).toBeUndefined();
    });

    it('T-STO-003: a replaced record keeps its place in the list', async () => {
      const store = await makeStore();
      for (const id of ['form-000001', 'form-000002']) await store.create('forms', { id, doc: {} });
      await store.replace('forms', 'form-000001', 1, { changed: true });
      expect((await store.list('forms', { limit: 10 })).items.map((r) => r.id)).toEqual(['form-000002', 'form-000001']);
    });

    it('T-STO-003: cursor pages cover all records once, with no repeat', async () => {
      const store = await makeStore();
      const ids = Array.from({ length: 30 }, (_, i) => `answer-${String(i + 1).padStart(5, '0')}`);
      for (const id of ids) await store.create('answers', { id, doc: {} });
      const seen: string[] = [];
      let cursor: string | undefined;
      let pages = 0;
      do {
        const page = await store.list('answers', cursor === undefined ? { limit: 10 } : { limit: 10, cursor });
        expect(page.items.length).toBeLessThanOrEqual(10);
        seen.push(...page.items.map((r) => r.id));
        cursor = page.nextCursor;
        pages++;
      } while (cursor !== undefined && pages < 10);
      expect(pages).toBe(3);
      expect(seen).toEqual([...ids].reverse());
    });

    it('T-STO-003: a record added between two pages does not shift or repeat the next page', async () => {
      const store = await makeStore();
      for (const id of ['form-000001', 'form-000002', 'form-000003', 'form-000004']) await store.create('forms', { id, doc: {} });
      const first = await store.list('forms', { limit: 2 });
      expect(first.items.map((r) => r.id)).toEqual(['form-000004', 'form-000003']);
      await store.create('forms', { id: 'form-000005', doc: {} });
      await store.delete('forms', 'form-000003');
      const second = await store.list('forms', { limit: 2, cursor: first.nextCursor as string });
      expect(second.items.map((r) => r.id)).toEqual(['form-000002', 'form-000001']);
      expect(second.nextCursor).toBeUndefined();
    });

    it('T-STO-003: list can be limited to the records of one form', async () => {
      const store = await makeStore();
      await store.create('answers', { id: 'answer-00001', formId: 'form-00000A', doc: {} });
      await store.create('answers', { id: 'answer-00002', formId: 'form-00000B', doc: {} });
      await store.create('answers', { id: 'answer-00003', formId: 'form-00000A', doc: {} });
      const page = await store.list('answers', { limit: 10, formId: 'form-00000A' });
      expect(page.items.map((r) => r.id)).toEqual(['answer-00003', 'answer-00001']);
    });

    it('T-STO-003: a bad limit or a bad cursor is refused, not ignored', async () => {
      const store = await makeStore();
      await store.create('forms', { id: 'form-000001', doc: {} });
      await expect(store.list('forms', { limit: 0 })).rejects.toThrow();
      await expect(store.list('forms', { limit: 1.5 })).rejects.toThrow();
      await expect(store.list('forms', { limit: 10, cursor: 'not a cursor' })).rejects.toThrow();
    });

    it('T-STO-003: of two replaces with the same revision exactly one wins', async () => {
      const store = await makeStore();
      await store.create('forms', { id: 'form-000001', doc: { n: 0 } });
      const results = await Promise.all([store.replace('forms', 'form-000001', 1, { n: 1 }), store.replace('forms', 'form-000001', 1, { n: 2 })]);
      expect(results.filter((r) => r.ok)).toHaveLength(1);
      expect(results.filter((r) => !r.ok)).toEqual([{ ok: false, reason: 'conflict' }]);
      expect((await store.get('forms', 'form-000001'))?.revision).toBe(2);
    });

    it('T-STO-003: of two creates with the same id exactly one creates', async () => {
      const store = await makeStore();
      const results = await Promise.all([store.create('answers', { id: 'answer-00001', doc: { n: 1 } }), store.create('answers', { id: 'answer-00001', doc: { n: 2 } })]);
      expect(results.filter((r) => r.created)).toHaveLength(1);
      expect(results[0].record).toEqual(results[1].record);
    });

    it('T-DATA-001: ids are exact and case sensitive, and odd ids keep their order in pages and cursors', async () => {
      const store = await makeStore();
      const ids = ['a', 'B', '_', 'é', '10', '9', 'A'];
      for (const id of ids) await store.create('forms', { id, doc: { id } });
      for (const id of ids) expect((await store.get('forms', id))?.doc).toEqual({ id });
      const seen: string[] = [];
      let cursor: string | undefined;
      do {
        const page = await store.list('forms', cursor === undefined ? { limit: 2 } : { limit: 2, cursor });
        seen.push(...page.items.map((r) => r.id));
        cursor = page.nextCursor;
      } while (cursor !== undefined);
      expect(seen).toEqual([...ids].reverse());
      expect(await store.get('forms', 'b')).toBeUndefined();
      expect(await store.get('forms', 'e')).toBeUndefined();
    });

    it('T-HIS-010: history records keep the form id, come newest first per form, and a replaced one keeps its place', async () => {
      const store = await makeStore();
      await store.create('history', { id: 'entry-000001', formId: 'form-00000A', doc: { n: 1 } });
      await store.create('history', { id: 'entry-000002', formId: 'form-00000B', doc: { n: 2 } });
      await store.create('history', { id: 'entry-000003', formId: 'form-00000A', doc: { n: 3 } });
      expect((await store.get('history', 'entry-000002'))?.formId).toBe('form-00000B');
      await store.replace('history', 'entry-000001', 1, { n: 10 });
      const page = await store.list('history', { limit: 10, formId: 'form-00000A' });
      expect(page.items.map((r) => [r.id, r.revision])).toEqual([['entry-000003', 1], ['entry-000001', 2]]);
      expect((await store.list('history', { limit: 10 })).items).toHaveLength(3);
    });

    it('T-HIS-010: a history record holds a whole form snapshot as it went in, and can be deleted by id', async () => {
      const store = await makeStore();
      const doc = { kind: 'edit', summary: ['2 questions added'], form: { items: { 'q-000001': { label: 'é 日本語 "quoted"' } }, frozenNamesAbsent: true } };
      await store.create('history', { id: 'entry-000001', formId: 'form-00000A', doc });
      expect((await store.get('history', 'entry-000001'))?.doc).toEqual(doc);
      expect(await store.delete('history', 'entry-000001')).toBe(true);
      expect(await store.delete('history', 'entry-000001')).toBe(false);
    });
  });
}
