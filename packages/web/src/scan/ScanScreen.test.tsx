// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getQuestion, orderedQuestionIds, type Scan, type ScanField } from '@portable-forms/core';
import { BackendError } from '../backend/types';
import { seeded, wrap } from '../testing/backend';
import { cleanup, click, getButton, getByLabel, mount, queryButton, settle, text, type as typeInto } from '../testing/dom';
import type { Listener, ScanResult } from './scan';
import { ScanScreen } from './ScanScreen';

beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('no pictures here')));
  HTMLCanvasElement.prototype.getContext = () => null;
});
afterEach(async () => {
  await cleanup();
  vi.unstubAllGlobals();
});

const field = (label: string, more: Partial<ScanField> = {}): ScanField => ({ page: 1, box: { x: 10, y: 10, w: 100, h: 20 }, type: 'shortText', label, required: false, checks: [], ...more });
const scan = (fields: ScanField[], more: Partial<Scan> = {}): ScanResult => ({ scan: { title: 'Lunch order', tables: [], fields, unused: [], ...more }, pictures: [new Blob(['x'])] });

type Read = (files: readonly File[], listener: Listener) => Promise<ScanResult | undefined>;

async function open(read: Read) {
  const { backend } = await seeded();
  const went: string[] = [];
  const view = await mount(<ScanScreen createBackend={() => Promise.resolve(backend)} open={(a) => went.push(a)} read={read} />);
  return { view, backend, went };
}

async function choose(view: HTMLElement): Promise<void> {
  const input = getByLabel(view, 'Photos or PDF') as HTMLInputElement;
  Object.defineProperty(input, 'files', { value: [new File(['x'], 'form.pdf')], configurable: true });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await Promise.resolve();
  });
  await settle();
}

async function reviewOf(result: ScanResult) {
  const all = await open(() => Promise.resolve(result));
  await choose(all.view);
  return all;
}

describe('T-SCN-015: from a file to the review', () => {
  it('says that nothing is uploaded, and a refused file says why', async () => {
    const { view } = await open(() => Promise.reject(new Error('The file is larger than 20 MB')));
    expect(text(view)).toContain('Nothing is uploaded.');
    await choose(view);
    expect(text(view.querySelector('[role="alert"]') as HTMLElement)).toBe('The file is larger than 20 MB.');
  });

  it('a poor picture asks first, and the person can go on with it or take another', async () => {
    const answers: boolean[] = [];
    const { view } = await open(async (_, listener) => {
      const goOn = await listener.onPoor(['The picture is blurred, so words can be read wrongly.']);
      answers.push(goOn);
      return goOn ? scan([field('Name')]) : undefined;
    });
    await choose(view);
    expect(text(view)).toContain('The picture is blurred');
    await click(getButton(view, 'Take another picture'));
    await settle();
    await choose(view);
    await click(getButton(view, 'Use it anyway'));
    await settle();
    expect(answers).toEqual([false, true]);
    expect(text(view)).toContain('Check the questions');
  });

  it('with no questions it offers another picture or an empty form', async () => {
    const { view } = await reviewOf(scan([]));
    expect(text(view)).toContain('No questions were found');
    expect(view.querySelector('a.button')?.textContent).toBe('Start empty');
    await click(getButton(view, 'Try another picture'));
    expect(getByLabel(view, 'Photos or PDF')).toBeDefined();
  });

  it('T-SCN-005: when the browser closed the page before, it says where and what to do, once', async () => {
    sessionStorage.setItem('pf-scan', 'page 2 of 4, reading the words');
    const { view } = await open(() => Promise.resolve(undefined));
    expect(text(view)).toContain('Reading stopped last time at page 2 of 4, reading the words.');
    expect(text(view)).toContain('Use a computer, or start with an empty form.');
    await cleanup();
    expect(text((await open(() => Promise.resolve(undefined))).view)).not.toContain('Reading stopped');
  });
});

describe('T-SCN-016: the review page', () => {
  it('starts with the first doubtful question, counts, and goes on to the next (F-SCN-01)', async () => {
    const { view } = await reviewOf(scan([field('Name'), field('Email', { required: true, checks: ['The paper marks it as required'] }), field('Dish', { type: 'radio', options: ['Rice', ''], checks: ['An option has no text'] })]));
    expect(text(view)).toContain('3 questions. 2 still need a check. 1 of 3 is required.');
    expect(text(view)).toContain('Question 2 of 3');
    expect(text(view)).toContain('The paper marks it as required');
    await click(getButton(view, 'Looks right'));
    expect(text(view)).toContain('Question 3 of 3');
    expect(document.activeElement?.id).toBe('scan-question');
    await click(getButton(view, 'Looks right'));
    expect(text(view.querySelector('.scan-card .error') as HTMLElement)).toBe('Give each option a text, or remove its line');
    await typeInto(getByLabel(view, 'Options, one on each line'), 'Rice\nSoup\n');
    expect(view.querySelector('.scan-card .error')).toBeNull();
    await click(getButton(view, 'Looks right'));
    expect(text(view)).toContain('No check is open.');
  });

  it('does not open the editor while a check is open, then makes the form and opens it', async () => {
    const { view, backend, went } = await reviewOf(scan([field('Name'), field('', { checks: ['No text was found for this question'] })]));
    await click(getButton(view, 'Open in the editor'));
    await settle();
    expect(text(view)).toContain('1 check is still open.');
    expect((await backend.listForms()).items).toHaveLength(0);
    await typeInto(getByLabel(view, 'Question'), 'Street');
    await click(getButton(view, 'Looks right'));
    await typeInto(getByLabel(view, 'Title of the form'), 'Delivery');
    await click(getButton(view, 'Open in the editor'));
    await settle();
    const made = (await backend.listForms()).items[0];
    expect(made).toMatchObject({ title: 'Delivery', status: 'draft' });
    expect(went).toEqual([`./#/forms/${made?.id}`]);
    const form = await backend.getForm(made?.id ?? '');
    expect(orderedQuestionIds(form).map((q) => getQuestion(form, q)?.label)).toEqual(['Name', 'Street']);
  });

  it('removes, undoes, merges and splits', async () => {
    const { view } = await reviewOf(scan([field('Given name', { nameWithNext: true, checks: ['A name is easier to fill in as one question'] }), field('Family name'), field('Email')]));
    await click(getButton(view, 'Merge into one question: Name'));
    expect((getByLabel(view, 'Question') as HTMLInputElement).value).toBe('Name');
    expect(text(view)).toContain('Two questions became one.');
    await click(getButton(view, 'Undo'));
    expect(text(view)).toContain('3 questions.');
    await click(getButton(view, 'Remove'));
    expect(text(view)).toContain('"Given name" was removed.');
    expect(text(view)).toContain('2 questions.');
    await click(getButton(view, 'Split in two'));
    expect(text(view)).toContain('3 questions.');
    await click(getButton(view, 'Add a question'));
    expect(text(view)).toContain('4 questions.');
  });

  it('says what a table became, and takes it or removes it as a whole (F-SCN-03)', async () => {
    const cells = [1, 2].map((n) => field(`Item, row ${n}`, { table: 0, section: 'Items' }));
    const { view } = await reviewOf(scan([field('Name'), ...cells], { tables: [{ title: 'Items', count: 2 }] }));
    expect(text(view)).toContain('This table became 2 questions. Each cell is its own question.');
    await click(getButton(view, 'Remove all 2'));
    expect(text(view)).toContain('1 question. No check is open.');
  });

  it('lists what was not used with the reason, and asks which question can go (F-SCN-02, F-SCN-05)', async () => {
    const { view } = await reviewOf(scan([field('Name')], { unused: [{ page: 1, text: 'Checked by', reason: 'For office use: another person fills this on paper' }] }));
    expect(text(view)).toContain('Not used (1)Checked by (For office use: another person fills this on paper)');
    expect(text(view)).toContain('Which question can go?');
  });

  it('T-DCL-001: words like "I declare" are named as a declaration, and ordinary words are not (F-DCL-01)', async () => {
    const { view } = await reviewOf(scan([field('Name')], { unused: [{ page: 1, text: 'I declare that the information above is true', reason: 'Text that asks nothing' }] }));
    expect(text(view)).toContain('These words look like a declaration: "I declare that the information above is true".');
    expect(text(view)).toContain('Use a declaration Page for them once the form is open.');
    const plain = await reviewOf(scan([field('Name')], { unused: [{ page: 1, text: 'Checked by', reason: 'For office use: another person fills this on paper' }] }));
    expect(text(plain.view)).not.toContain('look like a declaration');
  });

  it('starting again asks first, because the work is lost', async () => {
    const { view } = await reviewOf(scan([field('Name')]));
    await click(getButton(view, 'Start again'));
    expect(text(view)).toContain('This cannot be undone.');
    await click(getButton(view, 'Yes, start again'));
    expect(text(view)).toContain('New form from a scan');
  });

  it('when the form cannot be stored it says so and keeps the work', async () => {
    const { backend } = await seeded();
    const broken = wrap(backend, { createForm: () => Promise.reject(new BackendError('E_NETWORK', 'x')) });
    const view = await mount(<ScanScreen createBackend={() => Promise.resolve(broken)} open={() => undefined} read={() => Promise.resolve(scan([field('Name')]))} />);
    await choose(view);
    await click(getButton(view, 'Open in the editor'));
    await settle();
    expect(view.querySelector('[role="alert"]')).not.toBeNull();
    expect(queryButton(view, 'Open in the editor')?.disabled).toBe(false);
  });
});
