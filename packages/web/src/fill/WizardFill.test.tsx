// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Form } from '@portable-forms/core';
import type { FormsBackend } from '../backend/types';
import { seeded } from '../testing/backend';
import { cleanup, click, getButton, mount, queryButton, settle, text, type as typeInto } from '../testing/dom';
import { buildForm, wizardOf, type WizardPageSpec } from '../testing/fixtures';
import { FillPage } from '../screens/Fill';
import { progressKey } from './progress';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  document.title = '';
});

const STAGED: WizardPageSpec[] = [
  { title: 'Name', stage: 'Your details', questions: [{ label: 'Your name', required: true }] },
  { title: 'Phone', stage: 'Your details', questions: [{ label: 'Your phone' }] },
  { title: 'Lunch', stage: 'Your order', questions: [{ label: 'Main dish', type: 'radio', required: true, options: ['Soup', 'Salad'] }] },
];

async function publish(form: Form) {
  const made = await seeded(form);
  const created = await made.backend.getForm(form.id);
  await made.backend.publishForm(form.id, created.revision);
  return made;
}

async function fill(backend: FormsBackend, formId: string, storage: Storage = window.localStorage): Promise<HTMLElement> {
  const view = await mount(<FillPage backend={backend} formId={formId} storage={storage} />);
  await settle();
  return view;
}

function field(view: HTMLElement, label: string): HTMLElement {
  const found = [...view.querySelectorAll<HTMLElement>('.field')].find((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);
  if (!found) throw new Error(`No field "${label}"`);
  return found;
}
const control = (view: HTMLElement, label: string): HTMLElement => field(view, label).querySelector<HTMLElement>('input, textarea') as HTMLElement;
const step = (view: HTMLElement): string => text(view.querySelector('.wizard-step') as Element);
const title = (view: HTMLElement): string => view.querySelector('h2.page-title')?.textContent ?? '';

async function choose(view: HTMLElement, question: string, option: string): Promise<void> {
  const input = [...field(view, question).querySelectorAll('label')].find((l) => text(l) === option)?.querySelector('input');
  if (!input) throw new Error(`No option ${option}`);
  await click(input);
}

async function later(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('T-WIZ-004: a Wizard is sent once at the end (F-WIZ-04)', () => {
  it('the answers of every Page are one response, and the form says thank you', async () => {
    const built = wizardOf('Lunch order', STAGED);
    const { backend, store } = await publish(built.form);
    const view = await fill(backend, built.form.id);
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    await typeInto(control(view, 'Your phone'), '91234567');
    await click(getButton(view, 'Next'));
    expect((await store.list('answers', { limit: 10 })).items).toHaveLength(0);
    await choose(view, 'Main dish', 'Soup');
    expect((await store.list('answers', { limit: 10 })).items).toHaveLength(0);
    await click(getButton(view, 'Next'));
    expect((await store.list('answers', { limit: 10 })).items).toHaveLength(0);
    await click(getButton(view, 'Send'));
    await settle();
    expect(text(view)).toContain('Thank you');
    const answers = (await store.list('answers', { limit: 10 })).items;
    expect(answers).toHaveLength(1);
    expect((answers[0]?.doc as { values: unknown }).values).toEqual({ your_name: 'Sam', your_phone: '91234567', main_dish: 'soup' });
  });

  it('a mistake on the last Page stops the send, and nothing is stored', async () => {
    const built = wizardOf('Lunch order', STAGED);
    const { backend, store } = await publish(built.form);
    const view = await fill(backend, built.form.id);
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Next'));
    await settle();
    expect(field(view, 'Main dish').querySelector('.error')?.textContent).toBe('Please fill in this field');
    expect((await store.list('answers', { limit: 10 })).items).toHaveLength(0);
  });
});

describe('T-STG-001: a completed Stage is saved on this device (F-STG-01)', () => {
  it('after a reload the person continues at the same Page, with what was typed', async () => {
    vi.useFakeTimers();
    const built = wizardOf('Lunch order', STAGED);
    const { backend } = await publish(built.form);
    const first = await fill(backend, built.form.id);
    await typeInto(control(first, 'Your name'), 'Sam');
    await click(getButton(first, 'Next'));
    await click(getButton(first, 'Next'));
    expect(title(first)).toBe('Lunch');
    await later(400);
    await cleanup();

    const second = await fill(backend, built.form.id);
    expect(title(second)).toBe('Lunch');
    expect(step(second)).toBe('Step 3 of 4');
    expect(queryButton(second, 'Your details')).toBeDefined();
    await click(getButton(second, 'Your details'));
    expect((control(second, 'Your name') as HTMLInputElement).value).toBe('Sam');
  });

  it('the progress holds the open Page and the completed Stages, and no answers', async () => {
    vi.useFakeTimers();
    const built = wizardOf('Lunch order', STAGED);
    const { backend } = await publish(built.form);
    const view = await fill(backend, built.form.id);
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Next'));
    const raw = window.localStorage.getItem(progressKey(built.form.id, 1)) ?? '';
    expect(JSON.parse(raw)).toEqual({ page: built.ids['page:Lunch'], stages: [built.ids['stage:Your details']] });
    expect(raw).not.toContain('Sam');
  });

  it('the progress is removed when the form is sent', async () => {
    const built = wizardOf('Lunch order', STAGED);
    const { backend } = await publish(built.form);
    const view = await fill(backend, built.form.id);
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Next'));
    expect(window.localStorage.getItem(progressKey(built.form.id, 1))).not.toBeNull();
    await choose(view, 'Main dish', 'Salad');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Send'));
    await settle();
    expect(window.localStorage.getItem(progressKey(built.form.id, 1))).toBeNull();
    expect(text(view)).toContain('Thank you');
  });

  it('a progress that names a Page the form does not have opens the first Page', async () => {
    const built = wizardOf('Lunch order', STAGED);
    const { backend } = await publish(built.form);
    window.localStorage.setItem(progressKey(built.form.id, 1), JSON.stringify({ page: 'page-gone-0001', stages: ['stage-gone-001'] }));
    const view = await fill(backend, built.form.id);
    expect(title(view)).toBe('Name');
    expect(step(view)).toBe('Step 1 of 4');
  });

  it('the first Page says where the answers are kept and until when', async () => {
    const built = wizardOf('Lunch order', STAGED);
    const { backend } = await publish(built.form);
    const view = await fill(backend, built.form.id);
    expect(text(view)).toContain('Your answers are kept in this browser on this device. They stay until you send the form or clear your browser data.');
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    expect(text(view)).not.toContain('kept in this browser');
  });

  it('without a storage the Wizard works and the page says the answers are not kept', async () => {
    const built = wizardOf('Lunch order', STAGED);
    const { backend } = await publish(built.form);
    const blocked = {
      getItem: () => null,
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => undefined,
    } as unknown as Storage;
    const view = await fill(backend, built.form.id, blocked);
    expect(text(view)).toContain('Your answers are not kept if you close this page.');
    expect(text(view)).not.toContain('They stay until you send the form');
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Phone');
  });

  it('a form that is not a Wizard has no progress and no such words', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend } = await publish(form);
    const view = await fill(backend, form.id);
    expect(text(view)).not.toContain('kept in this browser');
    await typeInto(control(view, 'Name'), 'Sam');
    await click(getButton(view, 'Send'));
    await settle();
    expect(window.localStorage.getItem(progressKey(form.id, 1))).toBeNull();
  });
});
