// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, click, getButton } from '../testing/dom';
import { middle } from '../testing/fixtures';
import { openEditor, openQuestion, phone, reachable, rowFor } from '../testing/editorView';

afterEach(async () => {
  await cleanup();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

describe('nothing behind an open question can be reached on a phone (F-A11Y-01)', () => {
  it('T-FOC-001: on a phone an open question leaves only itself reachable, and Delete form is inert with the rest', async () => {
    phone(true);
    const { form } = middle();
    const { view } = await openEditor(form);
    expect(reachable(view).length).toBeGreaterThan(10);
    await openQuestion(view, 'B');
    const panel = view.querySelector('.panel') as HTMLElement;
    const outside = reachable(view).filter((el) => !panel.contains(el));
    expect(outside.map((el) => el.outerHTML.slice(0, 80))).toEqual([]);
    expect(getButton(view, 'Delete form').closest('[inert]')).not.toBeNull();
    expect(view.querySelector('.toolbar')?.closest('[inert]')).not.toBeNull();
    expect(view.querySelector('.list-side')?.closest('[inert]') ?? view.querySelector('.list-side[inert]')).not.toBeNull();
    expect(reachable(panel).length).toBeGreaterThan(3);
  });

  it('T-FOC-001: Back makes the list reachable again and focus is on the row that was opened', async () => {
    phone(true);
    const { form } = middle();
    const { view } = await openEditor(form);
    await openQuestion(view, 'C');
    await click(getButton(view, 'Back to the list'));
    expect(view.querySelector('[inert]')).toBeNull();
    expect(document.activeElement).toBe(rowFor(view, 'C').querySelector('button.row-open'));
  });

  it('T-FOC-001: on a wide screen the list and the toolbar stay reachable beside the open question', async () => {
    phone(false);
    const { form } = middle();
    const { view } = await openEditor(form);
    await openQuestion(view, 'B');
    expect(view.querySelector('[inert]')).toBeNull();
    expect(getButton(view, 'Delete form').closest('[inert]')).toBeNull();
  });

  it('T-FOC-001: pick-up mode makes the toolbar and the open question inert, and leaving it makes them reachable again', async () => {
    phone(false);
    const { form } = middle();
    const { view } = await openEditor(form);
    await openQuestion(view, 'B');
    await click(getButton(view, 'Move "D" to another place'));
    expect(getButton(view, 'Delete form').closest('[inert]')).not.toBeNull();
    expect((view.querySelector('.panel') as HTMLElement).closest('[inert]')).not.toBeNull();
    expect(view.querySelector('[data-place]')?.closest('[inert]')).toBeNull();
    await click(getButton(view, 'Cancel'));
    expect(view.querySelector('[inert]')).toBeNull();
  });
});
