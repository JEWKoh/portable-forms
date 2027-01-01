import { describe, expect, it } from 'vitest';
import { CoreError } from '../errors.js';
import { storeContract } from '../testing/index.js';
import { createMemoryStore } from './memory.js';

storeContract(() => createMemoryStore(), 'memory store');

describe('memory store', () => {
  it('createdAt comes from the clock that was given', async () => {
    const store = createMemoryStore({ now: () => new Date('2027-03-04T05:06:07.000Z') });
    const made = await store.create('forms', { id: 'form-000001', doc: {} });
    expect(made.record.createdAt).toBe('2027-03-04T05:06:07.000Z');
  });

  it('a bad limit and a bad cursor are E_BAD_REQUEST', async () => {
    const store = createMemoryStore();
    for (const options of [{ limit: 0 }, { limit: 1001 }, { limit: 5, cursor: '12' }, { limit: 5, cursor: 'x:y' }]) {
      await expect(store.list('forms', options)).rejects.toSatisfy((e: unknown) => e instanceof CoreError && e.code === 'E_BAD_REQUEST');
    }
  });

  it('a document that is not JSON is refused instead of being stored half', async () => {
    const store = createMemoryStore();
    await expect(store.create('forms', { id: 'form-000001', doc: undefined })).rejects.toThrow();
    expect(await store.get('forms', 'form-000001')).toBeUndefined();
  });

  it('ids like __proto__ are plain ids', async () => {
    const store = createMemoryStore();
    await store.create('forms', { id: '__proto__', doc: { x: 1 } });
    expect((await store.get('forms', '__proto__'))?.doc).toEqual({ x: 1 });
    expect(await store.get('forms', 'constructor')).toBeUndefined();
  });
});
