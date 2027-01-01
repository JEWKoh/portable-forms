// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getQuestion, type Form, type Question } from '@portable-forms/core';
import { byLabel, cleanup, click, getByLabel, text, type as typeInto } from '../testing/dom';
import { buildForm } from '../testing/fixtures';
import { limitsButton, openEditor, openLimits, openQuestion, savedOrder } from '../testing/editorView';

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

type Limits = Partial<Pick<Question, 'minLength' | 'maxLength' | 'minChoices' | 'maxChoices'>>;

function withLimits(form: Form, id: string, limits: Limits): Form {
  return { ...form, items: { ...form.items, [id]: { ...(form.items[id] as Question), ...limits } } };
}

function build(limits: Limits = {}, type: 'shortText' | 'longText' | 'email' | 'radio' | 'checkboxes' = 'shortText') {
  const built = buildForm('Lunch order', [{ label: 'Name', type, ...(type === 'radio' || type === 'checkboxes' ? { options: ['Soup', 'Salad', 'Cake', 'Tea'] } : {}) }, { label: 'Other' }]);
  return { ...built, form: withLimits(built.form, built.ids['Name'] ?? '', limits) };
}

const alerts = (view: HTMLElement): string => [...view.querySelectorAll('[role="alert"]')].map((a) => a.textContent).join(' ');
const field = (view: HTMLElement, label: string): HTMLInputElement => getByLabel(view, label) as HTMLInputElement;
const hidden = (view: HTMLElement, label: string): boolean => byLabel(view, label).every((el) => el.closest('[hidden]') !== null);

describe('the Limits section of a question (F-LIM-01)', () => {
  it('T-LIM-005: it is closed at first, with its button, and the fields are not there to reach', async () => {
    const { form } = build();
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    const button = limitsButton(view);
    expect(button?.getAttribute('aria-expanded')).toBe('false');
    expect(hidden(view, 'Fewest characters')).toBe(true);
    expect(hidden(view, 'Most characters')).toBe(true);
    await click(button as HTMLElement);
    expect(limitsButton(view)?.getAttribute('aria-expanded')).toBe('true');
    expect(field(view, 'Fewest characters')).toBeTruthy();
    expect(field(view, 'Most characters')).toBeTruthy();
  });

  it('T-LIM-005: the title says "(set)" when a limit is set, and the button closes the section again', async () => {
    const { form, ids } = build({ minLength: 3 });
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    expect(text(limitsButton(view) as HTMLElement)).toBe('Limits (set)');
    await openLimits(view);
    await click(limitsButton(view) as HTMLElement);
    expect(limitsButton(view)?.getAttribute('aria-expanded')).toBe('false');
    expect(getQuestion(form, ids['Name'] ?? '')?.minLength).toBe(3);
  });

  it('T-LIM-005: short text says the number that holds without a most, and the most field shows it', async () => {
    const { form } = build();
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    expect(text(view)).toContain('Without a number, answers may have up to 500 characters.');
    expect(field(view, 'Most characters').placeholder).toBe('500');
    expect(field(view, 'Fewest characters').value).toBe('');
  });

  it('T-LIM-005: the message box says 5000', async () => {
    const { form } = build({}, 'longText');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    expect(text(view)).toContain('Without a number, answers may have up to 5000 characters.');
    expect(field(view, 'Most characters').placeholder).toBe('5000');
  });

  it('T-LIM-005: the fields are labelled, and the help line belongs to the most field', async () => {
    const { form } = build();
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    const described = (field(view, 'Most characters').getAttribute('aria-describedby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ');
    expect(described).toContain('Without a number, answers may have up to 500 characters.');
  });

  it('T-LIM-001: email and single choice have no Limits section, and multiple choice has its own fields', async () => {
    for (const type of ['email', 'radio'] as const) {
      const { form } = build({}, type);
      const { view } = await openEditor(form);
      await openQuestion(view, 'Name');
      expect(limitsButton(view), type).toBeUndefined();
      await cleanup();
    }
    const { form } = build({}, 'checkboxes');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    expect(field(view, 'Fewest choices')).toBeTruthy();
    expect(field(view, 'Most choices')).toBeTruthy();
    expect(byLabel(view, 'Fewest characters')).toHaveLength(0);
  });

  it('T-LIM-001: a fewest and a most are set and saved with the form', async () => {
    vi.useFakeTimers();
    const { form, ids } = build();
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, 'Fewest characters'), '3');
    await typeInto(field(view, 'Most characters'), '100');
    expect(alerts(view)).toBe('');
    const saved = getQuestion(await savedOrder(backend, form.id), ids['Name'] ?? '');
    expect(saved).toMatchObject({ minLength: 3, maxLength: 100 });
    expect(text(limitsButton(view) as HTMLElement)).toBe('Limits (set)');
  });

  it('T-LIM-001: an empty field removes the limit, and the most is the cap again', async () => {
    vi.useFakeTimers();
    const { form, ids } = build({ minLength: 3, maxLength: 100 });
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    expect(field(view, 'Most characters').value).toBe('100');
    await typeInto(field(view, 'Most characters'), '');
    const saved = getQuestion(await savedOrder(backend, form.id), ids['Name'] ?? '');
    expect(saved?.minLength).toBe(3);
    expect(saved && Object.hasOwn(saved, 'maxLength')).toBe(false);
    expect(field(view, 'Most characters').placeholder).toBe('500');
  });

  it('T-LIM-001: text that is not a number gets a sentence and nothing is saved', async () => {
    vi.useFakeTimers();
    const { form, ids } = build();
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, 'Most characters'), 'lots');
    expect(alerts(view)).toContain('Use a whole number, or leave the field empty.');
    expect(getQuestion(await savedOrder(backend, form.id), ids['Name'] ?? '')?.maxLength).toBeUndefined();
  });
});

describe('the editor refuses limits nobody could meet (F-LIM-04)', () => {
  it('T-LIM-005: a fewest above the most says so beside the field, keeps the typed number, and the most is not saved', async () => {
    vi.useFakeTimers();
    const { form, ids } = build();
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, 'Fewest characters'), '10');
    await typeInto(field(view, 'Most characters'), '5');
    expect(alerts(view)).toContain('The fewest cannot be above the most.');
    expect(field(view, 'Most characters').value).toBe('5');
    expect(field(view, 'Most characters').getAttribute('aria-invalid')).toBe('true');
    const saved = getQuestion(await savedOrder(backend, form.id), ids['Name'] ?? '');
    expect(saved?.maxLength).toBeUndefined();
  });

  it('T-LIM-005: after a refusal, lowering the other field retries the refused number, so no stale error or unsaved number is left', async () => {
    vi.useFakeTimers();
    const { form, ids } = build();
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, 'Fewest characters'), '10');
    await typeInto(field(view, 'Most characters'), '5');
    expect(alerts(view)).toContain('The fewest cannot be above the most.');
    await typeInto(field(view, 'Fewest characters'), '3');
    expect(alerts(view)).toBe('');
    expect(field(view, 'Most characters').getAttribute('aria-invalid')).toBeNull();
    const saved = getQuestion(await savedOrder(backend, form.id), ids['Name'] ?? '');
    expect(saved?.minLength).toBe(3);
    expect(saved?.maxLength).toBe(5);
  });

  it.each([
    ['Fewest characters', '600', 'The fewest cannot be above 500.'],
    ['Most characters', '600', 'The most cannot be above 500.'],
    ['Most characters', '0', 'The most must be at least 1.'],
  ])('T-LIM-005: short text, %s %s says "%s"', async (label, typed, sentence) => {
    vi.useFakeTimers();
    const { form, ids } = build();
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, label), typed);
    expect(alerts(view)).toContain(sentence);
    const saved = getQuestion(await savedOrder(backend, form.id), ids['Name'] ?? '');
    expect(saved?.minLength).toBeUndefined();
    expect(saved?.maxLength).toBeUndefined();
  });

  it('T-LIM-005: the sentence goes when the number is corrected, and then it is saved', async () => {
    vi.useFakeTimers();
    const { form, ids } = build();
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, 'Most characters'), '600');
    expect(alerts(view)).toContain('The most cannot be above 500.');
    await typeInto(field(view, 'Most characters'), '60');
    expect(alerts(view)).toBe('');
    expect(field(view, 'Most characters').getAttribute('aria-invalid')).toBeNull();
    expect(getQuestion(await savedOrder(backend, form.id), ids['Name'] ?? '')?.maxLength).toBe(60);
  });

  it('T-LIM-005: the message box allows up to 5000 and refuses 5001', async () => {
    const { form } = build({}, 'longText');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, 'Most characters'), '5000');
    expect(alerts(view)).toBe('');
    await typeInto(field(view, 'Most characters'), '5001');
    expect(alerts(view)).toContain('The most cannot be above 5000.');
  });

  it.each([
    ['Fewest choices', '5', 'The fewest cannot be above the number of options (4).'],
    ['Most choices', '0', 'The most must be at least 1.'],
  ])('T-LIM-005: multiple choice with 4 options, %s %s says "%s"', async (label, typed, sentence) => {
    const { form } = build({}, 'checkboxes');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, label), typed);
    expect(alerts(view)).toContain(sentence);
  });

  it('T-LIM-005: multiple choice, a fewest of 3 and a most of 2 says the fewest cannot be above the most', async () => {
    const { form } = build({}, 'checkboxes');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    await openLimits(view);
    await typeInto(field(view, 'Fewest choices'), '3');
    await typeInto(field(view, 'Most choices'), '2');
    expect(alerts(view)).toContain('The fewest cannot be above the most.');
  });

  it('T-LIM-005: the section button is a real button that points at the section it opens', async () => {
    const { form } = build();
    const { view } = await openEditor(form);
    await openQuestion(view, 'Name');
    const button = limitsButton(view) as HTMLButtonElement;
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('type')).toBe('button');
    await openLimits(view);
    const region = document.getElementById(limitsButton(view)?.getAttribute('aria-controls') ?? '');
    expect(region).not.toBeNull();
    expect(region?.contains(field(view, 'Fewest characters'))).toBe(true);
  });
});
