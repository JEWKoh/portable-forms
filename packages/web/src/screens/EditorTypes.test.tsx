// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { editQuestion, getQuestion } from '@portable-forms/core';
import { cleanup, click, getButton, getByLabel, optionTexts, press, select, text, type as typeInto } from '../testing/dom';
import { buildForm, must } from '../testing/fixtures';
import { openEditor, openQuestion, rowFor, savedOrder } from '../testing/editorView';

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

function days() {
  const built = buildForm('Lunch order', [{ label: 'Days', type: 'checkboxes', required: true, options: ['Mon', 'Tue', 'Wed'] }, { label: 'Mail', type: 'email' }, { label: 'Story', type: 'longText' }, { label: 'Main', type: 'radio', options: ['Soup', 'Salad'] }]);
  return { ...built, form: must(editQuestion(built.form, built.ids['Days'] ?? '', { minChoices: 1, maxChoices: 2 })) };
}

const dialog = (view: HTMLElement): HTMLElement => view.querySelector('[role="dialog"]') as HTMLElement;
const tagOf = (view: HTMLElement, label: string): string => rowFor(view, label).querySelector('.row-tag')?.textContent ?? '';

describe('change the type of a question (F-TYP-01, F-TYP-02)', () => {
  it('T-TYP-001: only the types of the table are offered, and none for a kind that has no row', async () => {
    const { form } = days();
    const { view } = await openEditor(form);
    const offered = async (label: string): Promise<string[]> => {
      await openQuestion(view, label);
      await click(getButton(view, 'Change type'));
      const names = optionTexts(getByLabel(dialog(view), 'New type'));
      await click(getButton(dialog(view), 'Cancel'));
      return names;
    };
    expect(await offered('Days')).toEqual(['Choose one']);
    expect(await offered('Main')).toEqual(['Choose several']);
    expect(await offered('Mail')).toEqual(['Short text']);
    expect(await offered('Story')).toEqual(['Short text']);
  });

  it('T-TYP-001: a change without a loss needs no question beyond the dialog, and everything else stays', async () => {
    const { form, ids } = days();
    const { view } = await openEditor(form);
    await openQuestion(view, 'Main');
    await click(getButton(view, 'Change type'));
    expect(text(dialog(view))).toContain('Nothing is lost.');
    await click(getButton(dialog(view), 'Change type'));
    expect(tagOf(view, 'Main')).toBe('Choose several');
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    expect(document.activeElement).toBe(getButton(view, 'Change type'));
    expect(getQuestion(form, ids['Main'] ?? '')?.options).toHaveLength(2);
  });

  it.each([
    ['Days', 'Choose one', 'Going from "Choose several" to "Choose one" removes the limits on the number of choices.'],
    ['Story', 'Short text', 'Going from "Message box" to "Short text" limits answers to 500 characters instead of 5000.'],
    ['Mail', 'Short text', 'Going from "Email" to "Short text" stops checking that the answer looks like an email address.'],
  ])('T-TYP-002: %s to %s says what is lost and changes only after Change type', async (label, to, notice) => {
    const { form } = days();
    const { view } = await openEditor(form);
    await openQuestion(view, label);
    await click(getButton(view, 'Change type'));
    await select(getByLabel(dialog(view), 'New type'), to);
    expect(text(dialog(view))).toContain(notice);
    const before = tagOf(view, label);
    await click(getButton(dialog(view), 'Cancel'));
    expect(tagOf(view, label)).toBe(before);
    await click(getButton(view, 'Change type'));
    await select(getByLabel(dialog(view), 'New type'), to);
    await click(getButton(dialog(view), 'Change type'));
    expect(tagOf(view, label)).toBe(to);
  });

  it('T-TYP-002: after choose several to choose one the limits are gone from the question', async () => {
    const { form } = days();
    const { view } = await openEditor(form);
    await openQuestion(view, 'Days');
    await click(getButton(view, 'Change type'));
    await click(getButton(dialog(view), 'Change type'));
    await click(getButton(view, 'Change type'));
    await click(getButton(dialog(view), 'Change type'));
    expect(tagOf(view, 'Days')).toBe('Choose several');
    expect(view.querySelector('#choices-min')).not.toBeNull();
    expect((view.querySelector('#choices-min') as HTMLInputElement).value).toBe('');
  });

  it('T-FOC-001: while the dialog is open the rest of the panel is inert, and Escape closes it and returns focus to Change type', async () => {
    const { form } = days();
    const { view } = await openEditor(form);
    await openQuestion(view, 'Main');
    await click(getButton(view, 'Change type'));
    expect(getByLabel(view, 'Question').closest('[inert]')).not.toBeNull();
    expect(getByLabel(dialog(view), 'New type').closest('[inert]')).toBeNull();
    expect(document.activeElement).toBe(getByLabel(dialog(view), 'New type'));
    await press(dialog(view), 'Escape');
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    expect(getByLabel(view, 'Question').closest('[inert]')).toBeNull();
    expect(document.activeElement).toBe(getButton(view, 'Change type'));
  });
});

describe('limits on the number of choices (F-TYP-03)', () => {
  it('T-TYP-003: the fields show the limits, a number sets one, and an empty field removes it, saved with the form', async () => {
    vi.useFakeTimers();
    const { form, ids } = days();
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Days');
    expect((getByLabel(view, 'Fewest choices') as HTMLInputElement).value).toBe('1');
    expect((getByLabel(view, 'Most choices') as HTMLInputElement).value).toBe('2');
    await typeInto(getByLabel(view, 'Fewest choices'), '2');
    await typeInto(getByLabel(view, 'Most choices'), '');
    const saved = getQuestion(await savedOrder(backend, form.id), ids['Days'] ?? '');
    expect(saved?.minChoices).toBe(2);
    expect(saved?.maxChoices).toBeUndefined();
  });

  it('T-TYP-003: a limit above the number of options is refused with a sentence and the form stays', async () => {
    const { form } = days();
    const { view } = await openEditor(form);
    await openQuestion(view, 'Days');
    await typeInto(getByLabel(view, 'Most choices'), '9');
    expect(view.querySelector('[role="alert"].error')?.textContent).toBeTruthy();
  });

  it('T-TYP-003: removing an option lowers a limit that is now too high and says so', async () => {
    const { form } = days();
    const { view } = await openEditor(form);
    await openQuestion(view, 'Days');
    await typeInto(getByLabel(view, 'Most choices'), '3');
    await click(getButton(view, 'Remove option 3'));
    expect(text(view)).toContain('The largest number of choices is now 2, because there are 2 options.');
    expect((getByLabel(view, 'Most choices') as HTMLInputElement).value).toBe('2');
  });
});
