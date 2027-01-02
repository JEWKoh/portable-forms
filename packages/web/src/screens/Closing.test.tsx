// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Form } from '@portable-forms/core';
import { cleanup, click, getButton, mount, settle, text, type as typeInto } from '../testing/dom';
import { buildForm, wizardOf } from '../testing/fixtures';
import type { FormsBackend } from '../backend/types';
import { seeded } from '../testing/backend';
import { FillPage } from './Fill';

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(cleanup);

async function publish(form: Form) {
  const made = await seeded(form);
  const created = await made.backend.getForm(form.id);
  await made.backend.publishForm(form.id, created.revision);
  return made;
}

const control = (view: HTMLElement, label: string): HTMLElement => {
  const field = [...view.querySelectorAll<HTMLElement>('.field')].find((f) => (f.querySelector('label, legend')?.textContent ?? '').replace(/ \(required\)$/, '') === label);
  return field?.querySelector<HTMLElement>('input, textarea') as HTMLElement;
};

async function open(backend: FormsBackend, formId: string): Promise<HTMLElement> {
  const view = await mount(<FillPage backend={backend} formId={formId} storage={window.localStorage} />);
  await settle();
  return view;
}

const longForm = (): Form => buildForm('Lunch order', [{ label: 'Name' }]).form;
const wizardForm = (): Form => wizardOf('Lunch order', [{ title: 'Name', questions: [{ label: 'Name' }] }]).form;

async function sendIn(form: Form): Promise<HTMLElement> {
  const { backend } = await publish(form);
  const view = await open(backend, form.id);
  await typeInto(control(view, 'Name'), 'Sam');
  if (form.layout === 'wizard') await click(getButton(view, 'Next'));
  await click(getButton(view, 'Send'));
  await settle();
  return view;
}

describe('T-INF-001: the closing Page after a send (F-INF-01, D-84)', () => {
  it.each([
    ['all', (): Form => ({ ...longForm(), layout: 'all' })],
    ['scroll', (): Form => ({ ...longForm(), layout: 'scroll' })],
    ['wizard', wizardForm],
  ] as const)('says "Your answer was sent." by default in the layout %s', async (_layout, make) => {
    const view = await sendIn(make());
    expect(view.querySelector('h1')?.textContent).toBe('Thank you');
    expect(text(view)).toContain('Your answer was sent.');
  });

  it.each([
    ['all', (): Form => ({ ...longForm(), layout: 'all', closing: 'We will call you on Monday.' })],
    ['scroll', (): Form => ({ ...longForm(), layout: 'scroll', closing: 'We will call you on Monday.' })],
    ['wizard', (): Form => ({ ...wizardForm(), closing: 'We will call you on Monday.' })],
  ] as const)('says the words of the designer in the layout %s, and not the default', async (_layout, make) => {
    const view = await sendIn(make());
    expect(text(view)).toContain('We will call you on Monday.');
    expect(text(view)).not.toContain('Your answer was sent.');
    expect(text(view)).not.toMatch(/reference|number/i);
  });

  it('shows the closing words as text, whatever they hold', async () => {
    const view = await sendIn({ ...longForm(), closing: '<b>Done</b><img src=x onerror=alert(1)>' });
    expect(text(view)).toContain('<b>Done</b><img src=x onerror=alert(1)>');
    expect(view.querySelector('b, img')).toBeNull();
  });

  it('uses the words of the published version, and a change of the draft afterwards does not reach the respondent (F-DCL-01)', async () => {
    const form = { ...longForm(), closing: 'Frozen words.' };
    const { backend } = await publish(form);
    const draft = await backend.getForm(form.id);
    await backend.saveForm({ ...draft, closing: 'Changed words.' }, draft.revision);
    const view = await open(backend, form.id);
    await typeInto(control(view, 'Name'), 'Sam');
    await click(getButton(view, 'Send'));
    await settle();
    expect(text(view)).toContain('Frozen words.');
    expect(text(view)).not.toContain('Changed words.');
  });

  it('"Send another answer" starts a new answer', async () => {
    const view = await sendIn(longForm());
    await click(getButton(view, 'Send another answer'));
    expect(view.querySelector('h1')?.textContent).toBe('Lunch order');
  });
});
