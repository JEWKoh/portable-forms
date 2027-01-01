// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, click, getButton, mount, settle, text } from '../testing/dom';
import { buildForm, middle } from '../testing/fixtures';
import { seeded } from '../testing/backend';
import { FormsList } from './FormsList';

afterEach(async () => {
  await cleanup();
  window.location.hash = '';
});

describe('copy a form from the list (F-CPY-01)', () => {
  it('T-CPY-001: Copy makes a new draft "Copy of ..." with the same questions and sections, opens it, and its history says where it came from', async () => {
    const { form } = middle();
    const { backend } = await seeded(form);
    const view = await mount(<FormsList backend={backend} />);
    await settle();
    await click(getButton(view, 'Copy "Event feedback"'));
    await settle();
    const list = await backend.listForms();
    expect(list.items.map((f) => f.title).sort()).toEqual(['Copy of Event feedback', 'Event feedback']);
    const copy = list.items.find((f) => f.title === 'Copy of Event feedback');
    expect(window.location.hash).toBe(`#/forms/${copy?.id}`);
    const made = await backend.getForm(copy?.id ?? '');
    expect(made).toMatchObject({ status: 'draft', revision: 1 });
    expect(made.id).not.toBe(form.id);
    expect(Object.values(made.items).filter((i) => i.kind === 'question').map((q) => (q.kind === 'question' ? q.label : ''))).toHaveLength(5);
    expect((await backend.listHistory(made.id)).items[0]).toMatchObject({ kind: 'copy', summary: ['Copied from Event feedback'] });
    expect((await backend.getForm(form.id)).title).toBe('Event feedback');
  });

  it('T-CPY-001: a copy of a published form is a draft with no published version', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend } = await seeded(form);
    await backend.publishForm(form.id, 1);
    const view = await mount(<FormsList backend={backend} />);
    await settle();
    await click(getButton(view, 'Copy "Lunch order"'));
    await settle();
    const copy = (await backend.listForms()).items.find((f) => f.title === 'Copy of Lunch order');
    const made = await backend.getForm(copy?.id ?? '');
    expect(made.status).toBe('draft');
    expect(made.publishedVersion).toBeUndefined();
    expect(made.frozenNames).toBeUndefined();
  });

  it('T-CPY-001: a form of a newer format is not copied, and the sentence says so', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend, store } = await seeded(form);
    const stored = await store.get('forms', form.id);
    await store.replace('forms', form.id, stored?.revision ?? 1, { ...(stored?.doc as object), formatVersion: 99 });
    const view = await mount(<FormsList backend={backend} />);
    await settle();
    await click(getButton(view, 'Copy "Lunch order"'));
    await settle();
    expect(text(view)).toContain('This form was made by a newer version of Portable Forms.');
    expect(await store.list('forms', { limit: 10 })).toMatchObject({ items: [expect.anything()] });
  });
});
