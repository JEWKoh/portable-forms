// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addQuestion, type Form } from '@portable-forms/core';
import { BackendError, type FormsBackend } from '../backend/types';
import { createBlankForm } from '../forms';
import { cleanup, click, getButton, mount, settle, text, type as typeInto } from '../testing/dom';
import { buildForm, counter, must, survey } from '../testing/fixtures';
import { seeded, wrap } from '../testing/backend';
import { FillPage } from './Fill';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

async function publish(form: Form) {
  const made = await seeded(form);
  const created = await made.backend.getForm(form.id);
  await made.backend.publishForm(form.id, created.revision);
  return made;
}

async function fill(backend: FormsBackend, formId: string, extra: { onFieldRender?: (id: string) => void } = {}) {
  const view = await mount(<FillPage backend={backend} formId={formId} storage={window.localStorage} {...extra} />);
  await settle();
  return view;
}

function field(view: HTMLElement, label: string): HTMLElement {
  const found = [...view.querySelectorAll<HTMLElement>('.field')].find((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);
  if (!found) throw new Error(`No field "${label}". Fields: ${[...view.querySelectorAll('.field')].map((f) => f.querySelector('label, legend')?.textContent).join(' | ')}`);
  return found;
}

const hasField = (view: HTMLElement, label: string): boolean => [...view.querySelectorAll('.field')].some((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);

function control(view: HTMLElement, label: string): HTMLElement {
  const el = field(view, label).querySelector<HTMLElement>('input, textarea, select');
  if (!el) throw new Error('no control');
  return el;
}

async function choose(view: HTMLElement, question: string, option: string): Promise<void> {
  const radio = [...field(view, question).querySelectorAll('label')].find((l) => text(l) === option)?.querySelector('input');
  if (!radio) throw new Error(`No option ${option}`);
  await click(radio);
}

const errorOf = (view: HTMLElement, label: string): string | undefined => field(view, label).querySelector('.error')?.textContent ?? undefined;

describe('fill page: one long page', () => {
  it('T-FIL-001: every question is on one page with its label, help and a required mark, and Send is there', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish', type: 'radio', required: true, options: ['Soup', 'Salad'] }, { label: 'Name' }, { label: 'Notes', type: 'longText' }]);
    const { backend } = await publish(form);
    const view = await fill(backend, form.id);
    expect(view.querySelector('h1')?.textContent).toBe('Lunch order');
    expect([...view.querySelectorAll('.field')]).toHaveLength(3);
    expect(text(field(view, 'Main dish'))).toContain('(required)');
    expect(control(view, 'Notes').tagName).toBe('TEXTAREA');
    expect(getButton(view, 'Send')).toBeTruthy();
  });

  it('T-FIL-001: sending stores one answer with the values by data name, shows thank you, and clears what was kept', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish', type: 'radio', required: true, options: ['Soup', 'Salad'] }, { label: 'Name' }]);
    const { backend, store } = await publish(form);
    const view = await fill(backend, form.id);
    await choose(view, 'Main dish', 'Salad');
    await typeInto(control(view, 'Name'), 'Sam');
    await click(getButton(view, 'Send'));
    await settle();
    expect(text(view)).toContain('Thank you');
    const answers = await store.list('answers', { limit: 10 });
    expect(answers.items).toHaveLength(1);
    const values = (answers.items[0]?.doc as { values: Record<string, string> }).values;
    expect(values['name']).toBe('Sam');
    expect(Object.keys(values).sort()).toEqual(['main_dish', 'name']);
    expect(window.localStorage.length).toBe(0);
  });

  it('T-FIL-001: the page shows option labels and the stored answer holds option values, also for a label that starts with a digit', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Age', type: 'radio', required: true, options: ['18 or over', 'Under 18'] }, { label: 'Topics', type: 'checkboxes', options: ['Front end', 'Back end'] }]);
    const { backend, store } = await publish(form);
    const view = await fill(backend, form.id);
    const shown = [...view.querySelectorAll('.field label')].map((l) => text(l));
    expect(shown).toEqual(expect.arrayContaining(['18 or over', 'Under 18', 'Front end', 'Back end']));
    expect(view.textContent).not.toContain('18_or_over');
    await choose(view, 'Age', '18 or over');
    await choose(view, 'Topics', 'Back end');
    await choose(view, 'Topics', 'Front end');
    await click(getButton(view, 'Send'));
    await settle();
    expect(text(view)).toContain('Thank you');
    const stored = (await store.list('answers', { limit: 10 })).items[0]?.doc as { values: Record<string, unknown> };
    expect(stored.values).toEqual({ age: '18_or_over', topics: ['front_end', 'back_end'] });
  });

  it('F-FIL-05: a closed form says it takes no more answers, an unknown one and a draft say it is not available', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend } = await publish(form);
    const created = await backend.getForm(form.id);
    await backend.closeForm(form.id, created.revision);
    expect(text(await fill(backend, form.id))).toContain('This form takes no more answers.');
    await cleanup();
    expect(text(await fill(backend, 'missing-form-1'))).toContain('This form is not available.');
    await cleanup();
    const draft = buildForm('Draft', [], 'drf').form;
    await backend.createForm(draft);
    const view = await fill(backend, draft.id);
    expect(text(view)).toContain('This form is not available.');
    expect(text(view)).toContain('not published yet');
  });

  it('F-FIL-01: a form with no questions says so', async () => {
    const { backend } = await publish(createBlankForm('Empty one'));
    const list = await backend.listForms();
    const view = await fill(backend, list.items[0]?.id ?? '');
    expect(text(view)).toContain('This form has no questions.');
  });
});

describe('fill page: all mistakes at once', () => {
  async function three() {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish', type: 'radio', required: true, options: ['Soup', 'Salad'] }, { label: 'Name', required: true }, { label: 'Email', type: 'email' }]);
    const { backend, store } = await publish(form);
    const view = await fill(backend, form.id);
    return { view, backend, store };
  }

  it('T-FIL-002: Send shows every mistake under its field, a spoken number, and focus on the first one', async () => {
    const { view, store } = await three();
    await typeInto(control(view, 'Email'), 'not-an-email');
    await click(getButton(view, 'Send'));
    await settle();
    expect(errorOf(view, 'Main dish')).toBe('This field is required.');
    expect(errorOf(view, 'Name')).toBe('This field is required.');
    expect(errorOf(view, 'Email')).toBe('Enter an email address, for example name@example.com.');
    expect(view.querySelector('[role="alert"]')?.textContent).toContain('3');
    const first = field(view, 'Main dish').querySelector('input');
    expect(document.activeElement).toBe(first);
    expect((await store.list('answers', { limit: 10 })).items).toHaveLength(0);
  });

  it('T-FIL-002: each mistake is tied to its control for screen readers', async () => {
    const { view } = await three();
    await click(getButton(view, 'Send'));
    await settle();
    const name = control(view, 'Name');
    expect(name.getAttribute('aria-invalid')).toBe('true');
    const described = (name.getAttribute('aria-describedby') ?? '').split(' ');
    expect(described.map((id) => document.getElementById(id)?.textContent)).toContain('This field is required.');
    const group = field(view, 'Main dish').querySelector('fieldset');
    expect(group?.getAttribute('aria-describedby')).toBeTruthy();
  });

  it('T-FIL-002: a mistake goes when its value is valid, and the others stay', async () => {
    const { view } = await three();
    await typeInto(control(view, 'Email'), 'nope');
    await click(getButton(view, 'Send'));
    await settle();
    await typeInto(control(view, 'Email'), 'sam@example.com');
    expect(errorOf(view, 'Email')).toBeUndefined();
    expect(errorOf(view, 'Name')).toBe('This field is required.');
    expect(errorOf(view, 'Main dish')).toBe('This field is required.');
    expect(view.querySelector('[role="alert"].sr-only')?.textContent).toBe('Please check 2 answers before sending.');
    // No box repeats the questions: a mistake stands under its own field only.
    expect(view.querySelector('.problem')).toBeNull();
    await typeInto(control(view, 'Name'), 'Sam');
    expect(errorOf(view, 'Name')).toBeUndefined();
  });

  it('T-FIL-002: nothing shows before Send, so a person is not scolded while typing the first time', async () => {
    const { view } = await three();
    await typeInto(control(view, 'Email'), 'not');
    expect(view.querySelectorAll('.error')).toHaveLength(0);
  });
});

describe('fill page: conditions', () => {
  async function surveyPage() {
    const built = survey();
    const { backend, store } = await publish(built.form);
    const view = await fill(backend, built.form.id);
    return { view, backend, store, built };
  }

  it('T-CND-002: a hidden question is not on the page, and a chain follows its first link', async () => {
    const { view } = await surveyPage();
    expect(hasField(view, 'What went wrong?')).toBe(false);
    expect(hasField(view, 'Tell us more')).toBe(false);
    await choose(view, 'Did you enjoy it?', 'No');
    expect(hasField(view, 'What went wrong?')).toBe(true);
    expect(hasField(view, 'Tell us more')).toBe(false);
    await typeInto(control(view, 'What went wrong?'), 'Too slow');
    expect(hasField(view, 'Tell us more')).toBe(true);
    await choose(view, 'Did you enjoy it?', 'Yes');
    expect(hasField(view, 'What went wrong?')).toBe(false);
    expect(hasField(view, 'Tell us more')).toBe(false);
  });

  it('T-CND-005: text typed in a question that was hidden is back when it is shown again', async () => {
    const { view } = await surveyPage();
    await choose(view, 'Did you enjoy it?', 'No');
    await typeInto(control(view, 'What went wrong?'), 'Too slow');
    await choose(view, 'Did you enjoy it?', 'Yes');
    await choose(view, 'Did you enjoy it?', 'No');
    expect((control(view, 'What went wrong?') as HTMLInputElement).value).toBe('Too slow');
  });

  it('T-CND-005: the text of a hidden question is not sent and not stored', async () => {
    const { view, store } = await surveyPage();
    await choose(view, 'Did you enjoy it?', 'No');
    await typeInto(control(view, 'What went wrong?'), 'Too slow');
    await choose(view, 'Did you enjoy it?', 'Yes');
    await click(getButton(view, 'Send'));
    await settle();
    expect(text(view)).toContain('Thank you');
    const stored = (await store.list('answers', { limit: 5 })).items[0]?.doc as { values: Record<string, unknown> };
    expect(Object.keys(stored.values)).toEqual(['did_you_enjoy_it']);
  });

  it('T-CND-003: a hidden required question gives no mistake', async () => {
    const { view } = await surveyPage();
    await choose(view, 'Did you enjoy it?', 'Yes');
    await click(getButton(view, 'Send'));
    await settle();
    expect(text(view)).toContain('Thank you');
  });
});

describe('fill page: nothing typed is lost', () => {
  it('T-FIL-003: what was typed is back after a reload, including the choice', async () => {
    vi.useFakeTimers();
    const { form } = buildForm('Lunch order', [{ label: 'Main dish', type: 'radio', options: ['Soup', 'Salad'] }, { label: 'Name' }]);
    const { backend } = await publish(form);
    const first = await fill(backend, form.id);
    await typeInto(control(first, 'Name'), 'Sam');
    await choose(first, 'Main dish', 'Salad');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    await cleanup();
    const second = await fill(backend, form.id);
    expect((control(second, 'Name') as HTMLInputElement).value).toBe('Sam');
    expect((field(second, 'Main dish').querySelectorAll('input')[1] as HTMLInputElement).checked).toBe(true);
  });

  it('T-FIL-003: the draft is saved a little after the last key, not on every key', async () => {
    vi.useFakeTimers();
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend } = await publish(form);
    const view = await fill(backend, form.id);
    const set = vi.spyOn(Storage.prototype, 'setItem');
    await typeInto(control(view, 'Name'), 'S');
    await typeInto(control(view, 'Name'), 'Sa');
    await typeInto(control(view, 'Name'), 'Sam');
    expect(set).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });
    expect(set).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });
    expect(set).toHaveBeenCalledTimes(1);
    set.mockRestore();
  });

  it('T-FIL-004: a lost connection keeps every value, says the answer was not sent, and the second try stores exactly one answer with the same id', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name', required: true }]);
    const { backend, store } = await publish(form);
    let online = false;
    const ids: string[] = [];
    const flaky = wrap(backend, {
      sendAnswer: (formId, input) => {
        ids.push(input.id);
        return online ? backend.sendAnswer(formId, input) : Promise.reject(new BackendError('E_NETWORK', 'The server did not answer.'));
      },
    });
    const view = await fill(flaky, form.id);
    await typeInto(control(view, 'Name'), 'Sam');
    await click(getButton(view, 'Send'));
    await settle();
    expect(text(view)).toContain('Your answer was not sent.');
    expect((control(view, 'Name') as HTMLInputElement).value).toBe('Sam');
    online = true;
    await click(getButton(view, 'Send'));
    await settle();
    expect(text(view)).toContain('Thank you');
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
    expect((await store.list('answers', { limit: 10 })).items).toHaveLength(1);
  });

  it('T-FIL-004: a reload between a send that reached the server and its acknowledgement keeps the answer id, so one answer is stored', async () => {
    vi.useFakeTimers();
    const { form } = buildForm('Lunch order', [{ label: 'Name', required: true }]);
    const { backend, store } = await publish(form);
    let lost = true;
    const ids: string[] = [];
    const flaky = wrap(backend, {
      sendAnswer: async (formId, input) => {
        ids.push(input.id);
        const stored = await backend.sendAnswer(formId, input);
        if (lost) throw new BackendError('E_NETWORK', 'The server did not answer.');
        return stored;
      },
    });
    const first = await fill(flaky, form.id);
    await typeInto(control(first, 'Name'), 'Sam');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    await click(getButton(first, 'Send'));
    await settle();
    expect(text(first)).toContain('Your answer was not sent.');
    await cleanup();
    lost = false;
    const second = await fill(flaky, form.id);
    expect((control(second, 'Name') as HTMLInputElement).value).toBe('Sam');
    await click(getButton(second, 'Send'));
    await settle();
    expect(text(second)).toContain('Thank you');
    expect(ids).toHaveLength(2);
    expect(ids[0]).toBe(ids[1]);
    expect((await store.list('answers', { limit: 10 })).items).toHaveLength(1);
    expect(window.localStorage.length).toBe(0);
  });

  it('T-FIL-004: other values after a reload get a new answer id', async () => {
    vi.useFakeTimers();
    const { form } = buildForm('Lunch order', [{ label: 'Name', required: true }]);
    const { backend } = await publish(form);
    const ids: string[] = [];
    const lost = wrap(backend, {
      sendAnswer: (_formId, input) => {
        ids.push(input.id);
        return Promise.reject(new BackendError('E_NETWORK', 'The server did not answer.'));
      },
    });
    const first = await fill(lost, form.id);
    await typeInto(control(first, 'Name'), 'Sam');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(400);
    });
    await click(getButton(first, 'Send'));
    await settle();
    await cleanup();
    const second = await fill(lost, form.id);
    await typeInto(control(second, 'Name'), 'Samuel');
    await click(getButton(second, 'Send'));
    await settle();
    expect(ids).toHaveLength(2);
    expect(ids[0]).not.toBe(ids[1]);
  });

  it('T-FIL-004: Send is off while an answer is on its way, so a double click sends once', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend } = await publish(form);
    let release: () => void = () => undefined;
    const calls: string[] = [];
    const slow = wrap(backend, {
      sendAnswer: (formId, input) => {
        calls.push(input.id);
        return new Promise((resolve) => {
          release = () => resolve(backend.sendAnswer(formId, input));
        });
      },
    });
    const view = await fill(slow, form.id);
    await click(getButton(view, 'Send'));
    expect(text(view)).toContain('Sending...');
    await click(getButton(view, 'Sending...'));
    expect(calls).toHaveLength(1);
    await act(async () => {
      release();
      await Promise.resolve();
    });
    await settle();
    expect(text(view)).toContain('Thank you');
  });

  it('T-FIL-003: after sending, the link opens a page with empty questions', async () => {
    vi.useFakeTimers();
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend } = await publish(form);
    const first = await fill(backend, form.id);
    await typeInto(control(first, 'Name'), 'Sam');
    await click(getButton(first, 'Send'));
    await settle();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000);
    });
    await cleanup();
    const again = await fill(backend, form.id);
    expect((control(again, 'Name') as HTMLInputElement).value).toBe('');
  });

  it('F-FIL-05: a form closed while the page was open says so when sending', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend } = await publish(form);
    const view = await fill(backend, form.id);
    const created = await backend.getForm(form.id);
    await backend.closeForm(form.id, created.revision);
    await click(getButton(view, 'Send'));
    await settle();
    expect(text(view)).toContain('This form takes no more answers.');
  });
});

describe('fill page: only the changed field is drawn again', () => {
  it('T-PERF-001: with 100 questions a key press renders the one field and no other', async () => {
    const next = counter('big');
    let form = createBlankForm('Big', next);
    for (let i = 0; i < 100; i++) form = must(addQuestion(form, { type: 'shortText', label: `Question ${i + 1}` }, next)).form;
    const { backend } = await publish(form);
    const renders = new Map<string, number>();
    const view = await fill(backend, form.id, { onFieldRender: (id) => renders.set(id, (renders.get(id) ?? 0) + 1) });
    expect(renders.size).toBe(100);
    renders.clear();
    const input = control(view, 'Question 42') as HTMLInputElement;
    await typeInto(input, 'a');
    await typeInto(input, 'ab');
    await typeInto(input, 'abc');
    expect([...renders.keys()]).toHaveLength(1);
    expect([...renders.values()]).toEqual([3]);
    expect(input.value).toBe('abc');
  });
});
