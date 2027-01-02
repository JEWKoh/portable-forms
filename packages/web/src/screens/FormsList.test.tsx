// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, click, getButton, getByLabel, mount, queryButton, settle, text, type as typeInto } from '../testing/dom';
import { buildForm } from '../testing/fixtures';
import { seeded, wrap } from '../testing/backend';
import { BackendError } from '../backend/types';
import { FormsList } from './FormsList';

beforeEach(() => {
  window.location.hash = '';
});

afterEach(cleanup);

describe('forms list', () => {
  it('F-FRM-01: with no forms it says so and offers New form', async () => {
    const { backend } = await seeded();
    const view = await mount(<FormsList backend={backend} />);
    await settle();
    expect(text(view)).toContain('No forms yet. Create your first one.');
    expect(queryButton(view, 'New form')).toBeDefined();
  });

  it('F-FRM-01: rows show title, status and the number of responses, newest first', async () => {
    const a = buildForm('First form', [], 'aaa').form;
    const b = buildForm('Second form', [{ label: 'Name' }], 'bbb').form;
    const { backend } = await seeded(a, b);
    const made = await backend.getForm(b.id);
    await backend.publishForm(b.id, made.revision);
    await backend.sendAnswer(b.id, { id: 'answer-00001', version: 1, values: { name: 'Sam' } });
    const view = await mount(<FormsList backend={backend} />);
    await settle();
    const rows = [...view.querySelectorAll('ul.forms > li')];
    expect(rows.map((r) => r.querySelector('a')?.textContent)).toEqual(['Second form', 'First form']);
    expect(rows[0]?.textContent).toContain('Published');
    expect(rows[0]?.textContent).toContain('1 response');
    expect(rows[1]?.textContent).toContain('Draft');
    expect(rows[1]?.textContent).toContain('0 responses');
    expect(rows[0]?.querySelector('a')?.getAttribute('href')).toBe(`#/forms/${b.id}`);
  });

  it('J-1: New form asks for a title, refuses an empty one with a sentence, then creates the form and opens the editor', async () => {
    const { backend } = await seeded();
    const view = await mount(<FormsList backend={backend} />);
    await settle();
    await click(getButton(view, 'New form'));
    expect(document.activeElement).toBe(getByLabel(view, 'Title of the new form'));
    await click(getButton(view, 'Create form'));
    expect(text(view)).toContain('Give the form a title.');
    await typeInto(getByLabel(view, 'Title of the new form'), 'Lunch order');
    await click(getButton(view, 'Create form'));
    await settle();
    const page = await backend.listForms();
    expect(page.items.map((f) => f.title)).toEqual(['Lunch order']);
    expect(window.location.hash).toBe(`#/forms/${page.items[0]?.id}`);
  });

  it('J-10: Delete asks first, and then the form is gone from the list', async () => {
    const a = buildForm('First form', [], 'aaa').form;
    const { backend } = await seeded(a);
    const view = await mount(<FormsList backend={backend} />);
    await settle();
    await click(getButton(view, 'Delete "First form"'));
    expect(text(view)).toContain('This cannot be undone.');
    await click(getButton(view, 'Yes, delete the form'));
    await settle();
    expect(text(view)).toContain('No forms yet.');
    expect((await backend.listForms()).items).toHaveLength(0);
  });

  it('F-FRM-01: Show more continues with the cursor', async () => {
    const forms = Array.from({ length: 5 }, (_, i) => buildForm(`Form ${i + 1}`, [], `f${i}`).form);
    const { backend } = await seeded(...forms);
    const view = await mount(<FormsList backend={backend} pageSize={2} />);
    await settle();
    expect(view.querySelectorAll('ul.forms > li')).toHaveLength(2);
    await click(getButton(view, 'Show more'));
    await settle();
    await click(getButton(view, 'Show more'));
    await settle();
    expect(view.querySelectorAll('ul.forms > li')).toHaveLength(5);
    expect(queryButton(view, 'Show more')).toBeUndefined();
  });

  it('F-FRM-01: a list that cannot be loaded says so and Try again loads it', async () => {
    const { backend } = await seeded(buildForm('First form', [], 'aaa').form);
    let fail = true;
    const flaky = wrap(backend, { listForms: (c, l) => (fail ? Promise.reject(new BackendError('E_NETWORK', 'x')) : backend.listForms(c, l)) });
    const view = await mount(<FormsList backend={flaky} />);
    await settle();
    expect(text(view)).toContain('The list could not be loaded.');
    fail = false;
    await click(getButton(view, 'Try again'));
    await settle();
    expect(text(view)).toContain('First form');
  });

  it('J-8: in device mode the list says where the data is kept, and in server mode it does not', async () => {
    const { backend } = await seeded();
    const device = await mount(<FormsList backend={backend} />);
    await settle();
    expect(text(device)).toContain('Forms and responses are kept in this browser on this device.');
    expect(text(device)).toContain('Clearing site data removes them.');
    await cleanup();
    const server = await mount(<FormsList backend={wrap(backend, { mode: 'server' })} />);
    await settle();
    expect(text(server)).not.toContain('kept in this browser');
  });

  it('T-SCN-017: "From a scan" stands beside New form only in a build that holds the scan', async () => {
    const { backend } = await seeded();
    const link = (view: HTMLElement): HTMLAnchorElement | undefined => [...view.querySelectorAll('a')].find((a) => a.textContent === 'From a scan');
    expect(link(await mount(<FormsList backend={backend} />))).toBeUndefined();
    expect(link(await mount(<FormsList backend={backend} scan />))?.getAttribute('href')).toBe('scan.html');
  });
});
