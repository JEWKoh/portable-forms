// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { addQuestion, deleteQuestion, editQuestion, moveQuestion, type Form } from '@portable-forms/core';
import { BackendError } from '../backend';
import { cleanup, click, getButton, mount, queryButton, settle, text } from '../testing/dom';
import { buildForm, must } from '../testing/fixtures';
import { seeded, seededAt, wrap } from '../testing/backend';
import { HistoryEntryPage } from './HistoryEntry';
import { HistoryPage } from './History';

afterEach(cleanup);

const MIN = 60_000;
const START = Date.parse('2030-01-01T10:00:00Z');

/** A form that was created, edited after 20 minutes, published after 20 more, and edited again. */
async function story(labels = ['Alpha', 'Beta', 'Gamma']) {
  const clock = { now: START };
  const { form, ids } = buildForm('Event feedback', labels.map((label) => ({ label })));
  const made = await seededAt(clock, form);
  const { backend } = made;
  const load = () => backend.getForm(form.id);
  const save = async (change: (f: Form) => Form): Promise<Form> => {
    clock.now += 20 * MIN;
    const current = await load();
    return backend.saveForm(change(current), current.revision);
  };
  await save((f) => ({ ...f, title: 'Event feedback 2' }));
  clock.now += 20 * MIN;
  await backend.publishForm(form.id, (await load()).revision);
  return { ...made, clock, form, ids, load, save };
}

const entries = async (s: Awaited<ReturnType<typeof story>>) => (await s.backend.listHistory(s.form.id)).items;

describe('history list (F-HIS-04)', () => {
  it('T-HIS-005: the list is newest first with the time and the words, a publish row shows its version, and one sentence says what is kept', async () => {
    const s = await story();
    const view = await mount(<HistoryPage backend={s.backend} formId={s.form.id} />);
    await settle();
    const rows = [...view.querySelectorAll('ol.history > li')];
    expect(rows).toHaveLength(3);
    expect(text(rows[0] as HTMLElement)).toContain('Published version 1');
    expect(text(rows[0] as HTMLElement)).toContain('Version 1');
    expect(text(rows[1] as HTMLElement)).toContain('Title changed');
    expect(text(rows[2] as HTMLElement)).toContain('Form created');
    expect(rows[0]?.querySelector('time')?.getAttribute('datetime')).toBe(new Date(START + 40 * MIN).toISOString());
    expect(text(view)).toContain('All published versions and the last 50 other entries are kept.');
    expect(text(view)).not.toMatch(/@|\bby\b/);
  });

  it('T-HIS-005: each entry opens at its own address', async () => {
    const s = await story();
    const view = await mount(<HistoryPage backend={s.backend} formId={s.form.id} />);
    await settle();
    const first = (await entries(s))[0];
    const link = view.querySelector<HTMLAnchorElement>('ol.history > li a');
    expect(link?.getAttribute('href')).toBe(`#/forms/${s.form.id}/history/${first?.id}`);
    expect(view.querySelector('a[href="#/forms/' + s.form.id + '"]')).not.toBeNull();
  });

  it('T-HIS-005: a form made before Part 2 has no entries and the screen says so', async () => {
    const { form } = buildForm('Old form', [{ label: 'Alpha' }]);
    const { backend, store } = await seeded();
    await store.create('forms', { id: form.id, doc: { ...form, revision: 1, status: 'draft', createdAt: '2029-01-01T00:00:00.000Z', updatedAt: '2029-01-01T00:00:00.000Z' } });
    const view = await mount(<HistoryPage backend={backend} formId={form.id} />);
    await settle();
    expect(text(view)).toContain('No changes are kept yet.');
    expect(view.querySelector('ol.history')).toBeNull();
  });

  it('T-HIS-005: more entries than one page come with Show more, with no repeat', async () => {
    const s = await story();
    for (let i = 0; i < 2; i++) await s.save((f) => ({ ...f, title: `Title ${i}` }));
    const view = await mount(<HistoryPage backend={s.backend} formId={s.form.id} pageSize={2} />);
    await settle();
    expect(view.querySelectorAll('ol.history > li')).toHaveLength(2);
    while (queryButton(view, 'Show more')) {
      await click(getButton(view, 'Show more'));
      await settle();
    }
    const hrefs = [...view.querySelectorAll('ol.history > li a')].map((a) => a.getAttribute('href'));
    expect(hrefs.length).toBe((await entries(s)).length);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it('T-HIS-005: a list that cannot be loaded says so and offers Try again', async () => {
    const s = await story();
    const backend = wrap(s.backend, { listHistory: () => Promise.reject(new BackendError('E_NETWORK', 'x')) });
    const view = await mount(<HistoryPage backend={backend} formId={s.form.id} />);
    await settle();
    expect(text(view)).toContain('The history could not be loaded.');
    expect(queryButton(view, 'Try again')).toBeTruthy();
  });
});

describe('an older state as a working form (F-HIS-05)', () => {
  it('T-HIS-005: the entry is shown with its time through the form page, and filling it in sends nothing', async () => {
    const s = await story();
    const oldest = (await entries(s)).at(-1);
    const view = await mount(<HistoryEntryPage backend={s.backend} formId={s.form.id} entryId={oldest?.id ?? ''} />);
    await settle();
    expect(text(view)).toContain('This is how the form looked at');
    expect(view.querySelector('time')?.getAttribute('datetime')).toBe(new Date(START).toISOString());
    expect(view.querySelector('h1')?.textContent).toBe('An earlier state');
    expect(view.querySelectorAll('h1')).toHaveLength(1);
    expect(view.querySelector('h2')?.textContent).toBe('Event feedback');
    expect(text(view)).toContain('This is a preview. Nothing is sent.');
    expect(queryButton(view, 'Send')).toBeUndefined();
    expect([...view.querySelectorAll('.field')]).toHaveLength(3);
    expect((await s.backend.listAnswers(s.form.id)).items).toHaveLength(0);
  });
});

describe('compare (F-HIS-06)', () => {
  it('T-HIS-005: the changes since an entry are listed as added, removed, changed and moved, with the label', async () => {
    const s = await story(['Alpha', 'Beta', 'Gamma', 'Epsilon']);
    const oldest = (await entries(s)).at(-1);
    await s.save((f) => {
      const added = must(addQuestion(f, { type: 'shortText', label: 'Delta' }));
      let next = must(deleteQuestion(added.form, s.ids['Beta'] ?? ''));
      next = must(editQuestion(next, s.ids['Gamma'] ?? '', { label: 'Gamma two' }));
      return must(moveQuestion(next, s.ids['Alpha'] ?? '', 3));
    });
    const view = await mount(<HistoryEntryPage backend={s.backend} formId={s.form.id} entryId={oldest?.id ?? ''} />);
    await settle();
    await click(getButton(view, 'Compare with the current form'));
    const groups = Object.fromEntries([...view.querySelectorAll('.compare h3')].map((h) => [h.textContent, [...(h.nextElementSibling?.querySelectorAll('li') ?? [])].map((li) => text(li))]));
    expect(groups['Added']).toEqual(['Delta']);
    expect(groups['Removed']).toEqual(['Beta']);
    expect(groups['Changed']).toEqual(['Gamma two: label']);
    expect(groups['Moved']).toEqual(['Alpha']);
  });

  it('T-HIS-005: when nothing differs the screen says so', async () => {
    const s = await story();
    const newest = (await entries(s))[0];
    const view = await mount(<HistoryEntryPage backend={s.backend} formId={s.form.id} entryId={newest?.id ?? ''} />);
    await settle();
    await click(getButton(view, 'Compare with the current form'));
    expect(text(view.querySelector('.compare') as HTMLElement)).toContain('No differences.');
  });
});

describe('restore (F-RST-01, F-RST-02)', () => {
  it('T-RST-004: Restore says what it does first, Cancel changes nothing, and Restore this state makes the snapshot the draft with one new entry', async () => {
    const s = await story();
    const oldest = (await entries(s)).at(-1);
    const before = await s.load();
    const view = await mount(<HistoryEntryPage backend={s.backend} formId={s.form.id} entryId={oldest?.id ?? ''} />);
    await settle();
    await click(getButton(view, 'Restore'));
    expect(text(view)).toContain('This replaces the draft, including its closing date and response limit. Published versions and responses stay. You can go back from the history.');
    await click(getButton(view, 'Cancel'));
    expect((await s.load()).revision).toBe(before.revision);
    await click(getButton(view, 'Restore'));
    await click(getButton(view, 'Restore this state'));
    await settle();
    const after = await s.load();
    expect(after.title).toBe('Event feedback');
    expect(after.revision).toBe(before.revision + 1);
    expect(after.status).toBe('published');
    expect(after.publishedVersion).toBe(1);
    expect((await entries(s)).map((e) => e.kind)).toEqual(['restore', 'publish', 'edit', 'create']);
    expect(text(view)).toContain('Restored.');
    expect(view.querySelector<HTMLAnchorElement>(`a[href="#/forms/${s.form.id}"]`)).not.toBeNull();
    expect(await s.backend.getVersion(s.form.id, 1)).toMatchObject({ version: 1 });
  });

  it('T-RST-002: a name that the publish froze stays, and the screen lists each name that the restore changed', async () => {
    const clock = { now: START };
    const { form, ids } = buildForm('Mail form', [{ label: 'Email', type: 'email' }]);
    const { backend } = await seededAt(clock, form);
    clock.now += 20 * MIN;
    let current = await backend.getForm(form.id);
    current = await backend.saveForm(must(editQuestion(current, ids['Email'] ?? '', { label: 'Mail' })), current.revision);
    clock.now += 20 * MIN;
    await backend.publishForm(form.id, current.revision);
    const oldest = (await backend.listHistory(form.id)).items.at(-1);
    const view = await mount(<HistoryEntryPage backend={backend} formId={form.id} entryId={oldest?.id ?? ''} />);
    await settle();
    await click(getButton(view, 'Restore'));
    await click(getButton(view, 'Restore this state'));
    await settle();
    expect(text(view)).toContain('The question "Email" keeps the data name "mail" instead of "email".');
    const restored = await backend.getForm(form.id);
    expect(restored.items[ids['Email'] ?? '']).toMatchObject({ dataName: 'mail' });
  });

  it('T-RST-003: a form that changed elsewhere says so and offers Reload, and the draft is unchanged', async () => {
    const s = await story();
    const oldest = (await entries(s)).at(-1);
    const before = await s.load();
    const backend = wrap(s.backend, { restoreHistoryEntry: () => Promise.reject(new BackendError('E_CONFLICT', 'x')) });
    const view = await mount(<HistoryEntryPage backend={backend} formId={s.form.id} entryId={oldest?.id ?? ''} />);
    await settle();
    await click(getButton(view, 'Restore'));
    await click(getButton(view, 'Restore this state'));
    await settle();
    expect(text(view)).toContain('This form changed elsewhere. Reload to see it.');
    expect(queryButton(view, 'Reload')).toBeTruthy();
    expect((await s.load()).revision).toBe(before.revision);
  });

  it('T-HIS-005: an entry of a newer format says so and offers no Restore', async () => {
    const s = await story();
    const entry = (await entries(s))[0];
    const backend = wrap(s.backend, { getHistoryEntry: () => Promise.reject(new BackendError('E_FORMAT_TOO_NEW', 'x')) });
    const view = await mount(<HistoryEntryPage backend={backend} formId={s.form.id} entryId={entry?.id ?? ''} />);
    await settle();
    expect(text(view)).toContain('newer version of Portable Forms');
    expect(queryButton(view, 'Restore')).toBeUndefined();
  });
});

describe('history names a changed limit (F-LIM-05)', () => {
  it('T-LIM-007: a change of the most of a question reads Limits of "Name" changed', async () => {
    const s = await story(['Name', 'Other']);
    const name = s.ids['Name'] ?? '';
    await s.save((f) => ({ ...f, items: { ...f.items, [name]: { ...(f.items[name] as object), maxLength: 50 } } }) as Form);
    const view = await mount(<HistoryPage backend={s.backend} formId={s.form.id} />);
    await settle();
    const first = view.querySelector('ol.history > li') as HTMLElement;
    expect(text(first)).toContain('Limits of "Name" changed');
  });

  it('T-LIM-007: limits of three questions read Limits of 3 questions changed', async () => {
    const s = await story(['A', 'B', 'C']);
    await s.save((f) => {
      const items = { ...f.items };
      for (const label of ['A', 'B', 'C']) {
        const id = s.ids[label] ?? '';
        items[id] = { ...(items[id] as object), minLength: 2 } as Form['items'][string];
      }
      return { ...f, items };
    });
    const view = await mount(<HistoryPage backend={s.backend} formId={s.form.id} />);
    await settle();
    expect(text(view.querySelector('ol.history > li') as HTMLElement)).toContain('Limits of 3 questions changed');
  });
});
