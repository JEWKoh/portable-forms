// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { getQuestion, setQuestionLimits, type InputType } from '@portable-forms/core';
import { cleanup, click, getButton, getByLabel, mount, press, select, settle, text, type as typeInto } from '../testing/dom';
import { buildForm, must } from '../testing/fixtures';
import { limitsButton, openEditor, openLimits, openQuestion, savedOrder } from '../testing/editorView';
import { seeded } from '../testing/backend';
import { AnswersPage } from './Answers';

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

function build(type: InputType, limits: Parameters<typeof setQuestionLimits>[2] = {}) {
  const built = buildForm('Lunch order', [{ label: 'Thing', type }, { label: 'Other' }]);
  const id = built.ids['Thing'] ?? '';
  return { ...built, id, form: Object.keys(limits).length > 0 ? must(setQuestionLimits(built.form, id, limits)) : built.form };
}

const section = (view: HTMLElement): HTMLElement => view.querySelector('.limits-section') as HTMLElement;

describe('T-PHC-004: the start country of a phone (F-INP-15)', () => {
  it('the Limits section shows the fixed most and the field "Start country", Singapore when nothing is set', async () => {
    const { form } = build('phone');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    expect(text(section(view))).toContain('At most 15 digits with the country code.');
    const country = getByLabel(view, 'Start country') as HTMLInputElement;
    expect(country.getAttribute('role')).toBe('combobox');
    expect(country.value).toBe('Singapore (+65)');
    const help = (country.getAttribute('aria-describedby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '');
    expect(help).toContain('Shown first. People can choose another country.');
  });

  it('choosing a country saves it with the question, and the title says "(set)"', async () => {
    vi.useFakeTimers();
    const { form, id } = build('phone');
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    const country = getByLabel(view, 'Start country');
    await typeInto(country, 'malay');
    await press(country, 'ArrowDown');
    await press(country, 'Enter');
    expect((getByLabel(view, 'Start country') as HTMLInputElement).value).toBe('Malaysia (+60)');
    expect(getQuestion(await savedOrder(backend, form.id), id)?.country).toBe('MY');
    expect(text(limitsButton(view) as HTMLElement)).toBe('Limits (set)');
  });

  it('a saved start country is shown in the field', async () => {
    const { form } = build('phone', { country: 'GB' });
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    expect((getByLabel(view, 'Start country') as HTMLInputElement).value).toBe('United Kingdom (+44)');
  });

  it('a phone changed to short text says that the start country goes', async () => {
    const { form } = build('phone', { country: 'MY' });
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    expect(text(view.querySelector('[role="dialog"]') as HTMLElement)).toContain('Going from "Phone" to "Short text" stops checking that the answer looks like a phone number and drops the start country.');
  });
});

describe('T-ADR-003: the start country of an address (F-INP-16, D-52)', () => {
  it('the settings are open at once and show the field "Start country", Singapore when nothing is set, and no radio buttons for a kind', async () => {
    const { form } = build('address');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(limitsButton(view)?.getAttribute('aria-expanded')).toBe('true');
    const country = getByLabel(view, 'Start country') as HTMLInputElement;
    expect(country.getAttribute('role')).toBe('combobox');
    expect(country.value).toBe('Singapore (+65)');
    const help = (country.getAttribute('aria-describedby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '');
    expect(help).toContain('Shown first. People can choose another country.');
    expect(view.querySelector('.limits-section input[type="radio"]')).toBeNull();
    expect(text(section(view))).not.toContain('Kind of address');
  });

  it('shows the fixed most of each part, for Singapore and for another country', async () => {
    const { form } = build('address');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    expect(text(section(view))).toContain('200 characters');
    expect(text(section(view))).toContain('500 characters and 5 lines');
  });

  it('choosing a country saves it with the question, and the title says "(set)"', async () => {
    vi.useFakeTimers();
    const { form, id } = build('address');
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    const country = getByLabel(view, 'Start country');
    await typeInto(country, 'malay');
    await press(country, 'ArrowDown');
    await press(country, 'Enter');
    expect((getByLabel(view, 'Start country') as HTMLInputElement).value).toBe('Malaysia (+60)');
    const saved = getQuestion(await savedOrder(backend, form.id), id);
    expect(saved?.country).toBe('MY');
    expect(saved?.addressKind).toBeUndefined();
    expect(text(limitsButton(view) as HTMLElement)).toBe('Limits (set)');
  });

  it('a saved start country is shown in the field', async () => {
    const { form } = build('address', { country: 'GB' });
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await openLimits(view);
    expect((getByLabel(view, 'Start country') as HTMLInputElement).value).toBe('United Kingdom (+44)');
  });

  it('the settings of a phone are open at once too, the start country before the fixed most', async () => {
    const { form } = build('phone');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(limitsButton(view)?.getAttribute('aria-expanded')).toBe('true');
    const country = getByLabel(view, 'Start country');
    const most = [...section(view).querySelectorAll('p')].find((p) => p.textContent?.includes('At most 15 digits')) as HTMLElement;
    expect(country.compareDocumentPosition(most) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('an address changed to a message box says that the parts become one text, and no other type is offered', async () => {
    const { form } = build('address');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    const dialog = view.querySelector('[role="dialog"]') as HTMLElement;
    expect([...dialog.querySelectorAll('option')].map((o) => text(o))).toEqual(['Message box']);
    expect(text(dialog)).toContain('Going from "Address" to "Message box" turns the parts into one text, with one part on each line.');
  });

  it('an address with a start country changed to a message box drops the start country', async () => {
    vi.useFakeTimers();
    const { form, id } = build('address', { country: 'MY' });
    const { view, backend } = await openEditor(form);
    await openQuestion(view, 'Thing');
    await click(getButton(view, 'Change type'));
    const dialog = view.querySelector('[role="dialog"]') as HTMLElement;
    await select(getByLabel(dialog, 'New type'), 'Message box');
    await click(getButton(dialog, 'Change type'));
    const saved = getQuestion(await savedOrder(backend, form.id), id);
    expect(saved?.type).toBe('longText');
    expect(saved?.country).toBeUndefined();
  });

  it('the Add question row "Address" adds an address question', async () => {
    const { form } = build('shortText');
    const { view } = await openEditor(form);
    await click(getButton(view, 'Add question'));
    const row = [...view.querySelectorAll<HTMLButtonElement>('button.kind-row')].find((b) => b.querySelector('.kind-name')?.textContent === 'Address');
    await click(row as HTMLElement);
    expect([...view.querySelectorAll('ol.questions > li')].some((li) => li.getAttribute('data-type') === 'address')).toBe(true);
  });
});

describe('T-ADR-003 T-OVW-001: phone and address on the responses page', () => {
  async function withAnswers() {
    const { form } = buildForm('Contact', [
      { label: 'Mobile', type: 'phone' },
      { label: 'Home', type: 'address' },
    ]);
    const { backend } = await seeded(form);
    const made = await backend.getForm(form.id);
    await backend.publishForm(form.id, made.revision);
    const street = ['12 Example Road', '7 Sample Lane', '3 Test Avenue'];
    for (const [i, lines] of street.entries()) {
      await backend.sendAnswer(form.id, { id: `answer-0000${i + 1}`, version: 1, values: { mobile: `+6581234${String(500 + i)}`, home: { country: 'SG', lines, unit: '#03-45', postalCode: '123456' } } });
    }
    return { backend, form };
  }

  it('shows the international form and the parts of an address as text, one part on each line', async () => {
    const { backend, form } = await withAnswers();
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    const first = view.querySelector('ol.answers > li') as HTMLElement;
    const dds = [...first.querySelectorAll('dd')];
    expect(dds[0]?.textContent).toBe('+6581234502');
    expect(dds[1]?.textContent).toBe('3 Test Avenue\n#03-45\n123456\nSingapore');
    expect(dds[1]?.classList.contains('lines')).toBe(true);
    expect(first.querySelector('a')).toBeNull();
  });

  it('the overview says how many answered and lists no number and no address', async () => {
    const { backend, form } = await withAnswers();
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    const overview = view.querySelector('.overview') as HTMLElement;
    const lines = [...overview.querySelectorAll('.overview-item')].map((li) => [li.querySelector('h3')?.textContent, li.querySelector('.muted')?.textContent]);
    expect(lines).toEqual([['Mobile', '3 answers'], ['Home', '3 answers']]);
    expect(overview.querySelector('.overview-counts')).toBeNull();
    for (const secret of ['+6581234', 'Example Road', '123456', 'Sample Lane']) expect(overview.textContent).not.toContain(secret);
  });
});

describe('T-SUG-004: let the browser fill this in (F-SUG-02, D-62)', () => {
  const offer = (view: HTMLElement): HTMLInputElement | undefined => [...view.querySelectorAll('label')].find((l) => l.textContent?.startsWith('Let the browser fill this in'))?.querySelector('input') ?? undefined;

  it('is offered when the label is plainly about the person, is off at first, and is set by the designer', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Full name', type: 'shortText' }]);
    const { view } = await openEditor(form);
    await openQuestion(view, 'Full name');
    expect(offer(view)?.checked).toBe(false);
    expect(offer(view)?.closest('label')?.textContent).toBe('Let the browser fill this in (name)');
    await click(offer(view) as HTMLInputElement);
    expect(offer(view)?.checked).toBe(true);
  });

  it('is not offered for another label', async () => {
    const { form } = build('shortText');
    const { view } = await openEditor(form);
    await openQuestion(view, 'Thing');
    expect(offer(view)).toBeUndefined();
  });
});
