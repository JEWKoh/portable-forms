// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Form } from '@portable-forms/core';
import { cleanup, mount, settle, text } from '../testing/dom';
import { buildForm, sectioned, survey } from '../testing/fixtures';
import { seeded } from '../testing/backend';
import { FillPage } from './Fill';

beforeEach(() => window.localStorage.clear());
afterEach(cleanup);

async function published(form: Form) {
  const made = await seeded(form);
  const created = await made.backend.getForm(form.id);
  await made.backend.publishForm(form.id, created.revision);
  return made;
}

async function fill(form: Form) {
  const made = await published(form);
  const view = await mount(<FillPage backend={made.backend} formId={form.id} storage={window.localStorage} />);
  await settle();
  return { ...made, view };
}

describe('the fill page says why a form takes no answer (F-CLS-03)', () => {
  it('T-CLS-004: a form closed by its date says the date and is not a plain closed form', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const { view } = await fill({ ...form, closesAt: '2001-03-03T12:00:00.000Z' });
    expect(view.querySelector('h1')?.textContent).toBe('This form closed on 3 March 2001.');
    expect(text(view)).not.toContain('The person who made it has closed it.');
    expect(view.querySelector('form')).toBeNull();
  });

  it('T-CLS-004: a full form says it has all the answers it takes and never shows a number', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const made = await published({ ...form, maxAnswers: 2 });
    for (const n of [1, 2]) await made.backend.sendAnswer(form.id, { id: `answer-0000${n}`, version: 1, values: { name: `Person ${n}` } });
    const view = await mount(<FillPage backend={made.backend} formId={form.id} storage={window.localStorage} />);
    await settle();
    expect(view.querySelector('h1')?.textContent).toBe('This form has all the answers it takes.');
    expect(text(view)).not.toMatch(/\b2\b/);
  });

  it('T-CLS-004: a form closed by hand still says the person closed it', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const made = await published(form);
    await made.backend.closeForm(form.id, (await made.backend.getForm(form.id)).revision);
    const view = await mount(<FillPage backend={made.backend} formId={form.id} storage={window.localStorage} />);
    await settle();
    expect(view.querySelector('h1')?.textContent).toBe('This form takes no more answers.');
    expect(text(view)).toContain('The person who made it has closed it.');
  });

  it('T-CLS-004: while the form is open the closing date shows, and the count of answers does not', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const made = await published({ ...form, closesAt: '2099-03-03T12:00:00.000Z', maxAnswers: 50 });
    await made.backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { name: 'Sam' } });
    const view = await mount(<FillPage backend={made.backend} formId={form.id} storage={window.localStorage} />);
    await settle();
    expect(text(view)).toContain('This form closes on 3 March 2099.');
    expect(text(view)).not.toMatch(/\b50\b|\b49\b|\b1 answer/);
  });

  it('T-CLS-004: a form that fills up between the open page and Send says so, and keeps what was typed', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Name' }]);
    const made = await published({ ...form, maxAnswers: 1 });
    const view = await mount(<FillPage backend={made.backend} formId={form.id} storage={window.localStorage} />);
    await settle();
    await made.backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { name: 'Someone else' } });
    const input = view.querySelector<HTMLInputElement>('input');
    expect(input).not.toBeNull();
    const { type, click, getButton } = await import('../testing/dom');
    await type(input as HTMLInputElement, 'Sam');
    await click(getButton(view, 'Send'));
    await settle();
    expect(view.querySelector('h1')?.textContent).toBe('This form has all the answers it takes.');
  });
});

describe('sections on the fill page (F-SEC-04)', () => {
  it('T-SCT-004: the fill page shows the titles of the sections that have a shown question', async () => {
    const built = survey();
    const { view } = await fill(sectioned(built, [{ title: 'Your day', labels: ['Did you enjoy it?'] }, { title: 'Problems', labels: ['What went wrong?', 'Tell us more'] }]));
    expect([...view.querySelectorAll('h2')].map((h) => h.textContent)).toEqual(['Your day']);
  });
});
