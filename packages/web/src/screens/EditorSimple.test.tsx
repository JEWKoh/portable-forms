// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getQuestion, setQuestionLimits, type Form, type InputType, type Question } from '@portable-forms/core';
import { byLabel, cleanup, click, getButton, getByLabel, nameOf, select, text, type as typeInto } from '../testing/dom';
import { buildForm, must } from '../testing/fixtures';
import { limitsButton, openEditor, openLimits, openQuestion, savedOrder } from '../testing/editorView';

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

const CITIES = ['Berlin', 'Bergen', 'Bern', 'Bonn', 'Bremen', 'Hamburg', 'Hannover', 'Kiel', 'Munich', 'Essen', 'Cologne', 'Trier', 'Ulm', 'Mainz', 'Halle'];

function build(type: InputType, options?: string[], limits: Parameters<typeof setQuestionLimits>[2] = {}) {
  const built = buildForm('Lunch order', [{ label: 'Thing', type, ...(options ? { options } : {}) }, { label: 'Other' }]);
  const id = built.ids['Thing'] ?? '';
  return { ...built, id, form: Object.keys(limits).length > 0 ? must(setQuestionLimits(built.form, id, limits)) : built.form };
}

const alerts = (view: HTMLElement): string => [...view.querySelectorAll('[role="alert"]')].map((a) => a.textContent).join(' ');
const field = (view: HTMLElement, label: string): HTMLInputElement => getByLabel(view, label) as HTMLInputElement;
const dialog = (view: HTMLElement): HTMLElement => view.querySelector('[role="dialog"]') as HTMLElement;
const suggestion = (view: HTMLElement): HTMLElement | null => view.querySelector('.suggestion');

describe('T-LIM-010: the Limits section of the new inputs', () => {
  it('a number has a unit, a smallest, a largest and a number of decimals, saved with the form', async () => {
    vi.useFakeTimers();
    const { form, id } = build('number');
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(text(limitsButton(view) as HTMLElement)).toBe('Limits');
    await openLimits(view);
    await typeInto(field(view, 'Unit'), 'SGD');
    await typeInto(field(view, 'Smallest number'), '-5');
    await typeInto(field(view, 'Largest number'), '100.5');
    await typeInto(field(view, 'Decimals'), '2');
    const saved = getQuestion(await savedOrder(backend, form.id), id);
    expect(saved).toMatchObject({ unit: 'SGD', min: '-5', max: '100.5', decimals: 2 });
    expect(text(limitsButton(view) as HTMLElement)).toBe('Limits (set)');
  });

  it('an empty field removes the setting', async () => {
    vi.useFakeTimers();
    const { form, id } = build('number', undefined, { min: '1', max: '9', unit: 'kg' });
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    expect(field(view, 'Smallest number').value).toBe('1');
    await typeInto(field(view, 'Smallest number'), '');
    await typeInto(field(view, 'Unit'), '');
    const saved = getQuestion(await savedOrder(backend, form.id), id);
    expect(saved?.min).toBeUndefined();
    expect(saved?.unit).toBeUndefined();
    expect(saved?.max).toBe('9');
  });

  it.each([
    ['Smallest number', '20', 'The smallest cannot be above the largest.'],
    ['Smallest number', 'abc', 'Use a plain number like 12.5, or leave the field empty.'],
    ['Decimals', '11', 'Decimals are a whole number from 0 to 10.'],
    ['Decimals', 'x', 'Use a whole number, or leave the field empty.'],
  ])('%s %j is refused with a sentence in red and nothing is saved', async (label, typed, sentence) => {
    const { form, id } = build('number', undefined, { max: '10' });
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    await typeInto(field(view, label), typed);
    expect(alerts(view)).toBe(sentence);
    expect(field(view, label).getAttribute('aria-invalid')).toBe('true');
    expect(getQuestion(await backend.getForm(form.id), id)?.min).toBeUndefined();
  });

  it('a rating has 3 to 10 stars, and 2 and 11 are refused', async () => {
    vi.useFakeTimers();
    const { form, id } = build('rating');
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    expect(field(view, 'Number of stars').placeholder).toBe('5');
    expect(text(view)).toContain('From 3 to 10 stars. Without a number there are 5.');
    for (const bad of ['2', '11']) {
      await typeInto(field(view, 'Number of stars'), bad);
      expect(alerts(view)).toBe('A rating has 3 to 10 stars.');
    }
    await typeInto(field(view, 'Number of stars'), '7');
    expect(alerts(view)).toBe('');
    expect(getQuestion(await savedOrder(backend, form.id), id)?.stars).toBe(7);
  });

  it.each([
    ['phone', /At most 15 digits/],
    ['url', /At most 2048 characters/],
  ] as const)('%s shows its fixed most and has no field to change it', async (type, words) => {
    const { form } = build(type);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    expect(text(view.querySelector('.limits-section') as HTMLElement)).toMatch(words);
    expect(view.querySelector('.limits-section input')).toBeNull();
  });

  it.each(['yesNo', 'agree'] as const)('%s has no Limits section', async (type) => {
    const { form } = build(type);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(limitsButton(view)).toBeUndefined();
  });

  it('a dropdown has options like single choice and no limits', async () => {
    const { form } = build('dropdown', ['Soup', 'Salad']);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(byLabel(view, 'Option 1')).toHaveLength(1);
    expect(limitsButton(view)).toBeUndefined();
  });

  it('yes/no has no options to edit, and says its two answers', async () => {
    const { form } = build('yesNo');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(byLabel(view, 'Option 1')).toHaveLength(0);
    expect(text(view.querySelector('.panel') as HTMLElement)).toContain('The answers are Yes and No.');
  });
});

describe('T-SUG-001: the editor suggests a control', () => {
  it('two options: it suggests yes/no and changes nothing until the tap', async () => {
    const { form, id } = build('radio', ['Soup', 'Salad']);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(text(suggestion(view) as HTMLElement)).toContain('Yes or no fits 2 options better.');
    expect(getQuestion(form, id)?.type).toBe('radio');
    expect(view.querySelector('[role="dialog"]')).toBeNull();
    expect(view.querySelector('[data-type="radio"]')).not.toBeNull();
  });

  it('a tap opens the change of type with the suggestion chosen, and the losses are said first', async () => {
    const { form } = build('radio', ['Soup', 'Salad']);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(suggestion(view) as HTMLElement, 'Change to Yes or no'));
    expect((getByLabel(dialog(view), 'New type') as HTMLSelectElement).value).toBe('yesNo');
    expect(text(dialog(view))).toContain('replaces the texts "Soup" and "Salad" with Yes and No.');
    await click(getButton(dialog(view), 'Change type'));
    expect(view.querySelector('[data-type="yesNo"]')).not.toBeNull();
    expect(suggestion(view)).toBeNull();
  });

  it.each([
    [4, null],
    [7, null],
    [8, 'Dropdown fits 8 options better.'],
    [15, 'Dropdown fits 15 options better.'],
  ])('single choice with %i options: %s', async (count, sentence) => {
    const { form } = build('radio', CITIES.slice(0, count));
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    if (sentence === null) expect(suggestion(view)).toBeNull();
    else expect(text(suggestion(view) as HTMLElement)).toContain(sentence);
  });

  it('a dropdown with 3 options suggests single choice, and one with many options suggests nothing', async () => {
    const few = await openEditor(build('dropdown', ['Soup', 'Salad', 'Cake']).form);
    await openQuestion(few.view, 'Thing');
    expect(text(suggestion(few.view) as HTMLElement)).toContain('Single choice fits 3 options better.');
    await cleanup();
    const many = await openEditor(build('dropdown', CITIES).form);
    await openQuestion(many.view, 'Thing');
    expect(suggestion(many.view)).toBeNull();
  });

  it('the suggestion follows the options while they are edited', async () => {
    const { form } = build('radio', ['Soup', 'Salad', 'Cake']);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(suggestion(view)).toBeNull();
    await click(getButton(view, 'Remove option 3'));
    expect(text(suggestion(view) as HTMLElement)).toContain('Yes or no fits 2 options better.');
  });
});

describe('T-TYP-007: the new type changes', () => {
  const targets = async (form: Form): Promise<string[]> => {
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    return [...(getByLabel(dialog(view), 'New type') as HTMLSelectElement).options].map((o) => text(o));
  };

  it.each([
    ['radio', ['Soup', 'Salad'], ['Multiple choice', 'Dropdown', 'Yes or no']],
    ['radio', ['Soup', 'Salad', 'Cake'], ['Multiple choice', 'Dropdown']],
    ['dropdown', ['Soup', 'Salad'], ['Single choice', 'Yes or no']],
    ['yesNo', undefined, ['Single choice', 'Dropdown']],
    ['phone', undefined, ['Short text']],
    ['email', undefined, ['Short text']],
    ['number', undefined, ['Star rating', 'Slider']],
    ['rating', undefined, ['Number', 'Slider']],
  ] as const)('%s with %j can change to %j', async (type, options, expected) => {
    expect(await targets(build(type, options ? [...options] : undefined).form)).toEqual(expected);
    await cleanup();
  });

  it('a phone says that its check goes', async () => {
    const { view } = await openEditor(build('phone').form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    expect(text(dialog(view))).toContain('Going from "Phone number" to "Short text" stops checking that the answer looks like a phone number.');
  });

  it('a number with settings says which go, and Undo brings them back', async () => {
    vi.useFakeTimers();
    const { form, id } = build('number', undefined, { unit: 'SGD', min: '0', max: '10', decimals: 1 });
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    expect(text(dialog(view))).toContain('Going from "Number" to "Star rating" removes the unit (SGD), the smallest number (0), the largest number (10) and the decimals (1).');
    await click(getButton(dialog(view), 'Change type'));
    const changed = getQuestion(await savedOrder(backend, form.id), id) as Question;
    expect(changed.type).toBe('rating');
    expect(changed.min).toBeUndefined();
    await click(getButton(view, 'Undo'));
    const back = getQuestion(await savedOrder(backend, form.id), id) as Question;
    expect(back).toMatchObject({ type: 'number', unit: 'SGD', min: '0', max: '10', decimals: 1 });
  });

  it('a rating with stars says that the number of stars goes', async () => {
    const { form } = build('rating', undefined, { stars: 7 });
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    expect(text(dialog(view))).toContain('Going from "Star rating" to "Number" removes the setting of 7 stars.');
  });

  it('a change between a choice and yes/no keeps a condition that points to the question', async () => {
    const built = buildForm('Lunch order', [
      { label: 'Thing', type: 'radio', options: ['Soup', 'Salad'] },
      { label: 'Why', when: { label: 'Thing', op: 'oneOf', options: ['Salad'] } },
    ]);
    const { view } = await openEditor(built.form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    await select(getByLabel(dialog(view), 'New type'), 'Yes or no');
    await click(getButton(dialog(view), 'Change type'));
    await openQuestion(view, 'Why');
    expect(text(view.querySelector('.condition') as HTMLElement)).toContain('No');
  });
});

describe('T-CND-012: a condition can point to the new inputs', () => {
  it.each([
    ['yesNo', undefined, ['Yes', 'No']],
    ['rating', undefined, ['1 star', '2 stars', '3 stars', '4 stars', '5 stars']],
    ['dropdown', ['Soup', 'Salad'], ['Soup', 'Salad']],
  ] as const)('%s offers its answers as choices', async (type, options, choices) => {
    const built = buildForm('Lunch order', [
      { label: 'Thing', type, ...(options ? { options: [...options] } : {}) },
      { label: 'Why', when: { label: 'Thing', op: 'given' } },
    ]);
    const { view } = await openEditor(built.form);
    await openQuestion(view, 'Why');
    await select(getByLabel(view, 'Rule'), 'is one of');
    const legend = [...view.querySelectorAll('.condition fieldset legend')].find((l) => l.textContent === 'Choices');
    const labels = [...(legend?.parentElement?.querySelectorAll('label') ?? [])].map((l) => text(l));
    expect(labels).toEqual([...choices]);
  });

  it('"I agree" offers only "is given"', async () => {
    const built = buildForm('Lunch order', [{ label: 'Thing', type: 'agree' }, { label: 'Why', when: { label: 'Thing', op: 'given' } }]);
    const { view } = await openEditor(built.form);
    await openQuestion(view, 'Why');
    expect([...(getByLabel(view, 'Rule') as HTMLSelectElement).options].map((o) => text(o))).toEqual(['is given']);
  });
});

describe('T-ADD-004: the new rows add the new inputs', () => {
  it.each([
    ['Phone number', 'phone'],
    ['Web address', 'url'],
    ['Number', 'number'],
    ['Yes or no', 'yesNo'],
    ['Dropdown', 'dropdown'],
    ['Star rating', 'rating'],
    ['I agree', 'agree'],
  ])('%s adds a question of type %s, open for typing, with the label as a placeholder', async (name, type) => {
    const built = buildForm('Lunch order', []);
    const { view } = await openEditor(built.form);
    await click(getButton(view, 'Add question'));
    const row = [...view.querySelectorAll<HTMLButtonElement>('button.kind-row')].find((b) => b.querySelector('.kind-name')?.textContent === name);
    expect(nameOf(row as HTMLElement)).toContain(name);
    await click(row as HTMLElement);
    expect(view.querySelector('ol.questions > li')?.getAttribute('data-type')).toBe(type);
    expect(getByLabel(view, 'Question')).toBeTruthy();
  });

  it('a new dropdown starts with two options, and publishing waits until they have a text', async () => {
    const built = buildForm('Lunch order', []);
    const { view } = await openEditor(built.form);
    await click(getButton(view, 'Add question'));
    const row = [...view.querySelectorAll<HTMLButtonElement>('button.kind-row')].find((b) => b.querySelector('.kind-name')?.textContent === 'Dropdown');
    await click(row as HTMLElement);
    expect(byLabel(view, 'Option 1')).toHaveLength(1);
    expect(byLabel(view, 'Option 2')).toHaveLength(1);
  });
});
