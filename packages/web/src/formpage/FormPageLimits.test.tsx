// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Form, Question } from '@portable-forms/core';
import { cleanup, click, getButton, mount, text, type as typeInto, wait } from '../testing/dom';
import { buildForm } from '../testing/fixtures';
import { FormPage } from './FormPage';

afterEach(async () => {
  await cleanup();
  vi.useRealTimers();
});

function limited(limits: Partial<Pick<Question, 'minLength' | 'maxLength'>>, over: { type?: 'shortText' | 'longText'; required?: boolean } = {}): Form {
  const built = buildForm('Lunch order', [{ label: 'Name', type: over.type ?? 'shortText', ...(over.required ? { required: true } : {}) }]);
  const id = built.ids['Name'] ?? '';
  return { ...built.form, items: { ...built.form.items, [id]: { ...(built.form.items[id] as Question), ...limits } } };
}

const field = (view: HTMLElement): HTMLElement => view.querySelector('.field') as HTMLElement;
const control = (view: HTMLElement): HTMLInputElement => field(view).querySelector('input, textarea') as HTMLInputElement;
const hint = (view: HTMLElement): HTMLElement | null => field(view).querySelector('.hint');
const counter = (view: HTMLElement): HTMLElement | null => field(view).querySelector('.counter');
const spoken = (view: HTMLElement): HTMLElement | null => field(view).querySelector('.counter-live');
const mistake = (view: HTMLElement): string => field(view).querySelector('.error')?.textContent ?? '';
const ok = () => ({ ok: true as const });

describe('the fill page says the limit before typing (F-LIM-02)', () => {
  it.each([
    [{ maxLength: 100 }, 'At most 100 characters'],
    [{ minLength: 3 }, 'At least 3 characters'],
    [{ minLength: 3, maxLength: 100 }, 'Between 3 and 100 characters'],
  ])('T-LIM-003: limits %j give the hint "%s" before anything is typed', async (limits, sentence) => {
    const view = await mount(<FormPage form={limited(limits)} onSubmit={ok} />);
    expect(control(view).value).toBe('');
    expect(hint(view)?.textContent).toBe(sentence);
  });

  it('T-LIM-003: the hint belongs to the field, so a screen reader reads it with the label', async () => {
    const view = await mount(<FormPage form={limited({ maxLength: 100 })} onSubmit={ok} />);
    const ids = (control(view).getAttribute('aria-describedby') ?? '').split(/\s+/);
    expect(ids).toContain(hint(view)?.id);
    expect(hint(view)?.id).toBeTruthy();
  });

  it('T-LIM-003: the message box has the hint too', async () => {
    const view = await mount(<FormPage form={limited({ maxLength: 2000 }, { type: 'longText' })} onSubmit={ok} />);
    expect(hint(view)?.textContent).toBe('At most 2000 characters');
    expect(field(view).querySelector('textarea')).not.toBeNull();
  });

  it('T-LIM-004: a question with no limits of the designer shows no hint and no counter, as in Part 1', async () => {
    const view = await mount(<FormPage form={limited({})} onSubmit={ok} />);
    expect(hint(view)).toBeNull();
    expect(counter(view)).toBeNull();
    expect(field(view).textContent).not.toMatch(/characters/);
  });

  it('T-LIM-003: the field has no maxlength attribute, so the browser never cuts what is typed or pasted', async () => {
    const view = await mount(<FormPage form={limited({ maxLength: 10 })} onSubmit={ok} />);
    expect(control(view).hasAttribute('maxlength')).toBe(false);
  });
});

describe('the counter (F-LIM-02)', () => {
  it('T-LIM-003: the spoken counter reads "12 of 100 characters" after a pause, in a polite live region', async () => {
    vi.useFakeTimers();
    const view = await mount(<FormPage form={limited({ maxLength: 100 })} onSubmit={ok} />);
    expect(spoken(view)?.getAttribute('aria-live')).toBe('polite');
    await typeInto(control(view), 'abcdefghijkl');
    await wait(800, (ms) => vi.advanceTimersByTimeAsync(ms));
    expect(spoken(view)?.textContent).toBe('12 of 100 characters');
  });

  it('T-LIM-003: the live region does not speak on every key, it follows the text after 800 ms without typing', async () => {
    vi.useFakeTimers();
    const view = await mount(<FormPage form={limited({ maxLength: 100 })} onSubmit={ok} />);
    await typeInto(control(view), 'abc');
    await wait(300, (ms) => vi.advanceTimersByTimeAsync(ms));
    await typeInto(control(view), 'abcd');
    await wait(500, (ms) => vi.advanceTimersByTimeAsync(ms));
    expect(spoken(view)?.textContent).not.toBe('4 of 100 characters');
    await wait(400, (ms) => vi.advanceTimersByTimeAsync(ms));
    expect(spoken(view)?.textContent).toBe('4 of 100 characters');
  });

  it('T-LIM-009: the visible counter changes at once on every key, and it is not a live region', async () => {
    vi.useFakeTimers();
    const view = await mount(<FormPage form={limited({ maxLength: 100 })} onSubmit={ok} />);
    expect(counter(view)?.textContent).toBe('0 of 100 characters');
    await typeInto(control(view), 'abc');
    expect(counter(view)?.textContent).toBe('3 of 100 characters');
    await typeInto(control(view), 'abcdefghijkl');
    expect(counter(view)?.textContent).toBe('12 of 100 characters');
    expect(counter(view)?.hasAttribute('aria-live')).toBe(false);
    expect(counter(view)?.closest('[aria-live]')).toBeNull();
    expect(counter(view)?.tagName).toBe('P');
  });

  it('T-LIM-009: the spoken counter still holds the old text right after a key, and takes the new one 800 ms later', async () => {
    vi.useFakeTimers();
    const view = await mount(<FormPage form={limited({ maxLength: 100 })} onSubmit={ok} />);
    await typeInto(control(view), 'abcdefghijkl');
    expect(counter(view)?.textContent).toBe('12 of 100 characters');
    expect(spoken(view)?.textContent).toBe('0 of 100 characters');
    await wait(799, (ms) => vi.advanceTimersByTimeAsync(ms));
    expect(spoken(view)?.textContent).toBe('0 of 100 characters');
    await wait(1, (ms) => vi.advanceTimersByTimeAsync(ms));
    expect(spoken(view)?.textContent).toBe('12 of 100 characters');
  });

  it('T-LIM-009: the spoken counter is hidden from the eye and is a separate element from the visible one', async () => {
    const view = await mount(<FormPage form={limited({ maxLength: 100 })} onSubmit={ok} />);
    expect(spoken(view)?.classList.contains('sr-only')).toBe(true);
    expect(spoken(view)).not.toBe(counter(view));
    expect(spoken(view)?.contains(counter(view))).toBe(false);
    expect(counter(view)?.classList.contains('sr-only')).toBe(false);
  });

  it('T-LIM-009: a question without a limit of its own shows no hint and no counter, visible or spoken', async () => {
    const view = await mount(<FormPage form={limited({})} onSubmit={ok} />);
    expect(hint(view)).toBeNull();
    expect(counter(view)).toBeNull();
    expect(spoken(view)).toBeNull();
  });

  it('T-LIM-003: the count is by code points, so three emoji are 3', async () => {
    vi.useFakeTimers();
    const view = await mount(<FormPage form={limited({ maxLength: 10 })} onSubmit={ok} />);
    await typeInto(control(view), '😀😀😀');
    await wait(800, (ms) => vi.advanceTimersByTimeAsync(ms));
    expect(counter(view)?.textContent).toBe('3 of 10 characters');
  });

  it('T-LIM-003: the counter counts the trimmed text, as Send does, so a trailing space is not counted', async () => {
    vi.useFakeTimers();
    const view = await mount(<FormPage form={limited({ maxLength: 10 })} onSubmit={ok} />);
    await typeInto(control(view), 'abcdefghij ');
    await wait(800, (ms) => vi.advanceTimersByTimeAsync(ms));
    expect(counter(view)?.textContent).toBe('10 of 10 characters');
  });

  it('T-LIM-003: the counter is text on its own line, not only a colour', async () => {
    vi.useFakeTimers();
    const view = await mount(<FormPage form={limited({ maxLength: 10 })} onSubmit={ok} />);
    await typeInto(control(view), 'abcdefghijkl');
    await wait(800, (ms) => vi.advanceTimersByTimeAsync(ms));
    expect(counter(view)?.textContent).toBe('12 of 10 characters');
    expect(counter(view)?.tagName).toBe('P');
  });
});

describe('typed and pasted text is never cut (F-LIM-02)', () => {
  it('T-LIM-003: 12 characters pasted into a field with a most of 10 all stay, and Send says Your answer is 2 characters too long', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={limited({ maxLength: 10 })} onSubmit={onSubmit} />);
    await typeInto(control(view), 'abcdefghijkl');
    expect(control(view).value).toBe('abcdefghijkl');
    await click(getButton(view, 'Send'));
    expect(control(view).value).toBe('abcdefghijkl');
    expect(mistake(view)).toBe('Your answer is 2 characters too long');
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('T-LIM-002: the mistake says by how much under the fewest, and one is singular', async () => {
    const view = await mount(<FormPage form={limited({ minLength: 3, maxLength: 10 })} onSubmit={ok} />);
    await typeInto(control(view), 'a');
    await click(getButton(view, 'Send'));
    expect(mistake(view)).toBe('Your answer is 2 characters too short');
    await typeInto(control(view), 'ab');
    await click(getButton(view, 'Send'));
    expect(mistake(view)).toBe('Your answer is 1 character too short');
  });

  it('T-LIM-002: one over says "Your answer is 1 character too long", and text inside the limits is sent', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={limited({ minLength: 3, maxLength: 10 })} onSubmit={onSubmit} />);
    await typeInto(control(view), 'abcdefghijk');
    await click(getButton(view, 'Send'));
    expect(mistake(view)).toBe('Your answer is 1 character too long');
    await typeInto(control(view), 'abcde');
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledWith({ name: 'abcde' });
  });

  it('T-LIM-002: an optional question with a fewest may stay empty, but a short answer is refused', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={limited({ minLength: 3 })} onSubmit={onSubmit} />);
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await typeInto(control(view), 'a');
    await click(getButton(view, 'Send'));
    expect(mistake(view)).toBe('Your answer is 2 characters too short');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('T-LIM-003: the page counts emoji as the server does: three fit a most of 3, four do not', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={limited({ maxLength: 3 })} onSubmit={onSubmit} />);
    await typeInto(control(view), '😀😀😀😀');
    await click(getButton(view, 'Send'));
    expect(mistake(view)).toBe('Your answer is 1 character too long');
    await typeInto(control(view), '😀😀😀');
    await click(getButton(view, 'Send'));
    expect(onSubmit).toHaveBeenCalledWith({ name: '😀😀😀' });
  });

  it('T-LIM-003: the mistake is linked to the field and the field says it is invalid', async () => {
    const view = await mount(<FormPage form={limited({ maxLength: 3 })} onSubmit={ok} />);
    await typeInto(control(view), 'abcd');
    await click(getButton(view, 'Send'));
    expect(control(view).getAttribute('aria-invalid')).toBe('true');
    const ids = (control(view).getAttribute('aria-describedby') ?? '').split(/\s+/);
    expect(ids).toContain(field(view).querySelector('.error')?.id);
    expect(text(field(view))).toContain('Your answer is 1 character too long');
  });
});
