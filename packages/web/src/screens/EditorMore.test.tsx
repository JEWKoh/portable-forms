// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getQuestion, setQuestionLimits, type Form, type InputType, type Question } from '@portable-forms/core';
import { byLabel, cleanup, click, getButton, getByLabel, select, text, type as typeInto } from '../testing/dom';
import { buildForm, must } from '../testing/fixtures';
import { limitsButton, openEditor, openLimits, openQuestion, savedOrder } from '../testing/editorView';

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

function build(type: InputType, options?: string[], limits: Parameters<typeof setQuestionLimits>[2] = {}) {
  const built = buildForm('Lunch order', [{ label: 'Thing', type, ...(options ? { options } : {}) }, { label: 'Other' }]);
  const id = built.ids['Thing'] ?? '';
  return { ...built, id, form: Object.keys(limits).length > 0 ? must(setQuestionLimits(built.form, id, limits)) : built.form };
}

const alerts = (view: HTMLElement): string => [...view.querySelectorAll('[role="alert"]')].map((a) => a.textContent).join(' ');
const field = (view: HTMLElement, label: string): HTMLInputElement => getByLabel(view, label) as HTMLInputElement;
const dialog = (view: HTMLElement): HTMLElement => view.querySelector('[role="dialog"]') as HTMLElement;

describe('T-LIM-010: the Limits section of the other inputs', () => {
  it.each(['slider', 'rangeSlider'] as const)('a %s has a smallest, a largest and a step, saved with the form', async (type) => {
    vi.useFakeTimers();
    const { form, id } = build(type);
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(text(limitsButton(view) as HTMLElement)).toBe('Limits');
    await openLimits(view);
    expect(field(view, 'Smallest number').placeholder).toBe('0');
    expect(field(view, 'Largest number').placeholder).toBe('100');
    expect(field(view, 'Step').placeholder).toBe('1');
    await typeInto(field(view, 'Largest number'), '10');
    await typeInto(field(view, 'Step'), '2');
    await typeInto(field(view, 'Smallest number'), '-4');
    expect(alerts(view)).toBe('');
    expect(getQuestion(await savedOrder(backend, form.id), id)).toMatchObject({ min: '-4', max: '10', step: '2' });
    expect(text(limitsButton(view) as HTMLElement)).toBe('Limits (set)');
  });

  it.each([
    ['Step', '0', 'The step must be a plain number above 0.'],
    ['Step', '3', 'The largest must be a whole number of steps above the smallest.'],
    ['Smallest number', '200', 'The smallest cannot be above the largest.'],
    ['Step', 'x', 'Use a plain number like 12.5, or leave the field empty.'],
  ])('slider %s %j is refused with a sentence in red and nothing is saved', async (label, typed, sentence) => {
    const { form, id } = build('slider');
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    await typeInto(field(view, label), typed);
    expect(alerts(view)).toBe(sentence);
    expect(field(view, label).getAttribute('aria-invalid')).toBe('true');
    const saved = getQuestion(await backend.getForm(form.id), id);
    expect(saved?.step).toBeUndefined();
    expect(saved?.min).toBeUndefined();
  });

  it.each([
    ['date', 'Earliest day', 'Latest day', '2024-01-01', '2024-12-31'],
    ['dateRange', 'Earliest day', 'Latest day', '2024-01-01', '2024-12-31'],
    ['time', 'Earliest time', 'Latest time', '09:00', '17:00'],
    ['datetime', 'Earliest moment', 'Latest moment', '2024-01-01T09:00+08:00', '2024-12-31T17:00Z'],
  ] as const)('a %s has an earliest and a latest, saved with the form', async (type, first, last, a, b) => {
    vi.useFakeTimers();
    const { form, id } = build(type);
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    await typeInto(field(view, first), a);
    await typeInto(field(view, last), b);
    expect(alerts(view)).toBe('');
    expect(getQuestion(await savedOrder(backend, form.id), id)).toMatchObject({ earliest: a, latest: b });
  });

  it.each([
    ['date', 'Earliest day', '2023-02-29', 'The earliest must be a real day like 2024-02-29.'],
    ['time', 'Latest time', '24:00', 'The latest must be a time like 09:30.'],
    ['datetime', 'Earliest moment', '2024-01-01T09:00', 'The earliest must be a moment like 2024-02-29T10:30+08:00.'],
  ] as const)('%s %s %j is refused with a sentence', async (type, label, typed, sentence) => {
    const { form } = build(type);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    await typeInto(field(view, label), typed);
    expect(alerts(view)).toBe(sentence);
  });

  it('an earliest after the latest is refused', async () => {
    const { form } = build('date', undefined, { latest: '2024-06-01' });
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    await typeInto(field(view, 'Earliest day'), '2024-07-01');
    expect(alerts(view)).toBe('The earliest cannot be after the latest.');
  });

  it('a ranking has options like single choice and no limits', async () => {
    const { form } = build('ranking', ['Tea', 'Coffee']);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(byLabel(view, 'Option 1')).toHaveLength(1);
    expect(limitsButton(view)).toBeUndefined();
  });
});

describe('T-TYP-007: the type changes of the other inputs in the editor', () => {
  async function targets(form: Form): Promise<string[]> {
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    return [...(getByLabel(dialog(view), 'New type') as HTMLSelectElement).options].map((o) => text(o));
  }

  it.each([
    ['slider', ['Number', 'Star rating']],
    ['rangeSlider', []],
    ['date', ['Date and time']],
    ['datetime', []],
    ['time', []],
  ] as const)('%s can change to %j', async (type, expected) => {
    const { form } = build(type);
    if (expected.length === 0) {
      const { view } = await openEditor(form);
      await openQuestion(view, 'Thing');
      expect(getButton(view, 'Change type').disabled || byLabel(view, 'New type').length === 0).toBe(true);
    } else expect(await targets(form)).toEqual(expected);
  });

  it('a slider with a step says that the step goes, and Undo brings it back', async () => {
    vi.useFakeTimers();
    const { form, id } = build('slider', undefined, { min: '0', max: '10', step: '2' });
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    await select(getByLabel(dialog(view), 'New type'), 'Number');
    expect(text(dialog(view))).toContain('Going from "Slider" to "Number" removes the step (2).');
    await click(getButton(dialog(view), 'Change type'));
    const changed = getQuestion(await savedOrder(backend, form.id), id) as Question;
    expect(changed).toMatchObject({ type: 'number', min: '0', max: '10' });
    expect(changed.step).toBeUndefined();
    await click(getButton(view, 'Undo'));
    expect(getQuestion(await savedOrder(backend, form.id), id)).toMatchObject({ type: 'slider', step: '2' });
  });

  it('a date with an earliest day says that the limits go on the way to date and time', async () => {
    const { form } = build('date', undefined, { earliest: '2024-01-01', latest: '2024-12-31' });
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    expect(text(dialog(view))).toContain('Going from "Date" to "Date and time" removes the earliest day (2024-01-01) and the latest day (2024-12-31).');
  });
});
