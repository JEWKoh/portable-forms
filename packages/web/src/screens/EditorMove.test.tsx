// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { moveItem, orderedItemIds, possiblePlaces, type Form } from '@portable-forms/core';
import { cleanup, click, getButton, pointer, press, queryButton, settle, text } from '../testing/dom';
import { buildForm, middle } from '../testing/fixtures';
import { insideSection, labelsOf, openEditor, rowFor, savedOrder, sectionFor } from '../testing/editorView';

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  document.elementFromPoint = (): Element | null => null;
});

const sectionIdOf = (form: Form): string => Object.keys(form.items).find((k) => form.items[k]?.kind === 'container' && k !== form.root) ?? '';
const placeButton = (view: HTMLElement, containerId: string, index: number): HTMLElement => {
  const found = view.querySelector<HTMLElement>(`[data-place="${containerId}:${index}"]`);
  if (!found) throw new Error(`No lit place ${containerId}:${index}. Lit: ${[...view.querySelectorAll('[data-place]')].map((p) => p.getAttribute('data-place')).join(' ')}`);
  return found;
};
const status = (view: HTMLElement): string => text(view.querySelector('#move-status') as HTMLElement);
const pick = (view: HTMLElement, label: string) => click(getButton(view, `Move "${label}" to another place`));
/** The order of reading the core would give after the move, to compare with what the screen did. */
const expected = (form: Form, id: string, containerId: string, index: number): string[] => {
  const moved = moveItem(form, id, { containerId, index });
  if (!moved.ok) throw new Error('the core refuses this place');
  return orderedItemIds(moved.value);
};

describe('up and down across sections (F-MOV-05)', () => {
  it('T-MOV-005: Down on the last question of a section goes to the top container, and Up on the next one comes back', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    await click(getButton(view, 'Move "C" down'));
    expect(insideSection(view, 'Extras')).toEqual(['B']);
    expect(labelsOf(view)).toEqual(['A', 'B', 'C', 'D', 'E']);
    await click(getButton(view, 'Move "D" up'));
    await click(getButton(view, 'Move "D" up'));
    expect(insideSection(view, 'Extras')).toEqual(['B', 'D']);
  });

  it('T-MOV-005: the ends have no button that works, and focus stays on the moved row', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    expect(getButton(view, 'Move "A" up').disabled).toBe(true);
    expect(getButton(view, 'Move "E" down').disabled).toBe(true);
    await click(getButton(view, 'Move "D" down'));
    expect(rowFor(view, 'D').contains(document.activeElement)).toBe(true);
  });
});

describe('pick up and place (F-MOV-03)', () => {
  it('T-MOV-003: Move lights exactly the places of the core, shrinks the list, says what it holds, and puts focus on the first place', async () => {
    const { form, ids } = middle();
    const { view } = await openEditor(form);
    await pick(view, 'D');
    const lit = [...view.querySelectorAll('[data-place]')].map((p) => p.getAttribute('data-place'));
    expect(lit).toEqual(possiblePlaces(form, ids['D'] ?? '').map((p) => `${p.containerId}:${p.index}`));
    expect(view.querySelector('.list-side')?.classList.contains('shrunk')).toBe(true);
    expect(status(view)).toBe(`Picked up D. ${lit.length} places. Use the arrow keys, Enter to place, Escape to cancel.`);
    expect(document.activeElement).toBe(view.querySelector('[data-place]'));
    expect(rowFor(view, 'D').classList.contains('picked')).toBe(true);
  });

  it('T-MOV-003: the arrow keys walk over the lit places and Enter places the question with the move command of the core', async () => {
    vi.useFakeTimers();
    const { form, ids } = middle();
    const section = sectionIdOf(form);
    const { view, backend } = await openEditor(form);
    await pick(view, 'D');
    const lit = [...view.querySelectorAll<HTMLElement>('[data-place]')];
    for (let i = 0; i < 2; i++) await press(document.activeElement as Element, 'ArrowDown');
    expect(document.activeElement).toBe(lit[2]);
    await press(document.activeElement as Element, 'ArrowUp');
    expect(document.activeElement).toBe(lit[1]);
    await press(document.activeElement as Element, 'ArrowDown');
    const target = (document.activeElement as HTMLElement).getAttribute('data-place') ?? '';
    const [container = '', index = ''] = target.split(':');
    await press(document.activeElement as Element, 'Enter');
    expect(view.querySelector('[data-place]')).toBeNull();
    expect(view.querySelector('.list-side')?.classList.contains('shrunk')).toBe(false);
    const saved = await savedOrder(backend, form.id);
    expect(orderedItemIds(saved)).toEqual(expected(form, ids['D'] ?? '', container, Number(index)));
    expect(container === section || container === form.root).toBe(true);
  });

  it('T-MOV-003: a tap on a lit place inside a section moves the question there, says Moved, and Undo brings it back', async () => {
    const { form, ids } = middle();
    const section = sectionIdOf(form);
    const { view } = await openEditor(form);
    await pick(view, 'D');
    await click(placeButton(view, section, 0));
    expect(insideSection(view, 'Extras')).toEqual(['D', 'B', 'C']);
    expect(text(view.querySelector('.moved') as HTMLElement)).toContain('Moved');
    expect(status(view)).toBe('Moved D to position 1 of Extras.');
    expect(document.activeElement).toBe(rowFor(view, 'D').querySelector('button.row-open'));
    await click(getButton(view, 'Undo the move'));
    expect(insideSection(view, 'Extras')).toEqual(['B', 'C']);
    expect(labelsOf(view)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(view.querySelector('.moved')).toBeNull();
    expect(ids['D']).toBeTruthy();
  });

  it('T-MOV-003: a place in a closed section opens the section, so the moved question can be seen', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    const toggle = sectionFor(view, 'Extras').querySelector('button.section-toggle') as HTMLButtonElement;
    await click(toggle);
    await pick(view, 'D');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    await click(placeButton(view, sectionIdOf(form), 2));
    expect(insideSection(view, 'Extras')).toEqual(['B', 'C', 'D']);
  });

  it('T-MOV-003: Escape and Cancel leave the mode and change nothing, and focus returns to the Move button', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    await pick(view, 'D');
    await press(document.activeElement as Element, 'Escape');
    expect(view.querySelector('[data-place]')).toBeNull();
    expect(view.querySelector('.list-side')?.classList.contains('shrunk')).toBe(false);
    expect(labelsOf(view)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(document.activeElement).toBe(getButton(view, 'Move "D" to another place'));
    expect(queryButton(view, 'Undo the move')).toBeUndefined();
    await pick(view, 'D');
    await click(getButton(view, 'Cancel'));
    expect(view.querySelector('[data-place]')).toBeNull();
    expect(status(view)).toBe('Cancelled. Nothing was moved.');
  });

  it('T-MOV-003: a section can be picked up too, and it is offered the places of the top container only', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    await click(getButton(view, 'Move section "Extras" to another place'));
    const lit = [...view.querySelectorAll('[data-place]')].map((p) => p.getAttribute('data-place'));
    expect(lit.length).toBeGreaterThan(0);
    for (const place of lit) expect(place?.startsWith(`${form.root}:`)).toBe(true);
  });

  it('T-MOV-006: a move that puts a question before the one its condition needs is allowed, and the editor names it', async () => {
    const built = buildForm('Event feedback', [{ label: 'A' }, { label: 'B', when: { label: 'A', op: 'given' } }]);
    const { view } = await openEditor(built.form);
    await click(getButton(view, 'Move "A" down'));
    expect(labelsOf(view)).toEqual(['B', 'A']);
    expect(text(view)).toContain('1 question depends on "A".');
  });
});

describe('drag and drop (F-MOV-04)', () => {
  const handleOf = (view: HTMLElement, label: string): HTMLElement => rowFor(view, label).querySelector('.row-drag') as HTMLElement;

  it('T-MOV-004: a held row with a mouse shrinks the list and lights the places, a drop on a lit place moves it with Undo', async () => {
    vi.useFakeTimers();
    const { form, ids } = middle();
    const section = sectionIdOf(form);
    const { view, backend } = await openEditor(form);
    await pointer(handleOf(view, 'D'), 'pointerdown', { x: 10, y: 10 });
    expect(view.querySelector('.list-side')?.classList.contains('dragging')).toBe(false);
    await pointer(document, 'pointermove', { x: 10, y: 40 });
    expect(view.querySelector('.list-side')?.classList.contains('dragging')).toBe(true);
    expect([...view.querySelectorAll('[data-place]')]).toHaveLength(possiblePlaces(form, ids['D'] ?? '').length);
    const target = placeButton(view, section, 1);
    document.elementFromPoint = () => target;
    await pointer(document, 'pointerup', { x: 10, y: 80 });
    expect(insideSection(view, 'Extras')).toEqual(['B', 'D', 'C']);
    expect(view.querySelector('.list-side')?.classList.contains('dragging')).toBe(false);
    expect(getButton(view, 'Undo the move')).toBeTruthy();
    const saved = await savedOrder(backend, form.id);
    expect(orderedItemIds(saved)).toEqual(expected(form, ids['D'] ?? '', section, 1));
    await click(getButton(view, 'Undo the move'));
    expect(insideSection(view, 'Extras')).toEqual(['B', 'C']);
  });

  it('T-MOV-004: a drop outside every lit place, and Escape during a drag, change nothing', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    await pointer(handleOf(view, 'D'), 'pointerdown', { x: 10, y: 10 });
    await pointer(document, 'pointermove', { x: 10, y: 60 });
    document.elementFromPoint = () => view.querySelector('h1');
    await pointer(document, 'pointerup', { x: 10, y: 60 });
    expect(labelsOf(view)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(view.querySelector('.moved')).toBeNull();
    expect(view.querySelector('.list-side')?.classList.contains('dragging')).toBe(false);
    await pointer(handleOf(view, 'D'), 'pointerdown', { x: 10, y: 10 });
    await pointer(document, 'pointermove', { x: 10, y: 60 });
    await press(document, 'Escape');
    expect(view.querySelector('[data-place]')).toBeNull();
    expect(view.querySelector('.moved')).toBeNull();
  });

  it('T-MOV-004: a tap on the handle without movement starts nothing', async () => {
    const { form } = middle();
    const { view } = await openEditor(form);
    await pointer(handleOf(view, 'D'), 'pointerdown', { x: 10, y: 10 });
    await pointer(document, 'pointerup', { x: 10, y: 10 });
    expect(view.querySelector('.list-side')?.classList.contains('dragging')).toBe(false);
    expect(view.querySelector('.moved')).toBeNull();
  });

  it('T-MOV-004: with a finger the row lifts when the handle is pulled at once, and also when it is held still', async () => {
    vi.useFakeTimers();
    const { form } = middle();
    const { view } = await openEditor(form);
    await pointer(handleOf(view, 'D'), 'pointerdown', { pointerType: 'touch', x: 10, y: 10 });
    await pointer(document, 'pointermove', { pointerType: 'touch', x: 10, y: 60 });
    expect(view.querySelector('.list-side')?.classList.contains('dragging')).toBe(true);
    expect(document.querySelector('.drag-tag')?.textContent).toBe('D');
    await pointer(document, 'pointerup', { pointerType: 'touch', x: 10, y: 60 });
    expect(view.querySelector('.list-side')?.classList.contains('dragging')).toBe(false);
    expect(document.querySelector('.drag-tag')).toBeNull();
    await pointer(handleOf(view, 'D'), 'pointerdown', { pointerType: 'touch', x: 10, y: 10 });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    expect(view.querySelector('.list-side')?.classList.contains('dragging')).toBe(true);
    await settle();
  });
});
