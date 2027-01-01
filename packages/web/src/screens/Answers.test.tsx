// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, click, getButton, mount, queryButton, settle, text } from '../testing/dom';
import { buildForm } from '../testing/fixtures';
import { seeded } from '../testing/backend';
import { AnswersPage } from './Answers';

afterEach(cleanup);

async function withAnswers(count: number) {
  const { form } = buildForm('Lunch order', [{ label: 'Main dish', type: 'radio', options: ['Soup', 'Salad'] }, { label: 'Name' }]);
  const { backend } = await seeded(form);
  const made = await backend.getForm(form.id);
  await backend.publishForm(form.id, made.revision);
  const version = await backend.getPublicForm(form.id);
  const soup = Object.values(version.form.items).flatMap((i) => (i.kind === 'question' ? (i.options ?? []) : [])).find((o) => o.label === 'Soup');
  for (let i = 1; i <= count; i++) await backend.sendAnswer(form.id, { id: `answer-${String(i).padStart(5, '0')}`, version: 1, values: { main_dish: soup?.value ?? '', name: `Guest ${i}` } });
  return { backend, form };
}

const items = (view: HTMLElement): HTMLElement[] => [...view.querySelectorAll<HTMLElement>('ol.answers > li')];

describe('responses page', () => {
  it('T-ANS-001: answers are newest first and show the question labels and the labels of the options, not ids', async () => {
    const { backend, form } = await withAnswers(3);
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    expect(items(view).map((li) => li.querySelector('dd:last-of-type')?.textContent)).toEqual(['Guest 3', 'Guest 2', 'Guest 1']);
    const first = items(view)[0];
    expect(first?.textContent).toContain('Main dish');
    expect(first?.textContent).toContain('Soup');
    expect(first?.textContent).not.toContain('opt');
    expect(text(view)).toContain('Lunch order');
  });

  it('T-ANS-001: a stored option value is shown as its label, for one choice and for several', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Age', type: 'radio', options: ['18 or over', 'Under 18'] }, { label: 'Topics', type: 'checkboxes', options: ['Front end', 'Back end'] }]);
    const { backend } = await seeded(form);
    const made = await backend.getForm(form.id);
    await backend.publishForm(form.id, made.revision);
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { age: '18_or_over', topics: ['front_end', 'back_end'] } });
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    const shown = items(view)[0]?.textContent ?? '';
    expect(shown).toContain('18 or over');
    expect(shown).toContain('Front end, Back end');
    expect(shown).not.toContain('18_or_over');
    expect(shown).not.toContain('front_end');
  });

  it('T-ANS-002: Show more loads the next page with the cursor and adds to the list, without repeats', async () => {
    const { backend, form } = await withAnswers(30);
    const view = await mount(<AnswersPage backend={backend} formId={form.id} pageSize={10} />);
    await settle();
    expect(items(view)).toHaveLength(10);
    await click(getButton(view, 'Show more'));
    await settle();
    expect(items(view)).toHaveLength(20);
    await click(getButton(view, 'Show more'));
    await settle();
    expect(items(view)).toHaveLength(30);
    expect(queryButton(view, 'Show more')).toBeUndefined();
    const names = items(view).map((li) => li.querySelector('dd:last-of-type')?.textContent);
    expect(new Set(names).size).toBe(30);
  });

  it('J-6: with no answers the page says "No responses yet."', async () => {
    const { backend, form } = await withAnswers(0);
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    expect(text(view)).toContain('No responses yet.');
  });

  it('J-7: Delete asks first and says it cannot be undone, Cancel keeps the answer, confirming removes only that one', async () => {
    const { backend, form } = await withAnswers(2);
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    const deleteButtons = (): HTMLButtonElement[] => [...view.querySelectorAll<HTMLButtonElement>('button')].filter((b) => text(b) === 'Delete');
    expect(deleteButtons()).toHaveLength(2);
    await click(deleteButtons()[0] as HTMLButtonElement);
    expect(text(view)).toContain('This cannot be undone.');
    await click(getButton(view, 'Cancel'));
    expect(items(view)).toHaveLength(2);
    await click(deleteButtons()[1] as HTMLButtonElement);
    await click(getButton(view, 'Yes, delete the response'));
    await settle();
    expect(items(view)).toHaveLength(1);
    expect(items(view)[0]?.textContent).toContain('Guest 2');
    const left = await backend.listAnswers(form.id);
    expect(left.items.map((a) => a.id)).toEqual(['answer-00002']);
  });

  it('F-ANS-01: answers that cannot be loaded say so and can be tried again', async () => {
    const { backend } = await seeded();
    const view = await mount(<AnswersPage backend={backend} formId="missing-form-1" />);
    await settle();
    expect(text(view)).toContain('Responses could not be loaded.');
    expect(queryButton(view, 'Try again')).toBeDefined();
  });
});
