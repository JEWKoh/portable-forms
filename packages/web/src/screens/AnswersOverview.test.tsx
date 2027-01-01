// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, mount, settle, text } from '../testing/dom';
import { buildForm } from '../testing/fixtures';
import { seeded } from '../testing/backend';
import { AnswersPage } from './Answers';

afterEach(cleanup);

async function withAnswers() {
  const { form } = buildForm('Lunch order', [
    { label: 'City', type: 'dropdown', options: ['Berlin', 'Bonn', 'Bremen'] },
    { label: 'Mood', type: 'rating' },
    { label: 'Amount', type: 'number' },
    { label: 'Day', type: 'date' },
    { label: 'Note' },
  ]);
  const { backend } = await seeded(form);
  const made = await backend.getForm(form.id);
  await backend.publishForm(form.id, made.revision);
  const rows = [
    { city: 'berlin', mood: '5', amount: '10', day: '2024-01-01', note: 'a' },
    { city: 'berlin', mood: '3', amount: '2.5', day: '2024-01-02' },
    { city: 'bonn', mood: '5', amount: '6', day: '2024-01-03' },
    { mood: '5', amount: '1.5' },
  ];
  for (const [i, values] of rows.entries()) await backend.sendAnswer(form.id, { id: `answer-${String(i + 1).padStart(5, '0')}`, version: 1, values });
  return { backend, form };
}

const overview = (view: HTMLElement): HTMLElement => view.querySelector('section.overview') as HTMLElement;
const lineOf = (view: HTMLElement, label: string): HTMLElement => [...overview(view).querySelectorAll<HTMLElement>('.overview-item')].find((li) => li.querySelector('h3')?.textContent === label) as HTMLElement;

describe('T-OVW-001: the overview of the answers per question', () => {
  it('is above the list, with a heading, and one item per question', async () => {
    const { backend, form } = await withAnswers();
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    expect(overview(view).querySelector('h2')?.textContent).toBe('Overview');
    expect([...overview(view).querySelectorAll('.overview-item h3')].map((h) => h.textContent)).toEqual(['City', 'Mood', 'Amount', 'Day', 'Note']);
    expect(view.querySelector('section.overview')?.compareDocumentPosition(view.querySelector('ol.answers') as Node)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('a dropdown and a rating show a count per value', async () => {
    const { backend, form } = await withAnswers();
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    expect(text(lineOf(view, 'City'))).toContain('3 answers');
    expect([...lineOf(view, 'City').querySelectorAll('li')].map((li) => text(li))).toEqual(['Berlin 2', 'Bonn 1', 'Bremen 0']);
    expect([...lineOf(view, 'Mood').querySelectorAll('li')].map((li) => text(li))).toEqual(['1 star 0', '2 stars 0', '3 stars 1', '4 stars 0', '5 stars 3']);
  });

  it('a number shows the smallest, the largest and the mean', async () => {
    const { backend, form } = await withAnswers();
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    const amount = text(lineOf(view, 'Amount'));
    expect(amount).toContain('4 answers');
    expect(amount).toContain('Smallest 1.5');
    expect(amount).toContain('Largest 10');
    expect(amount).toContain('Mean 5');
  });

  it('a date and a text show the number of answers', async () => {
    const { backend, form } = await withAnswers();
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    expect(lineOf(view, 'Day').querySelector('p')?.textContent).toBe('3 answers');
    expect(lineOf(view, 'Note').querySelector('p')?.textContent).toBe('1 answer');
    expect(lineOf(view, 'Day').querySelector('li')).toBeNull();
  });

  it('counts all the answers, not only the first page', async () => {
    const { backend, form } = await withAnswers();
    const view = await mount(<AnswersPage backend={backend} formId={form.id} pageSize={2} />);
    await settle();
    expect(text(lineOf(view, 'Amount'))).toContain('4 answers');
    expect(view.querySelectorAll('ol.answers > li')).toHaveLength(2);
  });

  it('without answers there is no overview', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { backend } = await seeded(form);
    const view = await mount(<AnswersPage backend={backend} formId={form.id} />);
    await settle();
    expect(view.querySelector('section.overview')).toBeNull();
    expect(text(view)).toContain('No responses yet.');
  });
});
