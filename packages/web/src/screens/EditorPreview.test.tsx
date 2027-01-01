// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import type { Form } from '@portable-forms/core';
import { cleanup, click, getButton, getByLabel, mount, queryButton, settle, text, type as typeInto } from '../testing/dom';
import { buildForm } from '../testing/fixtures';
import { seeded } from '../testing/backend';
import { Editor } from './Editor';

afterEach(cleanup);

async function open(form: Form) {
  const { backend, store } = await seeded(form);
  const view = await mount(<Editor backend={backend} formId={form.id} />);
  await settle();
  return { view, backend, store };
}

describe('preview in the editor (F-PRV-02)', () => {
  it('T-PRV-002: Preview shows the draft as a respondent sees it, with Send off, and Back returns to the list', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish', type: 'radio', options: ['Soup', 'Salad'] }, { label: 'Name' }]);
    const { view, store } = await open(form);
    await click(getButton(view, 'Preview'));
    const preview = view.querySelector('[aria-label="Preview"]');
    expect(preview).not.toBeNull();
    expect(text(preview as HTMLElement)).toContain('Main dish');
    expect(text(preview as HTMLElement)).toContain('This is a preview. Nothing is sent.');
    expect(queryButton(preview as HTMLElement, 'Send')).toBeUndefined();
    expect(view.querySelectorAll('h1')).toHaveLength(1);
    await click(getButton(view, 'Back to editing'));
    expect(view.querySelector('[aria-label="Preview"]')).toBeNull();
    expect(view.querySelector('ol.questions')).not.toBeNull();
    expect((await store.list('answers', { limit: 5 })).items).toHaveLength(0);
  });

  it('T-PRV-002: after a rename the preview shows the new label', async () => {
    const { form } = buildForm('Lunch order', [{ label: 'Main dish' }]);
    const { view } = await open(form);
    await click(getButton(view, 'Preview'));
    await click(getButton(view, 'Back to editing'));
    await click(view.querySelector<HTMLElement>('button.row-open') as HTMLElement);
    await typeInto(getByLabel(view, 'Question'), 'Starter');
    await click(getButton(view, 'Preview'));
    expect(text(view.querySelector('[aria-label="Preview"]') as HTMLElement)).toContain('Starter');
    expect(text(view.querySelector('[aria-label="Preview"]') as HTMLElement)).not.toContain('Main dish');
  });
});
