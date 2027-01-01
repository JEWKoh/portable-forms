import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { describe, expect, it } from 'vitest';
import { storeContract } from '@portable-forms/core/testing';
import { openIdbStore } from './idb';

// The browser store follows the same contract as the memory store, PostgreSQL and MongoDB (F-STO-03).
storeContract(() => openIdbStore(new IDBFactory()), 'browser store (IndexedDB)');

describe('browser store (IndexedDB)', () => {
  it('T-STO-002: records stay after the store is opened again', async () => {
    const factory = new IDBFactory();
    const first = await openIdbStore(factory);
    await first.create('forms', { id: 'form-000001', doc: { title: 'Lunch order' } });
    const second = await openIdbStore(factory);
    expect((await second.get('forms', 'form-000001'))?.doc).toEqual({ title: 'Lunch order' });
  });

  it('T-STO-002: only the four collections are created', async () => {
    const factory = new IDBFactory();
    await openIdbStore(factory);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open('portable-forms');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('open failed'));
    });
    expect([...db.objectStoreNames].sort()).toEqual(['pf_answers', 'pf_forms', 'pf_history', 'pf_versions']);
    db.close();
  });

  it('T-HIS-010: a database made with three stores gets the history store and keeps its records', async () => {
    const factory = new IDBFactory();
    await new Promise<void>((resolve, reject) => {
      const request = factory.open('portable-forms', 1);
      request.onupgradeneeded = () => {
        for (const name of ['pf_forms', 'pf_versions', 'pf_answers']) {
          const made = request.result.createObjectStore(name, { keyPath: 'id' });
          made.createIndex('seq', 'seq', { unique: true });
          made.createIndex('formSeq', ['formId', 'seq'], { unique: true });
        }
        request.transaction?.objectStore('pf_forms').add({ id: 'form-000001', revision: 1, doc: { title: 'Old' }, createdAt: '2027-01-01T00:00:00.000Z', seq: 1 });
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error ?? new Error('open failed'));
    });
    const store = await openIdbStore(factory);
    expect((await store.get('forms', 'form-000001'))?.doc).toEqual({ title: 'Old' });
    await store.create('history', { id: 'entry-000001', formId: 'form-000001', doc: { kind: 'edit' } });
    expect((await store.list('history', { limit: 10, formId: 'form-000001' })).items).toHaveLength(1);
  });
});
