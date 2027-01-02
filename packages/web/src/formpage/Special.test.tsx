// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { REVIEW_STEP_ID, type Form } from '@portable-forms/core';
import { cleanup, click, getButton, mount, queryButton, text, type as typeInto } from '../testing/dom';
import { buildForm, withInfoTexts, wizardOf, type WizardPageSpec } from '../testing/fixtures';
import { FormPage, type FormPageProps } from './FormPage';

afterEach(async () => {
  await cleanup();
  document.title = '';
});

function field(view: HTMLElement, label: string): HTMLElement {
  const found = [...view.querySelectorAll<HTMLElement>('.field')].find((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);
  if (!found) throw new Error(`No field "${label}"`);
  return found;
}
const control = (view: HTMLElement, label: string): HTMLElement => field(view, label).querySelector<HTMLElement>('input, textarea') as HTMLElement;
const step = (view: HTMLElement): string => text(view.querySelector('.wizard-step') as Element);
const title = (view: HTMLElement): string => view.querySelector('h2.page-title')?.textContent ?? '';
const line = (view: HTMLElement): string => text(view.querySelector('.mistake-line') as Element);
const infos = (view: HTMLElement): string[] => [...view.querySelectorAll('.info-text')].map((n) => text(n));

async function choose(view: HTMLElement, question: string, option: string): Promise<void> {
  const input = [...field(view, question).querySelectorAll('label')].find((l) => text(l) === option)?.querySelector('input');
  if (!input) throw new Error(`No option ${option}`);
  await click(input);
}

describe('T-INF-001: an information text on the fill page (F-INF-01, D-84)', () => {
  const built = buildForm('Visit', [{ label: 'Your name' }, { label: 'Colour', type: 'radio', options: ['Red', 'Blue'] }, { label: 'Because' }]);

  it('shows its words where it stands, as text with no help of its own', async () => {
    const form = withInfoTexts(built, [{ text: 'Bring your card.', before: 'Your name' }, { text: 'Thank you for coming.' }]);
    const view = await mount(<FormPage form={form} onSubmit={() => ({ ok: true })} />);
    expect(infos(view)).toEqual(['Bring your card.', 'Thank you for coming.']);
    const order = [...view.querySelectorAll('.info-text, .field')].map((n) => (n.classList.contains('info-text') ? 'info' : 'field'));
    expect(order).toEqual(['info', 'field', 'field', 'field', 'info']);
  });

  it('shows the answer of an earlier question as text, and follows the answer', async () => {
    const form = withInfoTexts(built, [{ text: `Hello {{${built.ids['Your name']}}}, you like {{${built.ids['Colour']}}}.` }]);
    const view = await mount(<FormPage form={form} onSubmit={() => ({ ok: true })} />);
    expect(infos(view)).toEqual(['Hello , you like .']);
    await typeInto(control(view, 'Your name'), 'Sam');
    expect(infos(view)).toEqual(['Hello Sam, you like .']);
    await choose(view, 'Colour', 'Blue');
    expect(infos(view)).toEqual(['Hello Sam, you like Blue.']);
  });

  it('an answer with markup stays text: no element is made from it', async () => {
    const form = withInfoTexts(built, [{ text: `Hi {{${built.ids['Your name']}}}` }]);
    const view = await mount(<FormPage form={form} onSubmit={() => ({ ok: true })} />);
    await typeInto(control(view, 'Your name'), '<img src=x onerror=alert(1)></p><script>alert(2)</script>');
    expect(infos(view)).toEqual(['Hi <img src=x onerror=alert(1)></p><script>alert(2)</script>']);
    expect(view.querySelector('.info-text img, .info-text script, .info-text *')).toBeNull();
    expect(view.querySelectorAll('script, img')).toHaveLength(0);
  });

  it('a mark to a later question, a hidden question or an unknown id shows nothing', async () => {
    const form = withInfoTexts(built, [{ text: `A{{${built.ids['Because']}}}B{{q-gone-000001}}C{{ bad }}D`, before: 'Your name' }]);
    const view = await mount(<FormPage form={form} onSubmit={() => ({ ok: true })} />);
    await typeInto(control(view, 'Because'), 'late');
    expect(infos(view)).toEqual(['ABCD']);
  });

  it('is sent nowhere: the answers hold no key for it', async () => {
    const onSubmit = vi.fn(() => ({ ok: true as const }));
    const form = withInfoTexts(built, [{ text: 'Note.' }]);
    const view = await mount(<FormPage form={form} onSubmit={onSubmit} />);
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledWith({});
  });

  it('a Page that holds only an information text is a step, and shows it', async () => {
    const pages: WizardPageSpec[] = [{ title: 'Before you start', info: ['Bring your card.'], questions: [] }, { title: 'Details', questions: [{ label: 'Your name' }] }];
    const { form } = wizardOf('Visit', pages);
    const view = await mount(<FormPage form={form} onSubmit={() => ({ ok: true })} />);
    expect(step(view)).toBe('Step 1 of 3');
    expect(title(view)).toBe('Before you start');
    expect(infos(view)).toEqual(['Bring your card.']);
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Details');
  });
});

const DECLARATION: WizardPageSpec[] = [
  { title: 'About you', questions: [{ label: 'Your name', required: true }] },
  { title: 'Declaration', declaration: true, info: ['I declare that this is true.'], questions: [{ label: 'I agree', type: 'agree', required: true }, { label: 'Full name', required: true }] },
];

describe('T-DCL-001: a declaration Page (F-DCL-01, D-84)', () => {
  async function toDeclaration(extra: Partial<FormPageProps> = {}): Promise<HTMLElement> {
    const { form } = wizardOf('Visit', DECLARATION);
    const view = await mount(<FormPage form={form} onSubmit={() => ({ ok: true })} {...extra} />);
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    return view;
  }

  it('shows the words, "I agree" that is not ticked, and the full name', async () => {
    const view = await toDeclaration();
    expect(title(view)).toBe('Declaration');
    expect(infos(view)).toEqual(['I declare that this is true.']);
    const box = control(view, 'I agree') as HTMLInputElement;
    expect(box.type).toBe('checkbox');
    expect(box.checked).toBe(false);
    expect(control(view, 'Full name')).toBeDefined();
  });

  it('Next without "I agree" stays, says so in 5 to 12 words without a full stop, and counts the mistakes', async () => {
    const view = await toDeclaration();
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Declaration');
    const message = field(view, 'I agree').querySelector('.error')?.textContent ?? '';
    expect(message).toBe('Tick the box to agree');
    expect(message.split(' ').length).toBeGreaterThanOrEqual(5);
    expect(message.split(' ').length).toBeLessThanOrEqual(12);
    expect(message.endsWith('.')).toBe(false);
    expect(line(view)).toContain('2 answers need checking');
  });

  it('Send without "I agree" on the Page to check answers opens the declaration with its mistake, and Next then returns to the review', async () => {
    const { form } = wizardOf('Visit', DECLARATION);
    const onSubmit = vi.fn(() => ({ ok: true as const }));
    const view = await mount(<FormPage form={form} onSubmit={onSubmit} initialProgress={{ page: REVIEW_STEP_ID, stages: [] }} initialValues={{ your_name: 'Sam', full_name: 'Sam Lee' }} />);
    await click(getButton(view, 'Send'));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(title(view)).toBe('Declaration');
    expect(field(view, 'I agree').querySelector('.error')?.textContent).toBe('Tick the box to agree');
    await click(control(view, 'I agree'));
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Check your answers');
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledWith({ your_name: 'Sam', i_agree: 'true', full_name: 'Sam Lee' });
  });

  it('ticked and named, the person goes on, and the answers sent hold the tick and the name', async () => {
    const onSubmit = vi.fn(() => ({ ok: true as const }));
    const view = await toDeclaration({ onSubmit });
    await click(control(view, 'I agree'));
    await typeInto(control(view, 'Full name'), 'Sam Lee');
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Check your answers');
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledWith({ your_name: 'Sam', i_agree: 'true', full_name: 'Sam Lee' });
  });

  it('the place of the mistakes of D-95 holds: the buttons do not move when a mistake comes', async () => {
    const view = await toDeclaration();
    const before = view.querySelector('.actions')?.outerHTML;
    await click(getButton(view, 'Next'));
    expect(view.querySelector('.mistake-line')).not.toBeNull();
    expect(view.querySelector('.actions')?.outerHTML).toBe(before);
    expect(view.querySelector('form')?.classList.contains('attempted')).toBe(true);
  });
});

const REVIEWED: WizardPageSpec[] = [
  { title: 'Name', stage: 'Your details', questions: [{ label: 'Your name', required: true }, { label: 'Colour', type: 'radio', options: ['Red', 'Blue'] }] },
  { title: 'Reasons', stage: 'Your details', when: { label: 'Colour', option: 'Blue' }, questions: [{ label: 'Why blue' }] },
  { title: 'Order', stage: 'Your order', questions: [{ label: 'Main dish' }] },
];

describe('T-RVW-001: the Page to check answers (F-RVW-01, D-76, D-86)', () => {
  async function toReview(extra: Partial<FormPageProps> = {}, pages: WizardPageSpec[] = REVIEWED): Promise<{ view: HTMLElement; form: Form; onSubmit: ReturnType<typeof vi.fn> }> {
    const { form } = wizardOf('Visit', pages);
    const onSubmit = vi.fn(() => ({ ok: true as const }));
    const view = await mount(<FormPage form={form} onSubmit={onSubmit} {...extra} />);
    await typeInto(control(view, 'Your name'), 'Sam');
    await choose(view, 'Colour', 'Red');
    await click(getButton(view, 'Next'));
    await typeInto(control(view, 'Main dish'), 'Soup');
    await click(getButton(view, 'Next'));
    return { view, form, onSubmit };
  }

  it('is the last step and is counted, and Send is on it and not before', async () => {
    const { view } = await toReview();
    expect(step(view)).toBe('Step 3 of 3');
    expect(title(view)).toBe('Check your answers');
    expect(queryButton(view, 'Send')).toBeDefined();
    expect(queryButton(view, 'Next')).toBeUndefined();
    expect(queryButton(view, 'Back')).toBeDefined();
  });

  it('completing a Stage shows no summary, only the Page to check answers does', async () => {
    const { form } = wizardOf('Visit', REVIEWED);
    const view = await mount(<FormPage form={form} />);
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Order');
    expect(view.querySelector('.review')).toBeNull();
    expect(text(view)).not.toContain('Sam');
  });

  it('lists every shown answer under the titles of its Stage and Page, and an empty answer as "Not answered"', async () => {
    const { view } = await toReview();
    const review = view.querySelector('.review') as HTMLElement;
    const headings = [...review.querySelectorAll('h3, h4')].map((h) => text(h));
    expect(headings).toEqual(['Your details', 'Name', 'Your order', 'Order']);
    const rows = [...review.querySelectorAll('.review-item')].map((row) => [text(row.querySelector('dt') as Element), text(row.querySelector('.review-answer') as Element)]);
    expect(rows).toEqual([
      ['Your name', 'Sam'],
      ['Colour', 'Red'],
      ['Main dish', 'Soup'],
    ]);
  });

  it('an answer that is not given is a plain word, and an answer with markup is text', async () => {
    const { view } = await toReview();
    await click(getButton(view, 'Change Main dish'));
    await typeInto(control(view, 'Main dish'), '');
    await click(getButton(view, 'Next'));
    const dish = [...view.querySelectorAll('.review-item')].find((row) => text(row.querySelector('dt') as Element) === 'Main dish');
    expect(text(dish?.querySelector('.review-answer') as Element)).toBe('Not answered');
    await click(getButton(view, 'Change Your name'));
    await typeInto(control(view, 'Your name'), '<b>Sam</b><script>x</script>');
    await click(getButton(view, 'Next'));
    expect(view.querySelector('.review b, .review script')).toBeNull();
    expect(text(view.querySelector('.review') as Element)).toContain('<b>Sam</b><script>x</script>');
  });

  it('does not list an answer that a condition hides, even when it was typed before', async () => {
    const { form } = wizardOf('Visit', REVIEWED);
    const view = await mount(<FormPage form={form} />);
    await typeInto(control(view, 'Your name'), 'Sam');
    await choose(view, 'Colour', 'Blue');
    await click(getButton(view, 'Next'));
    await typeInto(control(view, 'Why blue'), 'It is calm');
    await click(getButton(view, 'Back'));
    await choose(view, 'Colour', 'Red');
    await click(getButton(view, 'Next'));
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Check your answers');
    expect(text(view.querySelector('.review') as Element)).not.toContain('Why blue');
    expect(text(view.querySelector('.review') as Element)).not.toContain('It is calm');
  });

  it('every answer has a Change button whose name says which answer', async () => {
    const { view } = await toReview();
    for (const name of ['Change Your name', 'Change Colour', 'Change Main dish']) expect(queryButton(view, name)).toBeDefined();
    expect(view.querySelectorAll('.review-item button')).toHaveLength(3);
  });

  it('Change opens the Page of that answer, and Next from it goes back to the review, skipping the Pages between', async () => {
    const { view } = await toReview();
    await click(getButton(view, 'Change Your name'));
    expect(title(view)).toBe('Name');
    expect((control(view, 'Your name') as HTMLInputElement).value).toBe('Sam');
    await typeInto(control(view, 'Your name'), 'Sam Lee');
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Check your answers');
    expect(text(view.querySelector('.review') as Element)).toContain('Sam Lee');
  });

  it('Next from a changed Page still checks it, and stays on it when it is wrong', async () => {
    const { view } = await toReview();
    await click(getButton(view, 'Change Your name'));
    await typeInto(control(view, 'Your name'), '');
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Name');
    expect(field(view, 'Your name').querySelector('.error')?.textContent).toBe('Please fill in this field');
  });

  it('a change that shows a new Page counts again, and the person still comes back to the review', async () => {
    const { view } = await toReview();
    expect(step(view)).toBe('Step 3 of 3');
    await click(getButton(view, 'Change Colour'));
    await choose(view, 'Colour', 'Blue');
    expect(step(view)).toBe('Step 1 of 4');
    await click(getButton(view, 'Next'));
    expect(title(view)).toBe('Check your answers');
    expect(step(view)).toBe('Step 4 of 4');
  });

  it('Send on the review sends every answer once', async () => {
    const { view, onSubmit } = await toReview();
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ your_name: 'Sam', colour: 'red', main_dish: 'Soup' });
  });

  it('with the switch off there is no review, and Send is on the last Page', async () => {
    const { form } = wizardOf('Visit', REVIEWED);
    const onSubmit = vi.fn(() => ({ ok: true as const }));
    const view = await mount(<FormPage form={{ ...form, review: false }} onSubmit={onSubmit} />);
    expect(step(view)).toBe('Step 1 of 2');
    await typeInto(control(view, 'Your name'), 'Sam');
    await click(getButton(view, 'Next'));
    expect(step(view)).toBe('Step 2 of 2');
    expect(title(view)).toBe('Order');
    expect(queryButton(view, 'Next')).toBeUndefined();
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledWith({ your_name: 'Sam' });
    expect(view.querySelector('.review')).toBeNull();
  });

  it('a preview shows the review and says that nothing is sent', async () => {
    const { form } = wizardOf('Visit', REVIEWED);
    const view = await mount(<FormPage form={form} readOnly initialProgress={{ page: REVIEW_STEP_ID, stages: [] }} />);
    expect(title(view)).toBe('Check your answers');
    expect(queryButton(view, 'Send')).toBeUndefined();
    expect(text(view)).toContain('This is a preview. Nothing is sent.');
  });

  it('the title of the browser page names the step', async () => {
    const { view } = await toReview();
    expect(document.title).toBe('Step 3 of 3: Check your answers - Visit');
    expect(view).toBeDefined();
  });
});
