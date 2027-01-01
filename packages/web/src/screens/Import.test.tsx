// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { exportForm, MAX_IMPORT_BYTES, newId, parseImport } from '@portable-forms/core';
import { cleanup, click, getButton, getByLabel, mount, queryButton, settle, text } from '../testing/dom';
import { middle } from '../testing/fixtures';
import { seeded } from '../testing/backend';
import { ImportPage } from './Import';

afterEach(async () => {
  await cleanup();
  window.location.hash = '';
});

async function open() {
  const made = await seeded();
  const view = await mount(<ImportPage backend={made.backend} />);
  await settle();
  return { ...made, view };
}

/** The person picks this file: the input reports it the way a browser does. */
async function choose(view: HTMLElement, file: File): Promise<void> {
  const input = getByLabel(view, 'Choose a file') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
    for (let i = 0; i < 30; i++) await Promise.resolve();
  });
}

const file = (content: string, name = 'form.json'): File => new File([content], name, { type: 'application/json' });
const stored = async (s: Awaited<ReturnType<typeof open>>): Promise<number> => (await s.store.list('forms', { limit: 10 })).items.length;

describe('open a file (F-IMP-02)', () => {
  it('T-IMP-006: the screen asks for a file first, and the file field has a label', async () => {
    const { view } = await open();
    expect(text(view)).toContain('Choose a file.');
    expect((getByLabel(view, 'Choose a file') as HTMLInputElement).type).toBe('file');
    expect(view.querySelector('h1')?.textContent).toBe('Open a file');
  });

  it('T-IMP-006: a good file shows a preview through the form page and stores nothing yet', async () => {
    const s = await open();
    await choose(s.view, file(exportForm(middle().form)));
    expect(text(s.view)).toContain('This is a preview. Nothing is stored yet.');
    expect(s.view.querySelectorAll('.field')).toHaveLength(5);
    expect(queryButton(s.view, 'Send')).toBeUndefined();
    expect(await stored(s)).toBe(0);
  });

  it('T-IMP-006: Use this form makes a new draft with a new id and revision 1, opens it, and its history says it came from a file', async () => {
    const s = await open();
    const { form } = middle();
    await choose(s.view, file(exportForm(form)));
    await click(getButton(s.view, 'Use this form'));
    await settle();
    const made = (await s.backend.listForms()).items[0];
    expect(made).toMatchObject({ title: 'Event feedback', status: 'draft', revision: 1 });
    expect(made?.id).not.toBe(form.id);
    expect(window.location.hash).toBe(`#/forms/${made?.id}`);
    expect((await s.backend.listHistory(made?.id ?? '')).items[0]).toMatchObject({ kind: 'import', summary: ['Opened from a file'] });
    expect((await s.backend.getForm(made?.id ?? '')).items).toBeDefined();
  });

  it('T-IMP-006: Choose another file goes back to the first state and stores nothing', async () => {
    const s = await open();
    await choose(s.view, file(exportForm(middle().form)));
    await click(getButton(s.view, 'Choose another file'));
    expect(text(s.view)).toContain('Choose a file.');
    expect(s.view.querySelector('.field')).toBeNull();
    expect(await stored(s)).toBe(0);
  });
});

describe('a wrong file is refused with place and reason (F-IMP-02 R3)', () => {
  it('T-IMP-002: a file that is not JSON names the whole file, and nothing is stored', async () => {
    const s = await open();
    await choose(s.view, file('this is { not json'));
    const items = [...s.view.querySelectorAll('ul.file-problems > li')].map((li) => text(li));
    expect(items).toEqual(['The whole file: The file is not valid JSON.']);
    expect(await stored(s)).toBe(0);
    expect(queryButton(s.view, 'Use this form')).toBeUndefined();
  });

  it('T-IMP-002: every problem that the core finds is listed with its place and its reason', async () => {
    const s = await open();
    const { form } = middle();
    const broken = JSON.parse(exportForm(form)) as { title: string; items: Record<string, { label?: string }> };
    broken.title = '';
    const first = Object.keys(broken.items).find((k) => broken.items[k]?.label !== undefined) ?? '';
    delete broken.items[first]?.label;
    const text1 = JSON.stringify(broken);
    const expected = parseImport(text1, { ids: newId });
    if (expected.ok) throw new Error('the core should refuse this file');
    await choose(s.view, file(text1));
    const shown = [...s.view.querySelectorAll('ul.file-problems > li')].map((li) => text(li));
    expect(shown).toEqual(expected.problems.map((p) => `${p.path === '' ? 'The whole file' : p.path}: ${p.reason}`));
    expect(shown.some((line) => line.startsWith('title:'))).toBe(true);
    // The core names an item by its id.
    expect(shown.some((line) => line.startsWith(`${first}:`))).toBe(true);
    expect(await stored(s)).toBe(0);
  });

  it('T-IMP-003: a file of a newer format says so in one sentence', async () => {
    const s = await open();
    const newer = JSON.stringify({ ...(JSON.parse(exportForm(middle().form)) as object), formatVersion: 99 });
    await choose(s.view, file(newer));
    expect(text(s.view)).toContain('This file was made by a newer version of Portable Forms.');
    expect(await stored(s)).toBe(0);
  });

  it('T-TEC-13: a file over 256 KiB is refused before it is read', async () => {
    const s = await open();
    const big = file('x'.repeat(MAX_IMPORT_BYTES + 1));
    const read = vi.spyOn(big, 'text');
    await choose(s.view, big);
    expect(read).not.toHaveBeenCalled();
    expect(text(s.view)).toContain('The file is larger than 256 KiB.');
    expect(await stored(s)).toBe(0);
  });

  it('T-IMP-004: a key named __proto__ is refused and its place is named', async () => {
    const s = await open();
    const base = exportForm(middle().form).replace('{\n', '{\n  "__proto__": {"polluted": true},\n');
    await choose(s.view, file(base));
    expect(text(s.view.querySelector('ul.file-problems') as HTMLElement)).toContain('__proto__: This name is not allowed.');
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
  });

  it('T-IMP-004: the reason of a problem never repeats text of the file', async () => {
    const s = await open();
    const broken = JSON.parse(exportForm(middle().form)) as { title: string; description: string; items: Record<string, { type?: string }> };
    broken.title = 'SECRET-TITLE';
    broken.description = 'SECRET-WORDS'.repeat(500);
    const q = Object.keys(broken.items).find((k) => broken.items[k]?.type !== undefined) ?? '';
    (broken.items[q] as { type: string }).type = 'SECRET-TYPE';
    await choose(s.view, file(JSON.stringify(broken)));
    expect(s.view.querySelector('ul.file-problems')).not.toBeNull();
    expect(text(s.view)).not.toContain('SECRET');
  });
});

describe('text of a file is text (F-IMP-04 R1)', () => {
  it('T-IMP-004: markup in a label and a help shows as plain text, and no element or link is made from it', async () => {
    const s = await open();
    const parsed = JSON.parse(exportForm(middle().form)) as { items: Record<string, { label?: string; help?: string }> };
    const q = Object.keys(parsed.items).find((k) => parsed.items[k]?.label !== undefined) ?? '';
    (parsed.items[q] as { label: string; help: string }).label = '<img src=x onerror=alert(1)> Name';
    (parsed.items[q] as { label: string; help: string }).help = '<a href="https://evil.example/">click</a> <script>alert(2)</script>';
    await choose(s.view, file(JSON.stringify(parsed)));
    expect(text(s.view)).toContain('<img src=x onerror=alert(1)> Name');
    expect(text(s.view)).toContain('<a href="https://evil.example/">click</a>');
    expect(s.view.querySelector('img, script, a[href^="https://evil"]')).toBeNull();
    await click(getButton(s.view, 'Use this form'));
    await settle();
    expect((await s.backend.listForms()).items).toHaveLength(1);
  });
});
