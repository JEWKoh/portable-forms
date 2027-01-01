// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, click, getButton, getByLabel, queryButton, text, type as typeInto } from '../testing/dom';
import { buildForm, middle, sectioned } from '../testing/fixtures';
import { insideSection, labelsOf, openEditor, openQuestion, savedOrder, sectionFor } from '../testing/editorView';

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

describe('sections in the editor (F-SEC-01 to F-SEC-03)', () => {
  it('T-SCT-004: the list shows each section with its title and its questions, and the numbers follow the order of reading', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    expect(labelsOf(view)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect([...view.querySelectorAll('.row-num')].map((n) => n.textContent)).toEqual(['1.', '2.', '3.', '4.', '5.']);
    expect(insideSection(view, 'Extras')).toEqual(['B', 'C']);
    expect(text(sectionFor(view, 'Extras'))).toContain('2 questions');
  });

  it('T-SCT-004: tapping the title closes and opens a section, aria-expanded follows, and a closed section keeps its title and its count', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    const toggle = sectionFor(view, 'Extras').querySelector('button.section-toggle') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    await click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(labelsOf(view)).toEqual(['A', 'D', 'E']);
    expect(text(sectionFor(view, 'Extras'))).toContain('Extras');
    expect(text(sectionFor(view, 'Extras'))).toContain('2 questions');
    await click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(labelsOf(view)).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('T-SCT-004: open and closed is not stored: no save, no new revision, no entry in the history', async () => {
    vi.useFakeTimers();
    const { form } = middle();
    const { view, backend } = await openEditor(form);
    const before = await backend.getForm(form.id);
    const entries = (await backend.listHistory(form.id)).items.length;
    const toggle = sectionFor(view, 'Extras').querySelector('button.section-toggle') as HTMLButtonElement;
    await click(toggle);
    await click(toggle);
    await click(toggle);
    const after = await savedOrder(backend, form.id);
    expect(after.revision).toBe(before.revision);
    expect((await backend.listHistory(form.id)).items).toHaveLength(entries);
    expect(text(view)).not.toContain('Unsaved');
  });

  it('T-SCT-004: a closed section opens when a problem points into it', async () => {
    const built = buildForm('Event feedback', [{ label: 'A' }, { label: 'B' }, { label: 'C', when: { label: 'B', op: 'given' } }, { label: 'D' }]);
    // C sits in a section before B, so its condition points to a later question and Publish waits.
    const { view } = await openEditor(sectioned(built, [{ title: 'Extras', labels: ['C'], after: 'A' }]));
    const toggle = sectionFor(view, 'Extras').querySelector('button.section-toggle') as HTMLButtonElement;
    await click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await click(getButton(view, 'Go to question "C"'));
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(insideSection(view, 'Extras')).toEqual(['C']);
    expect(getByLabel(view, 'Question')).toBe(document.activeElement);
  });

  it('T-SCT-001: Add section adds an untitled section at the end and puts its title field in reach', async () => {
    const { form } = buildForm('Event feedback', [{ label: 'A' }]);
    const { view } = await openEditor(form);
    await click(getButton(view, 'Add section'));
    const section = view.querySelector<HTMLElement>('li.section');
    expect(section).not.toBeNull();
    expect(text(section as HTMLElement)).toContain('Untitled section');
    expect(document.activeElement).toBe(getByLabel(view, 'Section title'));
    await typeInto(getByLabel(view, 'Section title'), 'About you');
    expect(view.querySelector('.section-title')?.textContent).toBe('About you');
  });

  it('T-SCT-003: delete a section and keep its questions, they stay in the place of the section', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    await click(getButton(view, 'Edit section "Extras"'));
    await click(getButton(view, 'Delete section'));
    expect(view.querySelector('li.section')).toBeNull();
    expect(labelsOf(view)).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('T-SCT-003: delete a section with its questions asks first and says how many go, and Cancel changes nothing', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    await click(getButton(view, 'Edit section "Extras"'));
    await click(getButton(view, 'Delete section and its questions'));
    expect(text(view)).toContain('This deletes the section and its 2 questions.');
    await click(getButton(view, 'Cancel'));
    expect(labelsOf(view)).toEqual(['A', 'B', 'C', 'D', 'E']);
    await click(getButton(view, 'Delete section and its questions'));
    await click(getButton(view, 'Yes, delete them'));
    expect(labelsOf(view)).toEqual(['A', 'D', 'E']);
    expect(queryButton(view, 'Undo')?.disabled).toBe(false);
    await click(getButton(view, 'Undo'));
    expect(labelsOf(view)).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('T-SCT-002: a question in a section opens, edits and saves like any other', async () => {
    vi.useFakeTimers();
    const { form } = middle();
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'B');
    await typeInto(getByLabel(view, 'Question'), 'Bee');
    const saved = await savedOrder(backend, form.id);
    const labels = Object.values(saved.items).flatMap((i) => (i.kind === 'question' ? [i.label] : []));
    expect(labels).toContain('Bee');
    expect(insideSection(view, 'Extras')).toEqual(['Bee', 'C']);
  });
});
