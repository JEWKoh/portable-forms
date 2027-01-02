// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FormPage } from '../formpage';
import { cleanup, click, getButton, mount, queryButton, text, type as typeInto } from '../testing/dom';
import { buildForm } from '../testing/fixtures';

afterEach(cleanup);

function field(view: HTMLElement, label: string): HTMLElement {
  const found = [...view.querySelectorAll<HTMLElement>('.field')].find((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);
  if (!found) throw new Error(`No field "${label}"`);
  return found;
}
const control = (view: HTMLElement, label: string): HTMLElement => field(view, label).querySelector<HTMLElement>('input, textarea') as HTMLElement;
const line = (view: HTMLElement): HTMLElement => view.querySelector('.mistake-line') as HTMLElement;

async function three(): Promise<HTMLElement> {
  const { form } = buildForm('Lunch order', [{ label: 'Name', required: true }, { label: 'Email', type: 'email', required: true }, { label: 'Main dish', type: 'radio', required: true, options: ['Soup', 'Salad'] }, { label: 'Notes', type: 'longText' }]);
  return mount(<FormPage form={form} onSubmit={vi.fn(() => ({ ok: true as const }))} />);
}

describe('T-MSG-001: a count of mistakes and a way to the first (F-MSG-01)', () => {
  it('the line has its place from the start, is empty, and stands above the buttons', async () => {
    const view = await three();
    const mistakes = line(view);
    expect(mistakes).not.toBeNull();
    expect(text(mistakes)).toBe('');
    expect(mistakes.getAttribute('aria-live')).toBe('polite');
    const actions = view.querySelector('.actions') as HTMLElement;
    expect(mistakes.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(queryButton(view, 'Go to the first one')).toBeUndefined();
    expect(view.querySelector('form')?.classList.contains('attempted')).toBe(false);
  });

  it('Send with 3 wrong answers says "3 answers need checking" above the button, with a way to the first one', async () => {
    const view = await three();
    await click(getButton(view, 'Send'));
    expect(text(line(view))).toContain('3 answers need checking');
    expect(line(view).contains(getButton(view, 'Go to the first one'))).toBe(true);
    expect(view.querySelector('form')?.classList.contains('attempted')).toBe(true);
  });

  it('the sentence for a screen reader that was there stays', async () => {
    const view = await three();
    await click(getButton(view, 'Send'));
    expect(view.querySelector('[role="alert"].sr-only')?.textContent).toBe('Please check 3 answers before sending.');
  });

  it('one mistake is "1 answer needs checking"', async () => {
    const view = await three();
    await typeInto(control(view, 'Name'), 'Sam');
    await typeInto(control(view, 'Email'), 'sam@example.com');
    await click(getButton(view, 'Send'));
    expect(text(line(view))).toContain('1 answer needs checking');
    expect(view.querySelector('[role="alert"].sr-only')?.textContent).toBe('Please check 1 answer before sending.');
  });

  it('"Go to the first one" moves the focus to the first mistake, and after a fix to the next', async () => {
    const view = await three();
    await click(getButton(view, 'Send'));
    await click(getButton(view, 'Go to the first one'));
    expect(document.activeElement).toBe(control(view, 'Name'));
    await typeInto(control(view, 'Name'), 'Sam');
    await click(getButton(view, 'Go to the first one'));
    expect(document.activeElement).toBe(control(view, 'Email'));
  });

  it('the visible line is not a second mistake: no box repeats the questions', async () => {
    const view = await three();
    await click(getButton(view, 'Send'));
    expect(view.querySelector('.problem')).toBeNull();
    expect(view.querySelectorAll('.error')).toHaveLength(3);
  });
});

describe('T-MSG-002: a mistake goes when its answer is right (F-MSG-02)', () => {
  it('the count goes down with each fix, and the line empties when all are right', async () => {
    const view = await three();
    await click(getButton(view, 'Send'));
    await typeInto(control(view, 'Name'), 'Sam');
    expect(text(line(view))).toContain('2 answers need checking');
    await typeInto(control(view, 'Email'), 'sam@example.com');
    expect(text(line(view))).toContain('1 answer needs checking');
    const soup = [...field(view, 'Main dish').querySelectorAll('label')].find((l) => text(l) === 'Soup')?.querySelector('input') as HTMLElement;
    await click(soup);
    expect(text(line(view))).toBe('');
    expect(queryButton(view, 'Go to the first one')).toBeUndefined();
    expect(view.querySelector('[role="alert"].sr-only')).toBeNull();
    expect(view.querySelectorAll('.error')).toHaveLength(0);
  });

  it('nothing that was typed is lost when a mistake goes or comes', async () => {
    const view = await three();
    await typeInto(control(view, 'Email'), 'nope');
    await typeInto(control(view, 'Notes'), 'A long note');
    await click(getButton(view, 'Send'));
    expect((control(view, 'Email') as HTMLInputElement).value).toBe('nope');
    await typeInto(control(view, 'Email'), 'sam@example.com');
    expect((control(view, 'Email') as HTMLInputElement).value).toBe('sam@example.com');
    expect((control(view, 'Notes') as HTMLTextAreaElement).value).toBe('A long note');
  });

  it('a mistake that comes back when the answer is wrong again is counted again', async () => {
    const view = await three();
    await typeInto(control(view, 'Name'), 'Sam');
    await click(getButton(view, 'Send'));
    expect(text(line(view))).toContain('2 answers need checking');
    await typeInto(control(view, 'Name'), '');
    expect(text(line(view))).toContain('3 answers need checking');
  });
});
