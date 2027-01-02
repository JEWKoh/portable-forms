// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { setQuestionLimits, type Form, type InputType } from '@portable-forms/core';
import { cleanup, click, getButton, getByLabel, mount, press, text, type as typeInto } from '../testing/dom';
import { buildForm, must } from '../testing/fixtures';
import { FormPage } from './FormPage';

afterEach(cleanup);

interface Setup {
  type: InputType;
  options?: string[];
  required?: boolean;
  limits?: Parameters<typeof setQuestionLimits>[2];
}

/** A form with one question "Thing" of this type. */
function one(setup: Setup): Form {
  const built = buildForm('Lunch order', [{ label: 'Thing', type: setup.type, ...(setup.required ? { required: true } : {}), ...(setup.options ? { options: setup.options } : {}) }]);
  const id = built.ids['Thing'] ?? '';
  return setup.limits ? must(setQuestionLimits(built.form, id, setup.limits)) : built.form;
}

const field = (view: HTMLElement): HTMLElement => view.querySelector('.field') as HTMLElement;
const mistake = (view: HTMLElement): string => field(view).querySelector('.error')?.textContent ?? '';
const ok = (): { ok: true } => ({ ok: true });
const input = (view: HTMLElement, label: string): HTMLInputElement => getByLabel(field(view), label) as HTMLInputElement;

async function send(view: HTMLElement): Promise<void> {
  await click(getButton(view, 'Send'));
}

describe('T-SLD-001: slider on the fill page', () => {
  const limits = { min: '0', max: '10', step: '2' };
  const slider = (view: HTMLElement): HTMLInputElement => field(view).querySelector('input[type="range"]') as HTMLInputElement;

  it('starts empty: the number box is empty, the slider is marked as not answered, and nothing is sent', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'slider', limits })} onSubmit={onSubmit} />);
    expect(input(view, 'Thing').value).toBe('');
    expect(slider(view).getAttribute('data-empty')).toBe('true');
    expect(slider(view).getAttribute('aria-valuetext')).toBe('Not answered');
    expect(field(view).querySelector('.hint')?.textContent).toBe('Between 0 and 10, in steps of 2');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({});
  });

  it('has a number box and a slider that carry the limits, and both are named', async () => {
    const view = await mount(<FormPage form={one({ type: 'slider', limits })} onSubmit={ok} />);
    expect(slider(view).min).toBe('0');
    expect(slider(view).max).toBe('10');
    expect(slider(view).step).toBe('2');
    expect(slider(view).getAttribute('aria-label')).toBe('Thing slider');
    expect(input(view, 'Thing').inputMode).toBe('decimal');
  });

  it('moving the slider fills the number box and is an answer', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'slider', limits })} onSubmit={onSubmit} />);
    await typeInto(slider(view), '6');
    expect(input(view, 'Thing').value).toBe('6');
    expect(slider(view).getAttribute('data-empty')).toBeNull();
    expect(slider(view).getAttribute('aria-valuetext')).toBe('6');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '6' });
  });

  it('typing in the number box moves the slider', async () => {
    const view = await mount(<FormPage form={one({ type: 'slider', limits })} onSubmit={ok} />);
    await typeInto(input(view, 'Thing'), '8');
    expect(slider(view).value).toBe('8');
    expect(slider(view).getAttribute('data-empty')).toBeNull();
  });

  it('a value off the step or outside the limits is refused with a sentence under the field', async () => {
    for (const [typed, message] of [['5', /^Use steps of 2, starting from 0$/], ['12', /at most 10/i], ['-2', /at least 0/i], ['abc', /digits only/]] as const) {
      const onSubmit = vi.fn(ok);
      const view = await mount(<FormPage form={one({ type: 'slider', limits })} onSubmit={onSubmit} />);
      await typeInto(input(view, 'Thing'), typed);
      await send(view);
      expect(onSubmit, typed).not.toHaveBeenCalled();
      expect(mistake(view), typed).toMatch(message);
      await cleanup();
    }
  });

  it('a comma is understood in a language that writes it', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'slider', limits: { min: '0', max: '5', step: '0.5' } })} locale="de" onSubmit={onSubmit} />);
    await typeInto(input(view, 'Thing'), '2,5');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '2.5' });
  });

  it('a button takes the answer back, and the slider is empty again', async () => {
    const view = await mount(<FormPage form={one({ type: 'slider', limits })} onSubmit={ok} />);
    expect(view.querySelector('button.clear-answer')).toBeNull();
    await typeInto(slider(view), '4');
    await click(getButton(view, 'Clear the answer to "Thing"'));
    expect(input(view, 'Thing').value).toBe('');
    expect(slider(view).getAttribute('data-empty')).toBe('true');
  });

  it('required and empty is refused', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'slider', limits, required: true })} onSubmit={onSubmit} />);
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toBe('Please fill in this field');
  });
});

describe('T-RSL-001: range slider on the fill page', () => {
  const limits = { min: '0', max: '100', step: '5' };
  const ranges = (view: HTMLElement): HTMLInputElement[] => [...field(view).querySelectorAll<HTMLInputElement>('input[type="range"]')];

  it('starts empty with two number boxes and two sliders', async () => {
    const view = await mount(<FormPage form={one({ type: 'rangeSlider', limits })} onSubmit={ok} />);
    expect(input(view, 'From').value).toBe('');
    expect(input(view, 'To').value).toBe('');
    expect(ranges(view)).toHaveLength(2);
    for (const r of ranges(view)) expect(r.getAttribute('data-empty')).toBe('true');
    expect(field(view).querySelector('fieldset legend')?.textContent).toContain('Thing');
  });

  it('two good values are sent lower first', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'rangeSlider', limits })} onSubmit={onSubmit} />);
    await typeInto(input(view, 'From'), '10');
    await typeInto(input(view, 'To'), '40');
    expect(ranges(view)[0]?.value).toBe('10');
    expect(ranges(view)[1]?.value).toBe('40');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: ['10', '40'] });
  });

  it('moving a slider fills its box', async () => {
    const view = await mount(<FormPage form={one({ type: 'rangeSlider', limits })} onSubmit={ok} />);
    await typeInto(ranges(view)[1] as HTMLElement, '60');
    expect(input(view, 'To').value).toBe('60');
  });

  it.each([
    [['40', '10'], /^From cannot be higher than To$/],
    [['10', '42'], /^Use steps of 5, starting from 0$/],
    [['10', ''], /^Enter both the From and To values$/],
    [['', '10'], /^Enter both the From and To values$/],
  ])('%j is refused with a sentence', async ([low, high], message) => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'rangeSlider', limits })} onSubmit={onSubmit} />);
    await typeInto(input(view, 'From'), low as string);
    await typeInto(input(view, 'To'), high as string);
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toMatch(message);
  });
});

describe('T-DAT-001: date with a calendar on the fill page', () => {
  const day = (view: HTMLElement): HTMLInputElement => input(view, 'Thing');
  const open = (view: HTMLElement) => click(getButton(view, 'Open the calendar for "Thing"'));
  const calendar = (view: HTMLElement): HTMLElement | null => view.querySelector('.calendar');
  const heading = (view: HTMLElement): string => text(view.querySelector('.calendar-title') as HTMLElement);
  const dayButton = (view: HTMLElement, name: string): HTMLButtonElement => getButton(calendar(view) as HTMLElement, name);

  it('is a text box that always works, beside a button that opens the calendar', async () => {
    const view = await mount(<FormPage form={one({ type: 'date' })} onSubmit={ok} />);
    expect(day(view).type).toBe('text');
    expect(day(view).placeholder).toBe('YYYY-MM-DD');
    expect(calendar(view)).toBeNull();
    expect(getButton(view, 'Open the calendar for "Thing"').getAttribute('aria-expanded')).toBe('false');
  });

  it.each([
    ['2024-02-29', true],
    ['2023-02-29', false],
    ['2024-13-01', false],
    ['2024-1-5', false],
  ])('a typed %s is accepted: %s', async (typed, accepted) => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'date' })} onSubmit={onSubmit} />);
    await typeInto(day(view), typed);
    await send(view);
    if (accepted) expect(onSubmit).toHaveBeenCalledWith({ thing: typed });
    else {
      expect(onSubmit).not.toHaveBeenCalled();
      expect(mistake(view)).toMatch(/real day as YYYY-MM-DD/);
    }
  });

  it('the calendar opens on the typed day and marks it', async () => {
    const view = await mount(<FormPage form={one({ type: 'date' })} onSubmit={ok} />);
    await typeInto(day(view), '2024-02-29');
    await open(view);
    expect(heading(view)).toBe('February 2024');
    expect(dayButton(view, '29 February 2024').getAttribute('aria-pressed')).toBe('true');
    expect(dayButton(view, '28 February 2024').getAttribute('aria-pressed')).toBe('false');
    expect(getButton(view, 'Open the calendar for "Thing"').getAttribute('aria-expanded')).toBe('true');
  });

  it('picking a day fills the typed box, closes the calendar and is the answer', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'date' })} onSubmit={onSubmit} />);
    await typeInto(day(view), '2024-02-10');
    await open(view);
    await click(dayButton(view, '15 February 2024'));
    expect(day(view).value).toBe('2024-02-15');
    expect(calendar(view)).toBeNull();
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '2024-02-15' });
  });

  it('the month buttons change the month, and a day of the next month can be picked', async () => {
    const view = await mount(<FormPage form={one({ type: 'date' })} onSubmit={ok} />);
    await typeInto(day(view), '2024-02-10');
    await open(view);
    await click(getButton(calendar(view) as HTMLElement, 'Next month'));
    expect(heading(view)).toBe('March 2024');
    await click(getButton(calendar(view) as HTMLElement, 'Previous month'));
    await click(getButton(calendar(view) as HTMLElement, 'Previous month'));
    expect(heading(view)).toBe('January 2024');
  });

  it('typing another day moves the calendar to it', async () => {
    const view = await mount(<FormPage form={one({ type: 'date' })} onSubmit={ok} />);
    await typeInto(day(view), '2024-02-10');
    await open(view);
    await typeInto(day(view), '2025-07-04');
    expect(heading(view)).toBe('July 2025');
    expect(dayButton(view, '4 July 2025').getAttribute('aria-pressed')).toBe('true');
  });

  it('a calendar of February 2024 has 29 days and one of February 2023 has 28', async () => {
    const view = await mount(<FormPage form={one({ type: 'date' })} onSubmit={ok} />);
    await typeInto(day(view), '2024-02-10');
    await open(view);
    expect(calendar(view)?.querySelectorAll('button[data-day]')).toHaveLength(29);
    await typeInto(day(view), '2023-02-10');
    expect(calendar(view)?.querySelectorAll('button[data-day]')).toHaveLength(28);
  });

  it('days outside the earliest and the latest cannot be picked, and the hint says the window', async () => {
    const view = await mount(<FormPage form={one({ type: 'date', limits: { earliest: '2024-02-10', latest: '2024-02-20' } })} onSubmit={ok} />);
    expect(field(view).querySelector('.hint')?.textContent).toBe('Between 2024-02-10 and 2024-02-20');
    await typeInto(day(view), '2024-02-15');
    await open(view);
    expect(dayButton(view, '9 February 2024').disabled).toBe(true);
    expect(dayButton(view, '10 February 2024').disabled).toBe(false);
    expect(dayButton(view, '20 February 2024').disabled).toBe(false);
    expect(dayButton(view, '21 February 2024').disabled).toBe(true);
  });

  it('a typed day outside the window is refused with a sentence', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'date', limits: { earliest: '2024-01-01', latest: '2024-12-31' } })} onSubmit={onSubmit} />);
    await typeInto(day(view), '2025-01-01');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toMatch(/between 2024-01-01 and 2024-12-31/);
  });

  it('works with the keyboard: arrows move by a day and a week, Enter picks, Escape closes and returns to the button', async () => {
    const view = await mount(<FormPage form={one({ type: 'date' })} onSubmit={ok} />);
    await typeInto(day(view), '2024-02-28');
    await open(view);
    const start = dayButton(view, '28 February 2024');
    expect(document.activeElement).toBe(start);
    await press(start, 'ArrowRight');
    expect(document.activeElement).toBe(dayButton(view, '29 February 2024'));
    await press(document.activeElement as Element, 'ArrowRight');
    expect(heading(view)).toBe('March 2024');
    expect(document.activeElement).toBe(dayButton(view, '1 March 2024'));
    await press(document.activeElement as Element, 'ArrowDown');
    expect(document.activeElement).toBe(dayButton(view, '8 March 2024'));
    await press(document.activeElement as Element, 'PageUp');
    expect(heading(view)).toBe('February 2024');
    await press(document.activeElement as Element, 'Escape');
    expect(calendar(view)).toBeNull();
    expect(document.activeElement).toBe(getButton(view, 'Open the calendar for "Thing"'));
  });

  it('only one day can be tabbed to in the calendar', async () => {
    const view = await mount(<FormPage form={one({ type: 'date' })} onSubmit={ok} />);
    await typeInto(day(view), '2024-02-10');
    await open(view);
    const tabbable = [...(calendar(view) as HTMLElement).querySelectorAll<HTMLButtonElement>('button[data-day]')].filter((b) => b.tabIndex === 0);
    expect(tabbable).toHaveLength(1);
    expect(tabbable[0]?.getAttribute('data-day')).toBe('2024-02-10');
  });
});

describe('T-DRA-001: date range with calendars on the fill page', () => {
  it('has a start and an end, typed or picked, sent start first', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'dateRange' })} onSubmit={onSubmit} />);
    expect(field(view).querySelector('fieldset legend')?.textContent).toContain('Thing');
    await typeInto(input(view, 'Start'), '2024-03-01');
    await click(getButton(view, 'Open the calendar for the end of "Thing"'));
    await typeInto(input(view, 'End'), '2024-03-05');
    await click(getButton(view.querySelector('.calendar') as HTMLElement, '7 March 2024'));
    expect(input(view, 'End').value).toBe('2024-03-07');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: ['2024-03-01', '2024-03-07'] });
  });

  it.each([
    [['2024-03-05', '2024-03-01'], /^The end is before the start$/],
    [['2024-03-01', ''], /^Enter both the start and end days$/],
    [['2024-03-01', '2023-02-29'], /real day/i],
  ])('%j is refused with a sentence', async ([start, end], message) => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'dateRange' })} onSubmit={onSubmit} />);
    await typeInto(input(view, 'Start'), start as string);
    await typeInto(input(view, 'End'), end as string);
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toMatch(message);
  });

  it('the calendar of the end does not offer days before the start', async () => {
    const view = await mount(<FormPage form={one({ type: 'dateRange' })} onSubmit={ok} />);
    await typeInto(input(view, 'Start'), '2024-03-10');
    await typeInto(input(view, 'End'), '2024-03-12');
    await click(getButton(view, 'Open the calendar for the end of "Thing"'));
    expect(getButton(view.querySelector('.calendar') as HTMLElement, '9 March 2024').disabled).toBe(true);
    expect(getButton(view.querySelector('.calendar') as HTMLElement, '10 March 2024').disabled).toBe(false);
  });
});

describe('T-TIM-001: time on the fill page', () => {
  it('is a time box with the limits, and a good time is sent as HH:MM', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'time', limits: { earliest: '09:00', latest: '17:00' } })} onSubmit={onSubmit} />);
    const box = input(view, 'Thing');
    expect(box.type).toBe('time');
    expect(box.min).toBe('09:00');
    expect(box.max).toBe('17:00');
    expect(field(view).querySelector('.hint')?.textContent).toBe('Between 09:00 and 17:00');
    await typeInto(box, '09:30');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '09:30' });
  });

  it('a time outside the limits is refused with a sentence', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'time', limits: { earliest: '09:00', latest: '17:00' } })} onSubmit={onSubmit} />);
    await typeInto(input(view, 'Thing'), '18:00');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toMatch(/17:00/);
  });

  it('empty is no answer', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'time' })} onSubmit={onSubmit} />);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({});
  });
});

describe('T-DTM-001: date and time on the fill page', () => {
  const zone = process.env['TZ'];
  beforeAll(() => {
    process.env['TZ'] = 'Asia/Singapore';
  });
  afterAll(() => {
    if (zone === undefined) delete process.env['TZ'];
    else process.env['TZ'] = zone;
  });

  it('shows the time zone of the browser and sends it with the answer', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'datetime' })} onSubmit={onSubmit} />);
    await typeInto(input(view, 'Day'), '2024-02-29');
    await typeInto(input(view, 'Time'), '10:30');
    expect(field(view).querySelector('.zone')?.textContent).toBe('Time zone: UTC+08:00');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '2024-02-29T10:30+08:00' });
  });

  it('a calendar picks the day', async () => {
    const view = await mount(<FormPage form={one({ type: 'datetime' })} onSubmit={ok} />);
    await typeInto(input(view, 'Day'), '2024-02-10');
    await click(getButton(view, 'Open the calendar for the day of "Thing"'));
    await click(getButton(view.querySelector('.calendar') as HTMLElement, '12 February 2024'));
    expect(input(view, 'Day').value).toBe('2024-02-12');
  });

  it('a day without a time is refused with a sentence that asks for both', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'datetime' })} onSubmit={onSubmit} />);
    await typeInto(input(view, 'Day'), '2024-02-29');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toMatch(/^Enter both a day and a time$/);
  });

  it('a moment after the latest is refused, compared by the instant', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'datetime', limits: { latest: '2024-02-29T12:00Z' } })} onSubmit={onSubmit} />);
    await typeInto(input(view, 'Day'), '2024-02-29');
    await typeInto(input(view, 'Time'), '20:30');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toMatch(/2024-02-29T12:00Z/);
  });

  it('empty is no answer', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'datetime' })} onSubmit={onSubmit} />);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({});
  });
});

describe('T-RNK-001: ranking on the fill page', () => {
  const items = (view: HTMLElement): HTMLElement[] => [...field(view).querySelectorAll<HTMLElement>('ol.ranking > li')];
  const order = (view: HTMLElement): string[] => items(view).map((li) => li.querySelector('.rank-text')?.textContent ?? '');
  const ranked = (): Form => one({ type: 'ranking', options: ['Tea', 'Coffee', 'Water'] });
  const announced = (view: HTMLElement): string => field(view).querySelector('.rank-live')?.textContent ?? '';

  it('lists the options in a numbered list, with a button up and a button down on each, and says it is not ranked yet', async () => {
    const view = await mount(<FormPage form={ranked()} onSubmit={ok} />);
    expect(order(view)).toEqual(['Tea', 'Coffee', 'Water']);
    expect(field(view).textContent).toContain('Not ranked yet');
    expect(field(view).querySelector('fieldset legend')?.textContent).toContain('Thing');
    expect(getButton(view, 'Move "Tea" up').disabled).toBe(true);
    expect(getButton(view, 'Move "Water" down').disabled).toBe(true);
    expect(getButton(view, 'Move "Tea" down').disabled).toBe(false);
  });

  it('untouched it is no answer, and a required one is refused', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={ranked()} onSubmit={onSubmit} />);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({});
    await cleanup();
    const again = await mount(<FormPage form={one({ type: 'ranking', options: ['Tea', 'Coffee', 'Water'], required: true })} onSubmit={onSubmit} />);
    onSubmit.mockClear();
    await send(again);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(again)).toBe('Please fill in this field');
  });

  it('the buttons move an option, keep the focus on the button, announce the move, and the answer holds the order', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={ranked()} onSubmit={onSubmit} />);
    await click(getButton(view, 'Move "Tea" down'));
    expect(order(view)).toEqual(['Coffee', 'Tea', 'Water']);
    expect(document.activeElement).toBe(getButton(view, 'Move "Tea" down'));
    expect(announced(view)).toBe('Tea is now number 2 of 3.');
    expect(field(view).textContent).not.toContain('Not ranked yet');
    await click(getButton(view, 'Move "Water" up'));
    expect(order(view)).toEqual(['Coffee', 'Water', 'Tea']);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: ['coffee', 'water', 'tea'] });
  });

  it('a button that reaches the end passes the focus to the other button of the same option', async () => {
    const view = await mount(<FormPage form={ranked()} onSubmit={ok} />);
    await click(getButton(view, 'Move "Coffee" down'));
    expect(order(view)).toEqual(['Tea', 'Water', 'Coffee']);
    expect(document.activeElement).toBe(getButton(view, 'Move "Coffee" up'));
  });

  it('"Keep this order" makes the listed order the answer', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={ranked()} onSubmit={onSubmit} />);
    await click(getButton(view, 'Keep this order'));
    expect(field(view).textContent).not.toContain('Not ranked yet');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: ['tea', 'coffee', 'water'] });
  });

  it('dragging an option onto another puts it there, and gives the same answer as the buttons', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={ranked()} onSubmit={onSubmit} />);
    const [tea, coffee, water] = items(view) as [HTMLElement, HTMLElement, HTMLElement];
    expect(water.draggable).toBe(true);
    await dragOnto(water, coffee);
    expect(order(view)).toEqual(['Tea', 'Water', 'Coffee']);
    await dragOnto(coffee, tea);
    expect(order(view)).toEqual(['Coffee', 'Tea', 'Water']);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: ['coffee', 'tea', 'water'] });
  });

  it('the numbers in front follow the order', async () => {
    const view = await mount(<FormPage form={ranked()} onSubmit={ok} />);
    await click(getButton(view, 'Move "Tea" down'));
    expect(items(view).map((li) => li.querySelector('.rank-number')?.textContent)).toEqual(['1', '2', '3']);
  });
});

async function dragOnto(source: HTMLElement, target: HTMLElement): Promise<void> {
  const { act } = await import('react');
  await act(async () => {
    source.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
    target.dispatchEvent(new Event('dragover', { bubbles: true, cancelable: true }));
    target.dispatchEvent(new Event('drop', { bubbles: true, cancelable: true }));
    source.dispatchEvent(new Event('dragend', { bubbles: true }));
    await Promise.resolve();
  });
}
