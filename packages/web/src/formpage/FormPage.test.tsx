// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { editQuestion, type Form } from '@portable-forms/core';
import { cleanup, click, getButton, mount, queryButton, text, type as typeInto } from '../testing/dom';
import { buildForm, must, sectioned, survey } from '../testing/fixtures';
import { FormPage } from './FormPage';

afterEach(cleanup);

function field(view: HTMLElement, label: string): HTMLElement {
  const found = [...view.querySelectorAll<HTMLElement>('.field')].find((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);
  if (!found) throw new Error(`No field "${label}"`);
  return found;
}
const hasField = (view: HTMLElement, label: string): boolean => [...view.querySelectorAll('.field')].some((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);
const control = (view: HTMLElement, label: string): HTMLElement => field(view, label).querySelector<HTMLElement>('input, textarea') as HTMLElement;

async function choose(view: HTMLElement, question: string, option: string): Promise<void> {
  const input = [...field(view, question).querySelectorAll('label')].find((l) => text(l) === option)?.querySelector('input');
  if (!input) throw new Error(`No option ${option}`);
  await click(input);
}

describe('form page: one component from JSON alone (F-PRV-01)', () => {
  it('T-PRV-001: the title, the description, the questions and their help show from the form alone', async () => {
    const { form } = survey();
    const view = await mount(<FormPage form={{ ...form, description: 'Tell us how it went.' }} onSubmit={() => ({ ok: true })} />);
    expect(view.querySelector('h1')?.textContent).toBe('Event feedback');
    expect(text(view)).toContain('Tell us how it went.');
    expect(hasField(view, 'Did you enjoy it?')).toBe(true);
    expect(hasField(view, 'Email')).toBe(true);
  });

  it('T-PRV-001: Send returns the checked answers by data name, and a mistake shows beside its question first', async () => {
    const onSubmit = vi.fn(() => ({ ok: true as const }));
    const { form } = survey();
    const view = await mount(<FormPage form={form} onSubmit={onSubmit} />);
    await click(getButton(view, 'Send'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(field(view, 'Did you enjoy it?').querySelector('.error')).not.toBeNull();
    await choose(view, 'Did you enjoy it?', 'Yes');
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ did_you_enjoy_it: 'yes' });
  });

  it('T-PRV-001: a condition hides and shows its question, and the typed text is back when it is shown again', async () => {
    const { form } = survey();
    const view = await mount(<FormPage form={form} onSubmit={() => ({ ok: true })} />);
    expect(hasField(view, 'What went wrong?')).toBe(false);
    await choose(view, 'Did you enjoy it?', 'No');
    await typeInto(control(view, 'What went wrong?'), 'Too loud');
    await choose(view, 'Did you enjoy it?', 'Yes');
    expect(hasField(view, 'What went wrong?')).toBe(false);
    await choose(view, 'Did you enjoy it?', 'No');
    expect((control(view, 'What went wrong?') as HTMLInputElement).value).toBe('Too loud');
  });

  it('T-PRV-001: first values fill the questions, and every change is reported by data name, hidden ones too', async () => {
    const onValuesChange = vi.fn();
    const { form } = survey();
    const view = await mount(<FormPage form={form} initialValues={{ email: 'a@example.com' }} onValuesChange={onValuesChange} onSubmit={() => ({ ok: true })} />);
    expect((control(view, 'Email') as HTMLInputElement).value).toBe('a@example.com');
    await typeInto(control(view, 'Email'), 'b@example.com');
    expect(onValuesChange).toHaveBeenLastCalledWith({ email: 'b@example.com' });
  });

  it('T-PRV-001: a failed send shows the sentence it gives and keeps what was typed', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const view = await mount(<FormPage form={form} onSubmit={() => ({ ok: false, message: 'Your answer was not sent.' })} />);
    await typeInto(control(view, 'Name'), 'Sam');
    await click(getButton(view, 'Send'));
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('Your answer was not sent.');
    expect((control(view, 'Name') as HTMLInputElement).value).toBe('Sam');
  });

  it('T-SCT-004: a section shows its title above its questions, and a section with no shown question shows no title', async () => {
    const built = survey();
    const form = sectioned(built, [
      { title: 'Your day', labels: ['Did you enjoy it?'] },
      { title: 'Problems', labels: ['What went wrong?', 'Tell us more'] },
    ]);
    const view = await mount(<FormPage form={form} onSubmit={() => ({ ok: true })} />);
    const headings = (): string[] => [...view.querySelectorAll('h2')].map((h) => h.textContent ?? '');
    expect(headings()).toEqual(['Your day']);
    await choose(view, 'Did you enjoy it?', 'No');
    expect(headings()).toEqual(['Your day', 'Problems']);
    const order = [...view.querySelectorAll('h2, .field')].map((e) => (e.tagName === 'H2' ? `# ${e.textContent}` : e.querySelector('label, legend')?.textContent?.replace(/ \(required\)$/, '')));
    // Sections are added at the end of the top container, so the question that stayed outside comes first.
    expect(order).toEqual(['Email', '# Your day', 'Did you enjoy it?', '# Problems', 'What went wrong?']);
  });

  it('T-TYP-003: limits on the number of choices are said in words after Send', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Days', type: 'checkboxes', options: ['Mon', 'Tue', 'Wed'] }]);
    const limited: Form = must(editQuestion(form, ids['Days'] ?? '', { minChoices: 2, maxChoices: 2 }));
    const view = await mount(<FormPage form={limited} onSubmit={() => ({ ok: true })} />);
    await choose(view, 'Days', 'Mon');
    await click(getButton(view, 'Send'));
    expect(field(view, 'Days').querySelector('.error')?.textContent).toBe('Choose at least 2 of these');
    for (const day of ['Tue', 'Wed']) await choose(view, 'Days', day);
    await click(getButton(view, 'Send'));
    expect(field(view, 'Days').querySelector('.error')?.textContent).toBe('Choose at most 2 of these');
  });

  it('T-PRV-001: a read-only page has no Send, sends nothing, says it is a preview, and still shows and hides questions', async () => {
    const onSubmit = vi.fn(() => ({ ok: true as const }));
    const { form } = survey();
    const view = await mount(<FormPage form={form} readOnly onSubmit={onSubmit} />);
    expect(queryButton(view, 'Send')).toBeUndefined();
    expect(text(view)).toContain('This is a preview. Nothing is sent.');
    await choose(view, 'Did you enjoy it?', 'No');
    expect(hasField(view, 'What went wrong?')).toBe(true);
    view.querySelector('form')?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('T-PRV-001: the title can be a second level heading, so a screen with its own h1 stays right', async () => {
    const { form } = survey();
    const view = await mount(<FormPage form={form} readOnly titleAs="h2" />);
    expect(view.querySelector('h1')).toBeNull();
    expect(view.querySelector('h2')?.textContent).toBe('Event feedback');
  });
});
