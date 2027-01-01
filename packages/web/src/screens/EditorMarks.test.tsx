// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, click, getButton, getByLabel, getKindButton, text, type as typeInto } from '../testing/dom';
import { buildForm } from '../testing/fixtures';
import { limitsButton, openEditor, openLimits, openQuestion, phone } from '../testing/editorView';
import { createBlankForm } from '../forms';

afterEach(async () => {
  await cleanup();
  delete (window as { matchMedia?: unknown }).matchMedia;
});

const NO_TEXT = 'Give this question a text before you publish.';
const alerts = (view: HTMLElement): string => [...view.querySelectorAll('[role="alert"]')].map((a) => a.textContent).join(' | ');
const invalid = (view: HTMLElement): HTMLElement[] => [...view.querySelectorAll<HTMLElement>('[aria-invalid="true"]')];
const field = (view: HTMLElement, label: string): HTMLInputElement => getByLabel(view, label) as HTMLInputElement;

async function leave(el: HTMLElement): Promise<void> {
  await act(async () => {
    await Promise.resolve();
    el.blur();
  });
}

/** A blank form with a new single choice question open: its text and both options are empty. */
async function withNewChoice() {
  const opened = await openEditor(createBlankForm('Lunch order'));
  await click(getButton(opened.view, 'Add question'));
  await click(getKindButton(opened.view, 'Single choice'));
  return opened;
}

describe('the open question marks a field when it is left (F-QST-09)', () => {
  it('T-QST-022: leaving the empty question field shows the sentence as an alert with aria-invalid, and the options show nothing', async () => {
    const { view } = await withNewChoice();
    expect(invalid(view)).toEqual([]);
    expect(alerts(view)).toBe('');
    await leave(field(view, 'Question'));
    expect(alerts(view)).toBe(NO_TEXT);
    expect(field(view, 'Question').getAttribute('aria-invalid')).toBe('true');
    expect(field(view, 'Option 1').getAttribute('aria-invalid')).toBeNull();
    expect(field(view, 'Option 2').getAttribute('aria-invalid')).toBeNull();
  });

  it('T-QST-022: leaving an empty option marks that option only, with the sentence for two options', async () => {
    const { view } = await withNewChoice();
    // The question text is right, so leaving it marks nothing. Option 2 must have the focus before it can be left.
    await typeInto(field(view, 'Question'), 'Will you come?');
    act(() => field(view, 'Option 2').focus());
    await leave(field(view, 'Option 2'));
    expect(alerts(view)).toBe('Fill in this option. At least 2 are needed.');
    expect(invalid(view)).toEqual([field(view, 'Option 2')]);
  });

  it('T-QST-022: typing marks nothing, and a mistake that was shown goes when the text is right', async () => {
    const { view } = await withNewChoice();
    await typeInto(field(view, 'Question'), 'W');
    await typeInto(field(view, 'Question'), '');
    expect(alerts(view)).toBe('');
    expect(invalid(view)).toEqual([]);
    await leave(field(view, 'Question'));
    expect(alerts(view)).toBe(NO_TEXT);
    await typeInto(field(view, 'Question'), 'Will you come?');
    expect(alerts(view)).toBe('');
    expect(invalid(view)).toEqual([]);
  });

  it('T-QST-022: the window losing focus does not mark the field that still has the focus', async () => {
    const { view } = await withNewChoice();
    const label = field(view, 'Question');
    label.focus();
    await act(async () => {
      await Promise.resolve();
      // A browser sends this to the focused field when the window loses focus. The field is still the active element.
      label.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    expect(document.activeElement).toBe(label);
    expect(alerts(view)).toBe('');
    expect(invalid(view)).toEqual([]);
  });

  it('T-QST-022: Back with no text stays open, marks every mistake and focuses the first one', async () => {
    phone(true);
    const { view } = await withNewChoice();
    await click(getButton(view, 'Back to the list'));
    expect(view.querySelector('.panel')).not.toBeNull();
    expect(alerts(view)).toContain(NO_TEXT);
    expect(alerts(view)).toContain('Fill in this option. At least 2 are needed.');
    expect(invalid(view)).toHaveLength(3);
    expect(document.activeElement).toBe(field(view, 'Question'));

    await typeInto(field(view, 'Question'), 'Will you come?');
    await typeInto(field(view, 'Option 1'), 'Yes');
    await typeInto(field(view, 'Option 2'), 'No');
    await click(getButton(view, 'Back to the list'));
    expect(view.querySelector('.panel')).toBeNull();
  });

  it('T-QST-022: Back with a refused limit stays open and opens Limits with the focus on the refused field', async () => {
    phone(true);
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, 'Fewest characters'), '10');
    await typeInto(field(view, 'Most characters'), '5');
    expect(field(view, 'Most characters').getAttribute('aria-invalid')).toBe('true');
    await click(limitsButton(view) as HTMLElement);
    expect(limitsButton(view)?.getAttribute('aria-expanded')).toBe('false');
    await click(getButton(view, 'Back to the list'));
    expect(view.querySelector('.panel')).not.toBeNull();
    expect(limitsButton(view)?.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(field(view, 'Most characters'));
  });

  it('T-QST-022: Delete question works on an unfinished question, and Undo brings it back without a message', async () => {
    const { view } = await withNewChoice();
    expect(view.querySelectorAll('ol.questions > li')).toHaveLength(1);
    await click(getButton(view, 'Delete question'));
    expect(view.querySelectorAll('ol.questions > li')).toHaveLength(0);
    await click(getButton(view, 'Undo'));
    expect(view.querySelectorAll('ol.questions > li')).toHaveLength(1);
    expect(alerts(view)).toBe('');
    expect(text(view)).not.toContain(NO_TEXT);
    expect(invalid(view)).toEqual([]);
  });

  it('T-QST-022: Undo of a removed option that was left shows no message again', async () => {
    const { view } = await withNewChoice();
    await typeInto(field(view, 'Question'), 'Will you come?');
    await click(getButton(view, 'Add option'));
    act(() => field(view, 'Option 3').focus());
    await leave(field(view, 'Option 3'));
    expect(invalid(view)).toEqual([field(view, 'Option 3')]);
    await click(getButton(view, 'Remove option 3'));
    expect(alerts(view)).toBe('');
    await click(getButton(view, 'Undo'));
    expect(field(view, 'Option 3')).toBeDefined();
    expect(alerts(view)).toBe('');
    expect(invalid(view)).toEqual([]);
  });

  it('T-QST-022: Undo of a deleted question whose field was left shows no message again', async () => {
    const { view } = await withNewChoice();
    await leave(field(view, 'Question'));
    expect(alerts(view)).toBe(NO_TEXT);
    await click(getButton(view, 'Delete question'));
    await click(getButton(view, 'Undo'));
    expect(view.querySelectorAll('ol.questions > li')).toHaveLength(1);
    expect(alerts(view)).toBe('');
    expect(text(view)).not.toContain('has no text yet');
    expect(invalid(view)).toEqual([]);
  });
});
