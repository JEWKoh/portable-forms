import { describe, expect, it } from 'vitest';
import { answerGate, answerPlace, countAnswers } from './answerGate.js';
import { createMemoryStore } from './store/memory.js';

const NOW = '2028-03-01T17:00:00.000Z';
const open = { status: 'published' as const };

describe('the answer gate', () => {
  it('T-CLS-001: a published form with no date and no limit is open', () => {
    expect(answerGate(open, { now: NOW, storedCount: 0 })).toEqual({ open: true });
    expect(answerGate(open, { now: NOW, storedCount: 99999 })).toEqual({ open: true });
  });

  it('T-CLS-001: a closing date that has passed gives E_FORM_CLOSED, the same second too', () => {
    expect(answerGate({ ...open, closesAt: '2028-03-01T16:59:59.999Z' }, { now: NOW, storedCount: 0 })).toEqual({ open: false, code: 'E_FORM_CLOSED', reason: 'date' });
    expect(answerGate({ ...open, closesAt: NOW }, { now: NOW, storedCount: 0 })).toEqual({ open: false, code: 'E_FORM_CLOSED', reason: 'date' });
    expect(answerGate({ ...open, closesAt: '2028-03-01T17:00:00.001Z' }, { now: NOW, storedCount: 0 })).toEqual({ open: true });
  });

  it('T-CLS-001: a form closed by the designer gives E_FORM_CLOSED with the reason closed', () => {
    expect(answerGate({ status: 'closed' }, { now: NOW, storedCount: 0 })).toEqual({ open: false, code: 'E_FORM_CLOSED', reason: 'closed' });
  });

  it('T-CLS-002: the limit refuses when the stored answers have reached it', () => {
    const form = { ...open, maxAnswers: 3 };
    expect(answerGate(form, { now: NOW, storedCount: 2 })).toEqual({ open: true });
    expect(answerGate(form, { now: NOW, storedCount: 3 })).toEqual({ open: false, code: 'E_LIMIT', reason: 'limit' });
    expect(answerGate(form, { now: NOW, storedCount: 4 })).toEqual({ open: false, code: 'E_LIMIT', reason: 'limit' });
  });

  it('T-CLS-001: the order is closed, date, not published, limit', () => {
    const all = { status: 'closed' as const, closesAt: '2020-01-01T00:00:00.000Z', maxAnswers: 1 };
    expect(answerGate(all, { now: NOW, storedCount: 5 })).toMatchObject({ reason: 'closed' });
    expect(answerGate({ ...all, status: 'published' }, { now: NOW, storedCount: 5 })).toMatchObject({ reason: 'date' });
    const noDate = { status: 'draft' as const, maxAnswers: 1 };
    expect(answerGate(noDate, { now: NOW, storedCount: 5 })).toEqual({ open: false, code: 'E_FORM_NOT_PUBLISHED', reason: 'draft' });
    expect(answerGate({ ...noDate, status: 'published' }, { now: NOW, storedCount: 5 })).toMatchObject({ reason: 'limit' });
  });

  it('T-CLS-001: an answer that was stored before is returned, also after the date, when closed and when full', () => {
    const all = { status: 'closed' as const, closesAt: '2020-01-01T00:00:00.000Z', maxAnswers: 1 };
    expect(answerGate(all, { now: NOW, storedCount: 5, replay: true })).toEqual({ open: true });
    expect(answerGate({ ...open, maxAnswers: 1 }, { now: NOW, storedCount: 1, replay: true })).toEqual({ open: true });
  });
});

describe('counting stored answers', () => {
  async function storeWith(n: number): Promise<ReturnType<typeof createMemoryStore>> {
    const store = createMemoryStore();
    for (let i = 0; i < n; i++) await store.create('answers', { id: `answer-${String(i).padStart(5, '0')}`, formId: 'form-00000A', doc: {} });
    await store.create('answers', { id: 'answer-other', formId: 'form-00000B', doc: {} });
    return store;
  }

  it('T-CLS-002: only the answers of the form are counted', async () => {
    expect(await countAnswers(await storeWith(7), 'form-00000A', 100)).toBe(7);
    expect(await countAnswers(await storeWith(0), 'form-00000A', 100)).toBe(0);
  });

  it('T-CLS-002: counting stops once the wanted number is reached, and pages of 1000 are followed', async () => {
    const store = await storeWith(2500);
    expect(await countAnswers(store, 'form-00000A', 2)).toBeGreaterThanOrEqual(2);
    expect(await countAnswers(store, 'form-00000A', 3000)).toBe(2500);
  });

  it('T-CLS-002: a deleted answer frees a place', async () => {
    const store = await storeWith(3);
    const before = await countAnswers(store, 'form-00000A', 10);
    await store.delete('answers', 'answer-00000');
    expect(before - (await countAnswers(store, 'form-00000A', 10))).toBe(1);
  });
});

describe('the place of an answer', () => {
  async function storeWith(n: number): Promise<ReturnType<typeof createMemoryStore>> {
    const store = createMemoryStore();
    for (let i = 0; i < n; i++) await store.create('answers', { id: `answer-${String(i).padStart(5, '0')}`, formId: 'form-00000A', doc: {} });
    await store.create('answers', { id: 'answer-other', formId: 'form-00000B', doc: {} });
    return store;
  }

  it('T-CLS-003: the place is the number of answers of the form that were stored before it', async () => {
    const store = await storeWith(5);
    expect(await answerPlace(store, 'form-00000A', 'answer-00000', 100)).toBe(0);
    expect(await answerPlace(store, 'form-00000A', 'answer-00003', 100)).toBe(3);
    expect(await answerPlace(store, 'form-00000A', 'answer-00004', 100)).toBe(4);
  });

  it('T-CLS-003: an answer of another form or a missing one has no older answer', async () => {
    const store = await storeWith(3);
    expect(await answerPlace(store, 'form-00000A', 'answer-other', 100)).toBe(0);
    expect(await answerPlace(store, 'form-00000A', 'answer-nothing', 100)).toBe(0);
  });

  it('T-CLS-003: counting stops at the wanted number and follows pages of 1000', async () => {
    const store = await storeWith(2500);
    expect(await answerPlace(store, 'form-00000A', 'answer-02499', 5000)).toBe(2499);
    expect(await answerPlace(store, 'form-00000A', 'answer-02499', 3)).toBeGreaterThanOrEqual(3);
  });
});
