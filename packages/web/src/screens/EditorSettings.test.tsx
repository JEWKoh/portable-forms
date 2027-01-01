// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, click, getButton, getByLabel, settle, text, type as typeInto } from '../testing/dom';
import { buildForm } from '../testing/fixtures';
import { openEditor, savedOrder } from '../testing/editorView';

const zone = process.env['TZ'];
afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
  if (zone === undefined) delete process.env['TZ'];
  else process.env['TZ'] = zone;
});

const lunch = () => buildForm('Lunch order', [{ label: 'Name' }]).form;
const panel = (view: HTMLElement): HTMLElement => view.querySelector('[aria-label="Closing and limit"]') as HTMLElement;

describe('closing date and answer limit in the editor (F-CLS-03 R1)', () => {
  it('T-CLS-004: the settings are in one place, closed until asked for, and say "Not set" when empty', async () => {
    const { view } = await openEditor(lunch());
    expect(view.querySelector('[aria-label="Closing and limit"]')).toBeNull();
    const opener = getButton(view, 'Closing and limit');
    expect(opener.getAttribute('aria-expanded')).toBe('false');
    await click(opener);
    expect(opener.getAttribute('aria-expanded')).toBe('true');
    expect(text(panel(view))).toContain('Closing date: Not set');
    expect(text(panel(view))).toContain('Answer limit: Not set');
    expect((getByLabel(panel(view), 'Closing date and time') as HTMLInputElement).type).toBe('datetime-local');
  });

  it('T-CLS-001: a closing date typed in the time of the browser is stored in UTC, and shown again in the time of the browser', async () => {
    process.env['TZ'] = 'Asia/Singapore';
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { view, backend } = await openEditor(lunch());
    await click(getButton(view, 'Closing and limit'));
    await typeInto(getByLabel(panel(view), 'Closing date and time'), '2099-03-02T01:00');
    const saved = await savedOrder(backend, (await backend.listForms()).items[0]?.id ?? '');
    expect(saved.closesAt).toBe('2099-03-01T17:00:00.000Z');
    expect((getByLabel(panel(view), 'Closing date and time') as HTMLInputElement).value).toBe('2099-03-02T01:00');
    expect(text(panel(view))).toContain('Closing date: 2 March 2099, 01:00');
  });

  it('T-CLS-001: Clear removes the date, and the form takes answers without one again', async () => {
    const form = { ...lunch(), closesAt: '2099-03-01T17:00:00.000Z' };
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const { view, backend } = await openEditor(form);
    await click(getButton(view, 'Closing and limit'));
    await click(getButton(panel(view), 'Clear the closing date'));
    expect(text(panel(view))).toContain('Closing date: Not set');
    const saved = await savedOrder(backend, form.id);
    expect(saved.closesAt).toBeUndefined();
  });

  it('T-CLS-001: a date that has passed is said in words, because the form takes no answers at once', async () => {
    const form = { ...lunch(), closesAt: '2001-03-01T17:00:00.000Z' };
    const { view } = await openEditor(form);
    await click(getButton(view, 'Closing and limit'));
    expect(text(panel(view))).toContain('This date has passed, so the form takes no more answers.');
  });

  it('T-CLS-006: a date that is not a time, or outside the years 2000 to 2100, is refused with a sentence and nothing is stored', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const form = lunch();
    const { view, backend } = await openEditor(form);
    await click(getButton(view, 'Closing and limit'));
    await typeInto(getByLabel(panel(view), 'Closing date and time'), '2150-01-01T10:00');
    expect(view.querySelector('[role="alert"].error')?.textContent).toBe('The closing date must be a UTC time from the year 2000 to 2100.');
    expect((await savedOrder(backend, form.id)).closesAt).toBeUndefined();
  });

  it('T-CLS-002: an answer limit is stored, and 0, 10001 and text are refused with a sentence', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const form = lunch();
    const { view, backend } = await openEditor(form);
    await click(getButton(view, 'Closing and limit'));
    for (const bad of ['0', '10001', 'many', '2.5']) {
      await typeInto(getByLabel(panel(view), 'Largest number of answers'), bad);
      expect(view.querySelector('[role="alert"].error')?.textContent, bad).toBeTruthy();
    }
    expect((await savedOrder(backend, form.id)).maxAnswers).toBeUndefined();
    await typeInto(getByLabel(panel(view), 'Largest number of answers'), '200');
    expect(view.querySelector('[role="alert"].error')).toBeNull();
    expect((await savedOrder(backend, form.id)).maxAnswers).toBe(200);
    expect(text(panel(view))).toContain('Answer limit: 200');
    await typeInto(getByLabel(panel(view), 'Largest number of answers'), '');
    expect((await savedOrder(backend, form.id)).maxAnswers).toBeUndefined();
    expect(text(panel(view))).toContain('Answer limit: Not set');
  });

  it('T-CLS-002: the settings work on a published form and take effect without publishing again', async () => {
    const form = lunch();
    const { view, backend } = await openEditor(form);
    await click(getButton(view, 'Publish'));
    await settle();
    await click(getButton(view, 'Closing and limit'));
    await typeInto(getByLabel(panel(view), 'Largest number of answers'), '1');
    await click(getButton(view, 'Publish changes').closest('div')?.querySelector('button.primary') as HTMLElement);
    await settle();
    await backend.sendAnswer(form.id, { id: 'answer-00001', version: 1, values: { name: 'Sam' } });
    await expect(backend.sendAnswer(form.id, { id: 'answer-00002', version: 1, values: { name: 'Ana' } })).rejects.toMatchObject({ code: 'E_LIMIT' });
  });
});
