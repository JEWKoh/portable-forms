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

  it('T-STO-002: only the three collections are created', async () => {
    const factory = new IDBFactory();
    await openIdbStore(factory);
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = factory.open('portable-forms');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error('open failed'));
    });
    expect([...db.objectStoreNames].sort()).toEqual(['pf_answers', 'pf_forms', 'pf_versions']);
    db.close();
  });
});
