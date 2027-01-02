// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REVIEW_STEP_ID, type Form } from '@portable-forms/core';
import { FormPage, type FormPageProps } from '../formpage';
import { cleanup, click, getButton, mount, queryButton, text, type as typeInto } from '../testing/dom';
import { wizardOf, type WizardPageSpec } from '../testing/fixtures';

afterEach(async () => {
  await cleanup();
  document.title = '';
});

const PAGES: WizardPageSpec[] = [
  { title: 'About you', questions: [{ label: 'Your name', required: true }, { label: 'Did you enjoy it?', type: 'radio', options: ['Yes', 'No'] }] },
  { title: 'Details', questions: [{ label: 'Email', type: 'email', required: true }] },
  { title: 'Reasons', when: { label: 'Did you enjoy it?', option: 'No' }, questions: [{ label: 'What went wrong?', required: true }] },
  { title: 'Last words', questions: [{ label: 'Notes', type: 'longText' }] },
];

function field(view: HTMLElement, label: string): HTMLElement {
  const found = [...view.querySelectorAll<HTMLElement>('.field')].find((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);
  if (!found) throw new Error(`No field "${label}"`);
  return found;
}
const hasField = (view: HTMLElement, label: string): boolean => [...view.querySelectorAll('.field')].some((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);
const control = (view: HTMLElement, label: string): HTMLElement => field(view, label).querySelector<HTMLElement>('input, textarea') as HTMLElement;
const errorOf = (view: HTMLElement, label: string): string | undefined => field(view, label).querySelector('.error')?.textContent ?? undefined;
const step = (view: HTMLElement): string => text(view.querySelector('.wizard-step') as Element);
const title = (view: HTMLElement): HTMLElement => view.querySelector('h2.page-title') as HTMLElement;
const line = (view: HTMLElement): string => text(view.querySelector('.mistake-line') as Element);

async function choose(view: HTMLElement, question: string, option: string): Promise<void> {
  const input = [...field(view, question).querySelectorAll('label')].find((l) => text(l) === option)?.querySelector('input');
  if (!input) throw new Error(`No option ${option}`);
  await click(input);
}

async function open(extra: Partial<FormPageProps> = {}, pages: WizardPageSpec[] = PAGES): Promise<{ view: HTMLElement; form: Form; ids: Record<string, string>; onSubmit: ReturnType<typeof vi.fn> }> {
  const built = wizardOf('Event feedback', pages);
  const onSubmit = vi.fn(() => ({ ok: true as const }));
  const view = await mount(<FormPage form={built.form} onSubmit={onSubmit} {...extra} />);
  return { view, form: built.form, ids: built.ids, onSubmit };
}

describe('T-WIZ-002: the open Page and its progress in words (F-WIZ-02)', () => {
  it('only the open Page is drawn, with the step and the title of the Page', async () => {
    const { view } = await open();
    expect(view.querySelector('h1')?.textContent).toBe('Event feedback');
    expect(step(view)).toBe('Step 1 of 4');
    expect(title(view).textContent).toBe('About you');
    expect(hasField(view, 'Your name')).toBe(true);
    expect(hasField(view, 'Email')).toBe(false);
    expect(queryButton(view, 'Next')).toBeDefined();
    expect(queryButton(view, 'Back')).toBeUndefined();
    expect(queryButton(view, 'Send')).toBeUndefined();
  });

  it('a Page that a condition hides is not counted, and the count follows the answer', async () => {
    const { view } = await open();
    expect(step(view)).toBe('Step 1 of 4');
    await choose(view, 'Did you enjoy it?', 'No');
    expect(step(view)).toBe('Step 1 of 5');
    await choose(view, 'Did you enjoy it?', 'Yes');
    expect(step(view)).toBe('Step 1 of 4');
  });

  it('the title of the browser page holds the step, the title of the Page and the form', async () => {
    const { view } = await open();
    await typeInto(control(view, 'Your name'), 'Sam');
    expect(document.title).toBe('Step 1 of 4: About you - Event feedback');
    await click(getButton(view, 'Next'));
    expect(document.title).toBe('Step 2 of 4: Details - Event feedback');
  });

  it('the title of the browser page goes back when the form is left, and a preview never sets it', async () => {
    document.title = 'Before';
    await cleanup();
    const { form } = wizardOf('Event feedback', PAGES);
    await mount(<FormPage form={form} />);
    expect(document.title).toBe('Step 1 of 4: About you - Event feedback');
    await cleanup();
    expect(document.title).toBe('Before');
    await mount(<FormPage form={form} readOnly />);
    expect(document.title).toBe('Before');
  });
});

describe('T-WIZ-001: Next checks and Back never does (F-WIZ-01)', () => {
  it('Next with a required question empty shows the mistake under the field and stays on the Page', async () => {
    const { view, onSubmit } = await open();
    await click(getButton(view, 'Next'));
    expect(errorOf(view, 'Your name')).toBe('Please fill in this field');
    expect(step(view)).toBe('Step 1 of 4');
    expect(line(view)).toContain('1 answer needs checking');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('only the open Page is checked, so a required question on a later Page is not a mistake yet', async () => {
    const { view } = await open();
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    expect(step(view)).toBe('Step 2 of 4');
    expect(view.querySelectorAll('.error')).toHaveLength(0);
    expect(line(view)).toBe('');
  });

  it('a mistake goes as soon as the answer is right, and the typed text stays (F-MSG-02)', async () => {
    const { view } = await open();
    await click(getButton(view, 'Next'));
    expect(errorOf(view, 'Your name')).toBeDefined();
    await typeInto(control(view, 'Your name'), 'Sam');
    expect(errorOf(view, 'Your name')).toBeUndefined();
    expect(line(view)).toBe('');
    expect((control(view, 'Your name') as HTMLInputElement).value).toBe('Sam');
  });

  it('Back checks nothing and loses nothing', async () => {
    const { view } = await open();
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    expect(step(view)).toBe('Step 2 of 4');
    await typeInto(control(view, 'Email'), 'half typed');
    await click(getButton(view, 'Back'));
    expect(step(view)).toBe('Step 1 of 4');
    expect(view.querySelectorAll('.error')).toHaveLength(0);
    expect((control(view, 'Your name') as HTMLInputElement).value).toBe('Sam');
    await click(getButton(view, 'Next'));
    expect((control(view, 'Email') as HTMLInputElement).value).toBe('half typed');
    expect(view.querySelectorAll('.error')).toHaveLength(0);
  });

  it('Back on an empty required Page still goes back', async () => {
    const { view } = await open();
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Back'));
    expect(title(view).textContent).toBe('About you');
  });

  it('Next skips a Page that the answers hide', async () => {
    const { view } = await open();
    await typeInto(control(view, 'Your name'), 'Sam');
    await choose(view, 'Did you enjoy it?', 'Yes');
    await click(getButton(view, 'Next'));
    await typeInto(control(view, 'Email'), 'sam@example.com');
    await click(getButton(view, 'Next'));
    expect(title(view).textContent).toBe('Last words');
    expect(step(view)).toBe('Step 3 of 4');
    await click(getButton(view, 'Back'));
    expect(title(view).textContent).toBe('Details');
  });
});

describe('T-WIZ-003: the focus goes to the title of the Page (F-WIZ-03)', () => {
  it('after Next and after Back', async () => {
    const { view } = await open();
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    expect(document.activeElement).toBe(title(view));
    expect(title(view).getAttribute('tabindex')).toBe('-1');
    await click(getButton(view, 'Back'));
    expect(document.activeElement).toBe(title(view));
    expect(title(view).textContent).toBe('About you');
  });

  it('the focus is not taken when the page opens', async () => {
    const { view } = await open();
    expect(document.activeElement).not.toBe(title(view));
  });
});

describe('T-WIZ-005: choosing never moves on (F-WIZ-05)', () => {
  it('choosing an answer leaves the Page where it is and sends nothing', async () => {
    const { view, onSubmit } = await open();
    await choose(view, 'Did you enjoy it?', 'Yes');
    expect(title(view).textContent).toBe('About you');
    expect(step(view)).toBe('Step 1 of 4');
    await typeInto(control(view, 'Your name'), 'Sam');
    expect(title(view).textContent).toBe('About you');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

describe('T-WIZ-004: one response, at the end (F-WIZ-04)', () => {
  it('Send is only on the last Page, and it sends the answers of every Page once', async () => {
    const { view, onSubmit } = await open();
    await typeInto(control(view, 'Your name'), 'Sam');
    await choose(view, 'Did you enjoy it?', 'Yes');
    await click(getButton(view, 'Next'));
    await typeInto(control(view, 'Email'), 'sam@example.com');
    await click(getButton(view, 'Next'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(queryButton(view, 'Send')).toBeUndefined();
    await typeInto(control(view, 'Notes'), 'Good');
    await click(getButton(view, 'Next'));
    expect(title(view).textContent).toBe('Check your answers');
    expect(queryButton(view, 'Next')).toBeUndefined();
    expect(onSubmit).not.toHaveBeenCalled();
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ your_name: 'Sam', did_you_enjoy_it: 'yes', email: 'sam@example.com', notes: 'Good' });
  });

  it('T-CND-013: what a hidden Page held is not sent, and is not required', async () => {
    const { view, onSubmit } = await open();
    await typeInto(control(view, 'Your name'), 'Sam');
    await choose(view, 'Did you enjoy it?', 'No');
    await click(getButton(view, 'Next'));
    await typeInto(control(view, 'Email'), 'sam@example.com');
    await click(getButton(view, 'Next'));
    expect(title(view).textContent).toBe('Reasons');
    await typeInto(control(view, 'What went wrong?'), 'Too slow');
    await click(getButton(view, 'Back'));
    await click(getButton(view, 'Back'));
    await choose(view, 'Did you enjoy it?', 'Yes');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Next'));
    expect(title(view).textContent).toBe('Last words');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledWith({ your_name: 'Sam', did_you_enjoy_it: 'yes', email: 'sam@example.com' });
  });

  it('a mistake on an earlier Page found at Send opens that Page, with the count of the whole form', async () => {
    const built = wizardOf('Event feedback', PAGES);
    const onSubmit = vi.fn(() => ({ ok: true as const }));
    const view = await mount(<FormPage form={built.form} onSubmit={onSubmit} initialProgress={{ page: REVIEW_STEP_ID, stages: [] }} />);
    expect(title(view).textContent).toBe('Check your answers');
    await click(getButton(view, 'Send'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(title(view).textContent).toBe('About you');
    expect(line(view)).toContain('2 answers need checking');
    expect((document.activeElement as HTMLElement).getAttribute('aria-invalid')).toBe('true');
    await typeInto(control(view, 'Your name'), 'Sam');
    expect(line(view)).toContain('1 answer needs checking');
    await click(getButton(view, 'Go to the first one'));
    expect(title(view).textContent).toBe('Details');
    expect(document.activeElement).toBe(control(view, 'Email'));
  });

  it('Enter in a text box does what Next does', async () => {
    const { view } = await open();
    await typeInto(control(view, 'Your name'), 'Sam');
    const form = view.querySelector('form') as HTMLFormElement;
    await act(async () => {
      form.requestSubmit();
      await Promise.resolve();
    });
    expect(step(view)).toBe('Step 2 of 4');
  });
});

describe('T-STG-001: Stages are saved when completed (F-STG-01)', () => {
  const STAGED: WizardPageSpec[] = [
    { title: 'Name', stage: 'Your details', questions: [{ label: 'Your name', required: true }] },
    { title: 'Phone', stage: 'Your details', questions: [{ label: 'Your phone' }] },
    { title: 'Lunch', stage: 'Your order', questions: [{ label: 'Main dish' }] },
  ];

  it('the Stages are listed, and the open one is marked', async () => {
    const { view } = await open({}, STAGED);
    const items = [...view.querySelectorAll('.stage-list li')];
    expect(items.map((i) => text(i))).toEqual(['Your details', 'Your order']);
    expect(items[0]?.getAttribute('aria-current')).toBe('step');
    expect(items[1]?.getAttribute('aria-current')).toBeNull();
    expect(queryButton(view, 'Your details')).toBeUndefined();
  });

  it('leaving the last Page of a Stage completes it, and the progress is reported with no answers in it', async () => {
    const onProgressChange = vi.fn();
    const { view, ids } = await open({ onProgressChange }, STAGED);
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    expect(onProgressChange).toHaveBeenLastCalledWith({ page: ids['page:Phone'], stages: [] });
    await click(getButton(view, 'Next'));
    expect(onProgressChange).toHaveBeenLastCalledWith({ page: ids['page:Lunch'], stages: [ids['stage:Your details']] });
    expect(JSON.stringify(onProgressChange.mock.calls)).not.toContain('Sam');
  });

  it('a completed Stage can be opened again and changed, and then the person goes on', async () => {
    const onProgressChange = vi.fn();
    const { view, ids } = await open({ onProgressChange }, STAGED);
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Next'));
    expect(text(view.querySelector('.stage-list') as Element)).toContain('Your details');
    await click(getButton(view, 'Your details'));
    expect(title(view).textContent).toBe('Name');
    expect(document.activeElement).toBe(title(view));
    expect((control(view, 'Your name') as HTMLInputElement).value).toBe('Sam');
    await typeInto(control(view, 'Your name'), 'Sam Lee');
    expect(onProgressChange).toHaveBeenLastCalledWith({ page: ids['page:Name'], stages: [ids['stage:Your details']] });
    await click(getButton(view, 'Next'));
    expect(title(view).textContent).toBe('Phone');
  });

  it('a Stage that is not completed and not open is no button', async () => {
    const { view } = await open({}, STAGED);
    expect(queryButton(view, 'Your order')).toBeUndefined();
  });

  it('the open Page and the completed Stages given at the start are used, and the focus stays where it is', async () => {
    const built = wizardOf('Event feedback', STAGED);
    const view = await mount(<FormPage form={built.form} initialProgress={{ page: built.ids['page:Lunch'] ?? '', stages: [built.ids['stage:Your details'] ?? ''] }} />);
    expect(title(view).textContent).toBe('Lunch');
    expect(step(view)).toBe('Step 3 of 4');
    expect(queryButton(view, 'Your details')).toBeDefined();
    expect(document.activeElement).not.toBe(title(view));
  });

  it('a Page that is not in the form is ignored and the first Page opens', async () => {
    const built = wizardOf('Event feedback', STAGED);
    const view = await mount(<FormPage form={built.form} initialProgress={{ page: 'page-gone-0001', stages: ['stage-gone-001'] }} />);
    expect(title(view).textContent).toBe('Name');
  });

  it('the words about where the answers are kept stand on the first Page only', async () => {
    const { view } = await open({ keepNote: 'Your answers are kept in this browser on this device.' }, STAGED);
    expect(text(view)).toContain('Your answers are kept in this browser on this device.');
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    expect(text(view)).not.toContain('Your answers are kept in this browser');
  });
});

describe('T-WIZ-001: a Wizard in a preview (F-EDT-04)', () => {
  it('shows one Page with Next and Back, and says nothing is sent on the last one', async () => {
    const built = wizardOf('Event feedback', PAGES);
    const view = await mount(<FormPage form={built.form} readOnly />);
    expect(step(view)).toBe('Step 1 of 4');
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    await typeInto(control(view, 'Email'), 'sam@example.com');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Next'));
    expect(queryButton(view, 'Send')).toBeUndefined();
    expect(text(view)).toContain('This is a preview. Nothing is sent.');
  });
});
