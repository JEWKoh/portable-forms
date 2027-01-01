import { describe, expect, it } from 'vitest';
import { editForm, editQuestion } from '../editor/commands.js';
import type { Form, Question } from '../format/types.js';
import { publishForm } from '../publish.js';
import { createMemoryStore } from '../store/memory.js';
import { counter, emptyForm, formWithCount, question, surveyForm, withQuestions } from '../testing/fixtures.js';
import {
  COALESCE_MS,
  entriesToDelete,
  KEEP_OTHER,
  nextEntry,
  recordHistory,
  restoreForm,
  snapshotOf,
  type HistoryEntry,
  type HistoryKind,
} from './index.js';

function must<T>(r: { ok: true; value: T } | { ok: false; code: string }): T {
  if (!r.ok) throw new Error(`expected ok, got ${r.code}`);
  return r.value;
}

/** A time text: minutes and seconds after 10:00:00 on one day. */
function at(minutes: number, seconds = 0): string {
  return new Date(Date.UTC(2027, 0, 1, 10, 0, 0) + (minutes * 60 + seconds) * 1000).toISOString();
}

function base(): Form {
  return withQuestions(emptyForm(), question('q-000001'), question('q-000002'));
}

function relabelled(form: Form, label: string): Form {
  return must(editQuestion(form, 'q-000001', { label }));
}

function entry(over: Partial<HistoryEntry> = {}): HistoryEntry {
  const form = snapshotOf(base());
  return { id: 'entry-000001', formId: form.id, kind: 'edit', startedAt: at(0), at: at(0), summary: ['x'], closed: false, form, ...over };
}

describe('snapshotOf', () => {
  it('T-HIS-001: the snapshot has no published version and no frozen names, and keeps the rest', () => {
    const published = must(publishForm(surveyForm(), at(0))).form;
    const limited = must(editForm(published, { closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 9 }));
    const snap = snapshotOf(limited);
    expect('publishedVersion' in snap || 'frozenNames' in snap).toBe(false);
    expect(snap).toMatchObject({ id: limited.id, status: 'published', revision: limited.revision, closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 9 });
    expect(snap.items).toEqual(limited.items);
  });

  it('T-HIS-001: the snapshot shares nothing with the form', () => {
    const form = base();
    const snap = snapshotOf(form);
    expect(snap.items).not.toBe(form.items);
    expect(snap.items['q-000001']).not.toBe(form.items['q-000001']);
  });
});

describe('the window of one entry', () => {
  const ids = counter('entry');

  it('T-HIS-002: the window is 10 minutes and 50 other entries are kept', () => {
    expect(COALESCE_MS).toBe(600000);
    expect(KEEP_OTHER).toBe(50);
  });

  it('T-HIS-002: a first change makes a new open edit entry', () => {
    const next = nextEntry({ form: base(), now: at(0), kind: 'edit', ids });
    expect(next.action).toBe('create');
    expect(next.entry).toMatchObject({ id: 'entry-000001', formId: base().id, kind: 'edit', startedAt: at(0), at: at(0), closed: false });
  });

  it('T-HIS-002: a change 9 minutes 59 seconds later replaces the open entry and keeps its start', () => {
    const latest = entry({ startedAt: at(0), at: at(0) });
    const form = relabelled(base(), 'Other');
    const next = nextEntry({ latest, form, now: at(9, 59), kind: 'edit', ids });
    expect(next.action).toBe('replace');
    expect(next.entry).toMatchObject({ id: 'entry-000001', startedAt: at(0), at: at(9, 59), closed: false });
    expect(next.entry.form).toEqual(snapshotOf(form));
  });

  it('T-HIS-002: the window counts from the last change, not from the start', () => {
    const latest = entry({ startedAt: at(0), at: at(8) });
    expect(nextEntry({ latest, form: base(), now: at(17), kind: 'edit', ids }).action).toBe('replace');
    expect(nextEntry({ latest, form: base(), now: at(18), kind: 'edit', ids }).action).toBe('create');
  });

  it('T-HIS-002: a change exactly 10 minutes later starts a new entry', () => {
    const next = nextEntry({ latest: entry(), form: base(), now: at(10), kind: 'edit', ids });
    expect(next.action).toBe('create');
    expect(next.entry.startedAt).toBe(at(10));
    expect(next.closes).toBeUndefined();
  });

  it('T-HIS-002: a closed edit, a publish entry and a restore entry take no more changes', () => {
    for (const latest of [entry({ closed: true }), entry({ kind: 'publish', closed: true, version: 1 }), entry({ kind: 'restore', closed: true })]) {
      expect(nextEntry({ latest, form: base(), now: at(1), kind: 'edit', ids }).action, latest.kind).toBe('create');
    }
  });

  it('T-HIS-002: publishing adds a publish entry with its version and closes the open edit', () => {
    const latest = entry();
    const next = nextEntry({ latest, form: base(), now: at(1), kind: 'publish', version: 3, ids });
    expect(next.action).toBe('create');
    expect(next.entry).toMatchObject({ kind: 'publish', version: 3, closed: true, summary: ['Published version 3'] });
    expect(next.closes).toEqual({ ...latest, closed: true });
  });

  it('T-HIS-002: a change after a publish starts a new entry', () => {
    const publish = nextEntry({ latest: entry(), form: base(), now: at(1), kind: 'publish', version: 1, ids }).entry;
    expect(nextEntry({ latest: publish, form: base(), now: at(2), kind: 'edit', ids }).action).toBe('create');
  });

  it('T-HIS-002: publishing with nothing open closes nothing', () => {
    expect(nextEntry({ form: base(), now: at(1), kind: 'publish', version: 1, ids }).closes).toBeUndefined();
    expect(nextEntry({ latest: entry({ closed: true }), form: base(), now: at(1), kind: 'publish', version: 1, ids }).closes).toBeUndefined();
  });

  it.each<[HistoryKind, string[]]>([
    ['create', ['Form created']],
    ['import', ['Imported from a file']],
    ['restore', ['Restored an older state']],
  ])('T-HIS-001: a %s entry is closed and says %j', (kind, summary) => {
    const next = nextEntry({ form: base(), now: at(0), kind, ids });
    expect(next.entry).toMatchObject({ kind, closed: true, summary });
  });

  it('T-HIS-001: a caller may give the words, and a restore remembers its source', () => {
    const next = nextEntry({ form: base(), now: at(0), kind: 'copy', summary: ['Copied from Lunch'], ids });
    expect(next.entry.summary).toEqual(['Copied from Lunch']);
    expect(nextEntry({ form: base(), now: at(0), kind: 'restore', restoredFrom: 'entry-000009', ids }).entry.restoredFrom).toBe('entry-000009');
  });

  it('T-HIS-001: the words of an edit count what changed since the entry before', () => {
    const previous = entry({ id: 'entry-000001' });
    const latest = entry({ id: 'entry-000002', at: at(20), startedAt: at(20), form: snapshotOf(relabelled(base(), 'Other')) });
    const form = withQuestions(relabelled(base(), 'Other'), question('q-000003'));
    const replaced = nextEntry({ latest, previous, form, now: at(21), kind: 'edit', ids });
    expect(replaced.entry.summary).toEqual(['1 question added', '1 changed']);
    const created = nextEntry({ latest: previous, form, now: at(40), kind: 'edit', ids });
    expect(created.entry.summary).toEqual(['1 question added', '1 changed']);
  });

  it('T-HIS-001: an edit that changes nothing says so', () => {
    expect(nextEntry({ latest: entry({ closed: true }), form: base(), now: at(1), kind: 'edit', ids }).entry.summary).toEqual(['No changes']);
  });
});

describe('what is kept', () => {
  const make = (n: number, kind: HistoryKind): HistoryEntry => entry({ id: `entry-${String(n).padStart(6, '0')}`, kind, closed: true });

  it('T-HIS-003: all publish entries and the newest 50 others stay', () => {
    const all: HistoryEntry[] = [];
    for (let n = 140; n >= 1; n--) all.push(make(n, n % 20 === 0 ? 'publish' : 'edit'));
    const gone = entriesToDelete(all);
    const kept = all.filter((e) => !gone.includes(e.id));
    expect(all.filter((e) => e.kind === 'publish')).toHaveLength(7);
    expect(kept.filter((e) => e.kind === 'publish')).toHaveLength(7);
    expect(kept.filter((e) => e.kind !== 'publish')).toHaveLength(50);
    expect(kept.filter((e) => e.kind !== 'publish')[0]).toBe(all.filter((e) => e.kind !== 'publish')[0]);
  });

  it('T-HIS-003: exactly 50 others and nothing to delete', () => {
    const all = Array.from({ length: 50 }, (_, i) => make(50 - i, 'edit'));
    expect(entriesToDelete(all)).toEqual([]);
    expect(entriesToDelete([make(51, 'edit'), ...all])).toEqual(['entry-000001']);
  });

  it('T-HIS-003: restore, copy, create and import entries count as others', () => {
    const all = [...Array.from({ length: 50 }, (_, i) => make(60 - i, 'restore')), make(5, 'create'), make(4, 'publish')];
    expect(entriesToDelete(all)).toEqual(['entry-000005']);
  });
});

describe('restore', () => {
  const frozenOf = (form: Form): Form => ({ ...form, status: 'published', publishedVersion: 2, revision: 5, createdAt: at(0), frozenNames: {} });

  it('T-RST-001: the snapshot becomes the content, and id, status, version, stamps, revision and frozen names stay', () => {
    const old = snapshotOf(base());
    const published = must(publishForm(relabelled(withQuestions(base(), question('q-000003')), 'Newer'), at(0))).form;
    const current: Form = { ...published, revision: 8, updatedAt: at(5) };
    const { form } = restoreForm(current, old);
    expect(Object.keys(form.items).sort()).toEqual(Object.keys(old.items).sort());
    expect(form.title).toBe(old.title);
    expect(form).toMatchObject({ id: current.id, status: 'published', publishedVersion: 1, revision: 8, updatedAt: at(5), frozenNames: current.frozenNames });
  });

  it('T-RST-001: closing date and limit come from the snapshot, also when it has none', () => {
    const old = snapshotOf(base());
    const current = must(editForm(base(), { closesAt: '2028-03-01T17:00:00.000Z', maxAnswers: 3 }));
    const { form } = restoreForm(current, old);
    expect('closesAt' in form || 'maxAnswers' in form).toBe(false);
    const withLimit = must(editForm(old, { maxAnswers: 4 }));
    expect(restoreForm(base(), snapshotOf(withLimit)).form.maxAnswers).toBe(4);
  });

  it('T-RST-002: a restored question gets its frozen name and option values, also when the snapshot had others', () => {
    const snap = snapshotOf(withQuestions(emptyForm(), question('q-000001', { dataName: 'old_name', type: 'radio', options: [{ id: 'opt-1-0001', label: 'Yes', value: 'yes_old' }, { id: 'opt-2-0001', label: 'No', value: 'no' }] })));
    const current: Form = { ...frozenOf(emptyForm()), frozenNames: { 'q-000001': { dataName: 'kept_name', options: { 'opt-1-0001': 'yes' } } } };
    const { form, renamed } = restoreForm(current, snap);
    const q = form.items['q-000001'] as Question;
    expect(q.dataName).toBe('kept_name');
    expect(q.options?.map((o) => o.value)).toEqual(['yes', 'no']);
    expect(renamed).toEqual([{ questionId: 'q-000001', from: 'old_name', to: 'kept_name' }]);
  });

  it('T-RST-002: a name that is frozen for another question is not taken, the next free one is', () => {
    const snap = snapshotOf(withQuestions(emptyForm(), question('q-000001', { dataName: 'mail' })));
    const current: Form = { ...frozenOf(emptyForm()), frozenNames: { 'q-000009': { dataName: 'mail' } } };
    const { form, renamed } = restoreForm(current, snap);
    expect((form.items['q-000001'] as Question).dataName).toBe('mail_2');
    expect(renamed).toEqual([{ questionId: 'q-000001', from: 'mail', to: 'mail_2' }]);
  });

  it('T-RST-002: two restored questions never share a name after the change', () => {
    const snap = snapshotOf(withQuestions(emptyForm(), question('q-000001', { dataName: 'mail_2' }), question('q-000002', { dataName: 'mail' })));
    const current: Form = { ...frozenOf(emptyForm()), frozenNames: { 'q-000001': { dataName: 'mail' } } };
    const names = Object.values(restoreForm(current, snap).form.items).flatMap((i) => (i.kind === 'question' ? [i.dataName] : []));
    expect(new Set(names).size).toBe(2);
    expect(names).toContain('mail');
  });

  it('T-RST-002: an option without a frozen value that would repeat a frozen one gets a free value', () => {
    const snap = snapshotOf(withQuestions(emptyForm(), question('q-000001', { dataName: 'pick', type: 'radio', options: [{ id: 'opt-9-0001', label: 'Yes', value: 'yes' }] })));
    const current: Form = { ...frozenOf(emptyForm()), frozenNames: { 'q-000001': { dataName: 'pick', options: { 'opt-1-0001': 'yes' } } } };
    const q = restoreForm(current, snap).form.items['q-000001'] as Question;
    expect(q.options?.[0]?.value).toBe('yes_2');
  });

  it('T-RST-001: nothing is listed as renamed when nothing changed', () => {
    expect(restoreForm(base(), snapshotOf(base())).renamed).toEqual([]);
  });

  it('T-RST-001: the restored form passes publishing, and the frozen names are those of before', () => {
    const v1 = must(publishForm(base(), at(0))).form;
    const edited = must(editQuestion(v1, 'q-000001', { label: 'Renamed after publishing' }));
    const { form } = restoreForm(edited, snapshotOf(base()));
    const again = must(publishForm(form, at(1)));
    expect(again.form.frozenNames).toEqual(v1.frozenNames);
    expect(again.form.publishedVersion).toBe(2);
  });
});

describe('recording in a store', () => {
  const setup = (): { store: ReturnType<typeof createMemoryStore>; ids: () => string } => ({ store: createMemoryStore(), ids: counter('entry') });
  const all = async (store: ReturnType<typeof createMemoryStore>, formId = base().id): Promise<HistoryEntry[]> =>
    (await store.list('history', { limit: 1000, formId })).items.map((r) => r.doc as HistoryEntry);

  it('T-HIS-002: two saves within the window are one entry, a third after the window is another', async () => {
    const { store, ids } = setup();
    await recordHistory(store, base().id, base(), 'edit', { now: at(0), ids });
    await recordHistory(store, base().id, relabelled(base(), 'Two'), 'edit', { now: at(5), ids });
    expect(await all(store)).toHaveLength(1);
    await recordHistory(store, base().id, relabelled(base(), 'Three'), 'edit', { now: at(16), ids });
    const list = await all(store);
    expect(list).toHaveLength(2);
    expect(list[0]?.startedAt).toBe(at(16));
    expect(list[1]).toMatchObject({ startedAt: at(0), at: at(5) });
    expect((list[1]?.form.items['q-000001'] as Question).label).toBe('Two');
  });

  it('T-HIS-002: the replaced entry keeps its place and its id in the list', async () => {
    const { store, ids } = setup();
    const first = await recordHistory(store, base().id, base(), 'edit', { now: at(0), ids });
    const second = await recordHistory(store, base().id, relabelled(base(), 'Two'), 'edit', { now: at(1), ids });
    expect(second.id).toBe(first.id);
  });

  it('T-HIS-002: a publish closes the open edit in the store and the next save is a new entry', async () => {
    const { store, ids } = setup();
    await recordHistory(store, base().id, base(), 'edit', { now: at(0), ids });
    await recordHistory(store, base().id, base(), 'publish', { now: at(1), version: 1, ids });
    await recordHistory(store, base().id, relabelled(base(), 'After'), 'edit', { now: at(2), ids });
    const list = await all(store);
    expect(list.map((e) => [e.kind, e.closed])).toEqual([['edit', false], ['publish', true], ['edit', true]]);
  });

  it('T-HIS-001: the words of a replaced entry are made against the entry before it', async () => {
    const { store, ids } = setup();
    await recordHistory(store, base().id, base(), 'edit', { now: at(0), ids });
    await recordHistory(store, base().id, base(), 'publish', { now: at(1), version: 1, ids });
    await recordHistory(store, base().id, relabelled(base(), 'One'), 'edit', { now: at(2), ids });
    const last = await recordHistory(store, base().id, withQuestions(relabelled(base(), 'Two'), question('q-000003')), 'edit', { now: at(3), ids });
    expect(last.summary).toEqual(['1 question added', '1 changed']);
  });

  it('T-HIS-003: after 70 saves an hour apart and one publish, 50 edits and the publish are left', async () => {
    const { store, ids } = setup();
    await recordHistory(store, base().id, base(), 'publish', { now: at(0), version: 1, ids });
    for (let n = 1; n <= 70; n++) await recordHistory(store, base().id, relabelled(base(), `Label ${n}`), 'edit', { now: at(n * 60), ids });
    const list = await all(store);
    expect(list.filter((e) => e.kind === 'publish')).toHaveLength(1);
    expect(list.filter((e) => e.kind === 'edit')).toHaveLength(50);
    expect((list[0]?.form.items['q-000001'] as Question).label).toBe('Label 70');
  });

  it('T-RST-001: a restore adds an entry that names its source and closes', async () => {
    const { store, ids } = setup();
    await recordHistory(store, base().id, base(), 'edit', { now: at(0), ids });
    const restored = await recordHistory(store, base().id, base(), 'restore', { now: at(1), restoredFrom: 'entry-000001', ids });
    expect(restored).toMatchObject({ kind: 'restore', restoredFrom: 'entry-000001', closed: true });
    expect(await all(store)).toHaveLength(2);
  });

  it('T-HIS-004: entries of other forms are not touched', async () => {
    const { store, ids } = setup();
    const other = { ...base(), id: 'form-000002' };
    await recordHistory(store, base().id, base(), 'edit', { now: at(0), ids });
    await recordHistory(store, other.id, other, 'edit', { now: at(1), ids });
    expect(await all(store)).toHaveLength(1);
    expect(await all(store, other.id)).toHaveLength(1);
  });

  it('T-HIS-009: a store that fails makes recordHistory reject, so the caller can keep the save', async () => {
    const store = createMemoryStore();
    const broken = { ...store, create: () => Promise.reject(new Error('disk full')) };
    await expect(recordHistory(broken, base().id, base(), 'edit', { now: at(0), ids: counter('entry') })).rejects.toThrow('disk full');
  });

  it('T-HIS-002: when the open entry was changed by someone else meanwhile a new entry is made', async () => {
    const { store, ids } = setup();
    await recordHistory(store, base().id, base(), 'edit', { now: at(0), ids });
    const stale = { ...store, replace: () => Promise.resolve({ ok: false as const, reason: 'conflict' as const }) };
    await recordHistory(stale, base().id, relabelled(base(), 'Two'), 'edit', { now: at(1), ids });
    expect(await all(store)).toHaveLength(2);
  });
});

describe('volume', () => {
  it('T-TEC-14: 1,000 saves an hour apart keep 50 other entries and the publish entries', async () => {
    const store = createMemoryStore();
    const ids = counter('entry');
    await recordHistory(store, base().id, base(), 'publish', { now: at(0), version: 1, ids });
    for (let n = 1; n <= 1000; n++) await recordHistory(store, base().id, relabelled(base(), `Label ${n}`), 'edit', { now: at(n * 60), ids });
    const list = (await store.list('history', { limit: 1000, formId: base().id })).items.map((r) => r.doc as HistoryEntry);
    expect(list.filter((e) => e.kind === 'edit')).toHaveLength(50);
    expect(list.filter((e) => e.kind === 'publish')).toHaveLength(1);
  }, 30000);

  it('T-PERF-002: recording a form of 100 questions takes under 50 ms', async () => {
    const store = createMemoryStore();
    const ids = counter('entry');
    const big = formWithCount(100);
    await recordHistory(store, big.id, big, 'edit', { now: at(0), ids });
    const started = performance.now();
    for (let n = 1; n <= 20; n++) await recordHistory(store, big.id, { ...big, title: `Title ${n}` }, 'edit', { now: at(0, n), ids });
    expect((performance.now() - started) / 20).toBeLessThan(50);
  });
});
