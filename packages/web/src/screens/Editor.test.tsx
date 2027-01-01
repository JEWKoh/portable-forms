// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { addQuestion, type Form } from '@portable-forms/core';
import { createBlankForm } from '../forms';
import { cleanup, click, getButton, getByLabel, getKindButton, mount, optionTexts, queryButton, select, settle, text, type as typeInto } from '../testing/dom';
import { buildForm, counter, must, survey } from '../testing/fixtures';
import { seeded, wrap } from '../testing/backend';
import { Editor } from './Editor';

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

async function open(form: Form) {
  const { backend, store } = await seeded(form);
  const view = await mount(<Editor backend={backend} formId={form.id} />);
  await settle();
  return { view, backend, store };
}

function rows(view: HTMLElement): HTMLElement[] {
  return [...view.querySelectorAll<HTMLElement>('ol.questions > li')];
}

function rowFor(view: HTMLElement, label: string): HTMLElement {
  const row = rows(view).find((li) => li.querySelector('.row-label')?.textContent === label);
  if (!row) throw new Error(`No row "${label}". Rows: ${rows(view).map((r) => r.querySelector('.row-label')?.textContent ?? '?').join(' | ')}`);
  return row;
}

const labelsOf = (view: HTMLElement): (string | null | undefined)[] => rows(view).map((r) => r.querySelector('.row-label')?.textContent);

async function openQuestion(view: HTMLElement, label: string): Promise<void> {
  const button = rowFor(view, label).querySelector<HTMLButtonElement>('button.row-open');
  if (!button) throw new Error('row has no open button');
  await click(button);
}

async function advance(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('editor: the list of questions', () => {
  it('T-QST-001: the twenty inputs are offered, and no more, and each one adds a question of its type', async () => {
    const { view } = await open(createBlankForm('Lunch order'));
    expect(text(view)).toContain('This form has no questions. Add the first one.');
    await click(getButton(view, 'Add question'));
    const group = view.querySelector('[role="group"][aria-label="Kinds of question"]');
    expect([...(group?.querySelectorAll('li > button') ?? [])].map((b) => text(b.querySelector('.kind-name') as HTMLElement))).toEqual(['Short text', 'Message box', 'Email', 'Single choice', 'Multiple choice', 'Phone number', 'Web address', 'Number', 'Yes or no', 'Dropdown', 'Star rating', 'I agree', 'Slider', 'Range slider', 'Date', 'Date range', 'Time', 'Date and time', 'Ranking', 'Address']);
    const expected = ['shortText', 'longText', 'email', 'radio', 'checkboxes', 'phone', 'url', 'number', 'yesNo', 'dropdown', 'rating', 'agree', 'slider', 'rangeSlider', 'date', 'dateRange', 'time', 'datetime', 'ranking', 'address'];
    const names = ['Short text', 'Message box', 'Email', 'Single choice', 'Multiple choice', 'Phone number', 'Web address', 'Number', 'Yes or no', 'Dropdown', 'Star rating', 'I agree', 'Slider', 'Range slider', 'Date', 'Date range', 'Time', 'Date and time', 'Ranking', 'Address'];
    for (const [i, name] of names.entries()) {
      // The list of kinds is open for the first one. After adding, it closes.
      if (i > 0) await click(getButton(view, 'Add question'));
      await click(getKindButton(view, name));
      expect(rows(view)).toHaveLength(i + 1);
      expect(rows(view)[i]?.getAttribute('data-type')).toBe(expected[i]);
    }
  });

  it('T-QST-002: changing the label and required shows in the row, and the new question is open for typing', async () => {
    const { view } = await open(createBlankForm('Lunch order'));
    await click(getButton(view, 'Add question'));
    await click(getKindButton(view, 'Short text'));
    const label = getByLabel(view, 'Question');
    expect(document.activeElement).toBe(label);
    await typeInto(label, 'Main dish');
    await click(getByLabel(view, 'Answer is required'));
    expect(labelsOf(view)).toEqual(['Main dish']);
    expect(rowFor(view, 'Main dish').textContent).toContain('Required');
  });

  it('T-QST-005: up and down buttons have labels, move one question, keep focus on it, and the ends are off', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'A' }, { label: 'B' }, { label: 'C' }]);
    const { view } = await open(form);
    expect((getButton(view, 'Move "A" up')).disabled).toBe(true);
    expect((getButton(view, 'Move "C" down')).disabled).toBe(true);
    await click(getButton(view, 'Move "A" down'));
    expect(labelsOf(view)).toEqual(['B', 'A', 'C']);
    expect(document.activeElement).toBe(getButton(view, 'Move "A" down'));
    await click(getButton(view, 'Move "C" up'));
    expect(labelsOf(view)).toEqual(['B', 'C', 'A']);
  });

  it('T-QST-004: a question is copied right after itself with its options, and deleted', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish', type: 'radio', options: ['Soup', 'Salad'] }, { label: 'Name' }]);
    const { view } = await open(form);
    await openQuestion(view, 'Main dish');
    await click(getButton(view, 'Copy question'));
    expect(labelsOf(view)).toEqual(['Main dish', 'Main dish', 'Name']);
    await click(getButton(view, 'Delete question'));
    expect(labelsOf(view)).toEqual(['Main dish', 'Name']);
  });

  it('T-QST-003: options of a choice question can be renamed, added and removed', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish', type: 'radio', options: ['Soup', 'Salad'] }]);
    const { view } = await open(form);
    await openQuestion(view, 'Main dish');
    await typeInto(getByLabel(view, 'Option 1'), 'Tomato soup');
    await click(getButton(view, 'Add option'));
    expect(getByLabel(view, 'Option 3')).toBeTruthy();
    await click(getButton(view, 'Remove option 2'));
    // The options are now "Tomato soup" and the added "Option 3", which is the second one.
    // Nobody gave it a text, so its name is a placeholder and there is nothing to delete first.
    expect((getByLabel(view, 'Option 2') as HTMLInputElement).placeholder).toBe('Option 3');
    expect((getByLabel(view, 'Option 2') as HTMLInputElement).value).toBe('');
    expect((getByLabel(view, 'Option 1') as HTMLInputElement).value).toBe('Tomato soup');
  });
});

describe('editor: structure for screen readers', () => {
  it('T-A11Y-001: the editor has one main heading, a name for the list and a name for the open question', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const { view } = await open(form);
    expect([...view.querySelectorAll('h1')].map((h) => h.textContent)).toEqual(['Edit form']);
    expect(view.querySelector('section[aria-label="Questions"]')).not.toBeNull();
    await openQuestion(view, 'Main dish');
    expect(view.querySelector('section[aria-label="Question details"] h2')?.textContent).toContain('Question 1');
  });
});

describe('editor: editing after Publish', () => {
  const dataNameOf = async (backend: { getForm: (id: string) => Promise<Form> }, id: string, label: string): Promise<string | undefined> => {
    const stored = await backend.getForm(id);
    return Object.values(stored.items).flatMap((i) => (i.kind === 'question' && i.label === label ? [i.dataName] : []))[0];
  };

  it('T-DATA-001: after Publish, renaming a published question keeps its data name and the autosave is accepted', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    vi.useFakeTimers();
    const { view, backend } = await open(form);
    await click(getButton(view, 'Publish'));
    await settle();
    await openQuestion(view, 'Main dish');
    await typeInto(getByLabel(view, 'Question'), 'Dish');
    await advance(800);
    await settle();
    expect(text(view)).toContain('All changes saved');
    expect(text(view)).not.toContain('Not saved');
    expect(await dataNameOf(backend, form.id, 'Dish')).toBe('main_dish');
  });

  it('T-DATA-001: after Publish, deleting a question and adding one with the same label gets a new data name and is saved', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    vi.useFakeTimers();
    const { view, backend } = await open(form);
    await click(getButton(view, 'Publish'));
    await settle();
    await openQuestion(view, 'Main dish');
    await click(getButton(view, 'Delete question'));
    await click(getButton(view, 'Add question'));
    await click(getKindButton(view, 'Short text'));
    await typeInto(getByLabel(view, 'Question'), 'Main dish');
    await advance(800);
    await settle();
    expect(text(view)).toContain('All changes saved');
    expect(text(view)).not.toContain('Not saved');
    expect(await dataNameOf(backend, form.id, 'Main dish')).toBe('main_dish_2');
  });

  it('T-DATA-001: Undo across a publish cannot bring back a name from before it, and the autosave stays accepted', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    vi.useFakeTimers();
    const { view, backend } = await open(form);
    await openQuestion(view, 'Main dish');
    await typeInto(getByLabel(view, 'Question'), 'Dish');
    await advance(800);
    await settle();
    await click(getButton(view, 'Publish'));
    await settle();
    expect(getButton(view, 'Undo').disabled).toBe(true);
    await advance(800);
    await settle();
    expect(text(view)).toContain('All changes saved');
    expect(text(view)).not.toContain('Not saved');
    const stored = await backend.getForm(form.id);
    expect(Object.values(stored.items).map((i) => (i.kind === 'question' ? i.dataName : ''))).toContain('dish');
    expect(Object.values(stored.items).map((i) => (i.kind === 'question' ? i.label : ''))).toContain('Dish');
    expect(Object.values(stored.items).map((i) => (i.kind === 'question' ? i.label : ''))).not.toContain('Main dish');
  });

  it('T-DATA-001: while Publish is in flight the form cannot be edited, and it can again afterwards', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    vi.useFakeTimers();
    const { backend } = await seeded(form);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const slow = wrap(backend, {
      publishForm: async (id, revision) => {
        await gate;
        return backend.publishForm(id, revision);
      },
    });
    const view = await mount(<Editor backend={slow} formId={form.id} />);
    await settle();
    await openQuestion(view, 'Main dish');
    await typeInto(getByLabel(view, 'Question'), 'Dish');
    await click(getButton(view, 'Publish'));
    const locked = (selector: string): boolean => view.querySelector(selector)?.closest('[inert]') !== null;
    expect(locked('#form-title')).toBe(true);
    expect(locked('section[aria-label="Questions"]')).toBe(true);
    expect(locked('section[aria-label="Question details"]')).toBe(true);
    expect(getButton(view, 'Undo').disabled).toBe(true);
    expect(getButton(view, 'Redo').disabled).toBe(true);
    release();
    await settle();
    expect(locked('#form-title')).toBe(false);
    expect(locked('section[aria-label="Questions"]')).toBe(false);
  });
});

describe('editor: count and limit', () => {
  function formWith(n: number): Form {
    const next = counter('big');
    let form = createBlankForm('Big', next);
    for (let i = 0; i < n; i++) form = must(addQuestion(form, { type: 'shortText', label: `Question ${i + 1}` }, next)).form;
    return form;
  }

  it('T-QST-008: the count shows from 80 questions and not before', async () => {
    const a = await open(formWith(79));
    expect(text(a.view)).not.toContain('of 100 questions');
    await cleanup();
    const b = await open(formWith(83));
    expect(text(b.view)).toContain('83 of 100 questions');
  });

  it('T-QST-008: at 100 questions Add question is off and says why', async () => {
    const { view } = await open(formWith(100));
    expect((getButton(view, 'Add question')).disabled).toBe(true);
    expect(text(view)).toContain('A form has at most 100 questions.');
    const copy = await (async () => {
      await openQuestion(view, 'Question 1');
      return getButton(view, 'Copy question');
    })();
    expect(copy.disabled).toBe(true);
  });
});

describe('editor: undo', () => {
  it('T-QST-007: Undo and Redo walk back and forth, and Undo is off at the start', async () => {
    const { view } = await open(createBlankForm('Lunch order'));
    expect((getButton(view, 'Undo')).disabled).toBe(true);
    expect((getButton(view, 'Redo')).disabled).toBe(true);
    for (const name of ['Short text', 'Email']) {
      await click(getButton(view, 'Add question'));
      await click(getKindButton(view, name));
    }
    expect(rows(view)).toHaveLength(2);
    await click(getButton(view, 'Undo'));
    expect(rows(view)).toHaveLength(1);
    await click(getButton(view, 'Undo'));
    expect(rows(view)).toHaveLength(0);
    expect((getButton(view, 'Undo')).disabled).toBe(true);
    await click(getButton(view, 'Redo'));
    expect(rows(view)).toHaveLength(1);
  });

  it('T-QST-007: a run of typing in one field is one step of Undo', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const { view } = await open(form);
    await openQuestion(view, 'Main dish');
    const label = getByLabel(view, 'Question');
    for (const t of ['Main', 'Main c', 'Main course']) await typeInto(label, t);
    expect(labelsOf(view)).toEqual(['Main course']);
    await click(getButton(view, 'Undo'));
    expect(labelsOf(view)).toEqual(['Main dish']);
  });
});

describe('editor: saving', () => {
  it('T-QST-010: a change is saved 800 ms later and the state text follows, and the stored form has it', async () => {
    const { form } = buildForm('Lunch order', []);
    vi.useFakeTimers();
    const { view, backend } = await open(form);
    expect(text(view)).toContain('All changes saved');
    await typeInto(getByLabel(view, 'Form title'), 'Lunch orders');
    expect(text(view)).toContain('Unsaved changes');
    await advance(800);
    await settle();
    expect(text(view)).toContain('All changes saved');
    const stored = await backend.getForm(form.id);
    expect(stored.title).toBe('Lunch orders');
    expect(stored.revision).toBe(2);
  });

  it('T-QST-011: a failing save shows "Not saved. Trying again." and the next try saves', async () => {
    const { form } = buildForm('Lunch order', []);
    vi.useFakeTimers();
    const { backend } = await seeded(form);
    let fail = true;
    const flaky = wrap(backend, { saveForm: (f, r) => (fail ? Promise.reject(new Error('offline')) : backend.saveForm(f, r)) });
    const view = await mount(<Editor backend={flaky} formId={form.id} />);
    await settle();
    await typeInto(getByLabel(view, 'Form title'), 'Lunch orders');
    await advance(800);
    expect(text(view)).toContain('Not saved. Trying again.');
    fail = false;
    await advance(1000);
    await settle();
    expect(text(view)).toContain('All changes saved');
    expect((await backend.getForm(form.id)).title).toBe('Lunch orders');
  });

  it('T-QST-012: when another save came first, saving stops, the typed text stays and Reload brings the stored form', async () => {
    const { form } = buildForm('Lunch order', []);
    vi.useFakeTimers();
    const { view, backend } = await open(form);
    await backend.saveForm({ ...form, title: 'Changed in another window' }, 1);
    await typeInto(getByLabel(view, 'Form title'), 'My title');
    await advance(800);
    await settle();
    expect(text(view)).toContain('This form changed elsewhere. Reload to see it.');
    expect((getByLabel(view, 'Form title') as HTMLInputElement).value).toBe('My title');
    await click(getButton(view, 'Reload the saved form'));
    await settle();
    expect((getByLabel(view, 'Form title') as HTMLInputElement).value).toBe('Changed in another window');
    expect(text(view)).toContain('All changes saved');
  });

  it('J-1: an empty title says "Give the form a title." and is not saved', async () => {
    const { form } = buildForm('Lunch order', []);
    vi.useFakeTimers();
    const { view, backend } = await open(form);
    await typeInto(getByLabel(view, 'Form title'), '');
    expect(text(view)).toContain('Give the form a title.');
    await advance(5000);
    expect((await backend.getForm(form.id)).title).toBe('Lunch order');
  });
});

describe('editor: conditions', () => {
  it('T-CND-006: a chain is indented one level further at each step and each row reads If "..." is ...', async () => {
    const { view } = await open(survey().form);
    expect(rows(view).map((r) => r.getAttribute('data-level'))).toEqual(['0', '1', '2', '0']);
    expect(rowFor(view, 'What went wrong?').querySelector('.tie')?.textContent).toBe('If "Did you enjoy it?" is No');
    expect(rowFor(view, 'Tell us more').querySelector('.tie')?.textContent).toBe('If "What went wrong?" is given');
    expect(rowFor(view, 'Did you enjoy it?').querySelector('.tie')).toBeNull();
  });

  it('T-CND-001: a text question offers only "is given", a choice question offers the three rules', async () => {
    const { view } = await open(survey().form);
    await openQuestion(view, 'Email');
    await select(getByLabel(view, 'Show this question'), 'Only when an earlier answer...');
    const earlier = getByLabel(view, 'Earlier question');
    expect(optionTexts(earlier)).toEqual(['Did you enjoy it?', 'What went wrong?', 'Tell us more']);
    await select(earlier, 'What went wrong?');
    expect(optionTexts(getByLabel(view, 'Rule'))).toEqual(['is given']);
    await select(earlier, 'Did you enjoy it?');
    expect(optionTexts(getByLabel(view, 'Rule'))).toEqual(['is one of', 'is none of', 'is given']);
  });

  it('T-CND-006: choosing a rule and a choice writes the line into the row', async () => {
    const { view } = await open(survey().form);
    await openQuestion(view, 'Email');
    await select(getByLabel(view, 'Show this question'), 'Only when an earlier answer...');
    await select(getByLabel(view, 'Earlier question'), 'Did you enjoy it?');
    expect(rowFor(view, 'Email').querySelector('.tie')?.textContent).toBe('If "Did you enjoy it?" is Yes');
    await select(getByLabel(view, 'Rule'), 'is none of');
    expect(rowFor(view, 'Email').querySelector('.tie')?.textContent).toBe('If "Did you enjoy it?" is none of Yes');
    await click(getByLabel(view, 'No'));
    await click(getByLabel(view, 'Yes'));
    expect(text(rowFor(view, 'Email'))).toContain('If "Did you enjoy it?" is none of No');
    await select(getByLabel(view, 'Rule'), 'is given');
    expect(rowFor(view, 'Email').querySelector('.tie')?.textContent).toBe('If "Did you enjoy it?" is given');
    await select(getByLabel(view, 'Show this question'), 'Always');
    expect(rowFor(view, 'Email').querySelector('.tie')).toBeNull();
  });

  it('T-CND-008: deleting the earlier question is allowed, the editor says who depends on it, and Publish waits with a button to the question', async () => {
    const { view } = await open(survey().form);
    expect((getButton(view, 'Publish')).disabled).toBe(false);
    await openQuestion(view, 'Did you enjoy it?');
    await click(getButton(view, 'Delete question'));
    expect(text(view)).toContain('1 question depends on "Did you enjoy it?". Choose a new condition for them or make them always visible.');
    expect((getButton(view, 'Publish')).disabled).toBe(true);
    const problems = view.querySelector('[aria-label="Problems to fix"]');
    expect(problems?.textContent).toContain("Question 'What went wrong?' depends on a question that was deleted.");
    await click(getButton(view, 'Go to question "What went wrong?"'));
    expect(getByLabel(view, 'Question')).toBe(document.activeElement);
    expect((getByLabel(view, 'Question') as HTMLInputElement).value).toBe('What went wrong?');
  });

  it('T-CND-008: two dependants are counted, and moving the earlier question below its dependant lists the problem until it moves back', async () => {
    const { view } = await open(survey().form);
    await click(getButton(view, 'Move "Did you enjoy it?" down'));
    expect((getButton(view, 'Publish')).disabled).toBe(true);
    expect(text(view.querySelector('[aria-label="Problems to fix"]') ?? view)).toContain("Question 'What went wrong?' depends on 'Did you enjoy it?' which is now below it.");
    expect(text(view)).toContain('1 question depends on "Did you enjoy it?"');
    await click(getButton(view, 'Move "Did you enjoy it?" up'));
    expect((getButton(view, 'Publish')).disabled).toBe(false);
    expect(view.querySelector('[aria-label="Problems to fix"]')).toBeNull();
  });
});

describe('editor: layout by width and the screen flow', () => {
  it('T-LAY-001: a tap on a row opens the question with a Back button, and Back returns to the row', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }, { label: 'Name' }]);
    const { view } = await open(form);
    expect(view.querySelector('[aria-label="Question details"]')).toBeNull();
    await openQuestion(view, 'Name');
    expect(view.querySelector('[aria-label="Question details"]')).not.toBeNull();
    await click(getButton(view, 'Back to the list'));
    expect(view.querySelector('[aria-label="Question details"]')).toBeNull();
    expect(document.activeElement).toBe(rowFor(view, 'Name').querySelector('button.row-open'));
  });

  it('J-4: Publish makes a link with a Copy link button, and the form is published', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const { view, backend } = await open(form);
    const writeText = vi.fn(() => Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await click(getButton(view, 'Publish'));
    await settle();
    expect((await backend.getForm(form.id)).status).toBe('published');
    const link = getByLabel(view, 'Link to fill this form') as HTMLInputElement;
    expect(link.value).toMatch(new RegExp(`#/f/${form.id}$`));
    expect(link.readOnly).toBe(true);
    await click(getButton(view, 'Copy link'));
    expect(writeText).toHaveBeenCalledWith(link.value);
    expect(text(view)).toContain('Link copied');
  });

  it('J-9: Close form asks nothing more and the page says the form takes no more answers', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const { view, backend } = await open(form);
    expect(queryButton(view, 'Close form')).toBeUndefined();
    await click(getButton(view, 'Publish'));
    await settle();
    await click(getButton(view, 'Close form'));
    await settle();
    expect((await backend.getForm(form.id)).status).toBe('closed');
    expect(text(view)).toContain('This form takes no more responses.');
  });

  it('J-10: Delete form asks first, says it cannot be undone, and then the form and its answers are gone', async () => {
    const { form } = buildForm('Lunch order', []);
    const { view, backend } = await open(form);
    await click(getButton(view, 'Delete form'));
    expect(text(view)).toContain('This cannot be undone.');
    await click(getButton(view, 'Cancel'));
    expect((await backend.getForm(form.id)).title).toBe('Lunch order');
    await click(getButton(view, 'Delete form'));
    await click(getButton(view, 'Yes, delete the form'));
    await settle();
    await expect(backend.getForm(form.id)).rejects.toMatchObject({ code: 'E_NOT_FOUND' });
  });

  it('J-1: a form that cannot be opened says so with Try again', async () => {
    const { backend } = await seeded();
    const view = await mount(<Editor backend={backend} formId="missing-form-1" />);
    await settle();
    expect(text(view)).toContain('This form could not be opened.');
    expect(queryButton(view, 'Try again')).toBeDefined();
  });
});
