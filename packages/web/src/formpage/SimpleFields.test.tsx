// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { editQuestion, setQuestionLimits, type Form, type InputType } from '@portable-forms/core';
import { cleanup, click, getButton, mount, press, text, type as typeInto } from '../testing/dom';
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
const box = (view: HTMLElement): HTMLInputElement => field(view).querySelector('input') as HTMLInputElement;
const mistake = (view: HTMLElement): string => field(view).querySelector('.error')?.textContent ?? '';
const ok = (): { ok: true } => ({ ok: true });

async function send(view: HTMLElement): Promise<void> {
  await click(getButton(view, 'Send'));
}

describe('T-PHN-001: phone on the fill page', () => {
  const number = (view: HTMLElement): HTMLInputElement => field(view).querySelector('input[type="tel"]') as HTMLInputElement;

  it('is a phone box that the phone keyboard knows, after the country field, in a group with the question as its name', async () => {
    const view = await mount(<FormPage form={one({ type: 'phone' })} onSubmit={ok} />);
    expect(number(view).autocomplete).toBe('tel-national');
    expect(number(view).inputMode).toBe('tel');
    expect(field(view).querySelector('legend')?.textContent).toBe('Thing');
  });

  it('sends the digits without what was typed between them', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'phone' })} onSubmit={onSubmit} />);
    await typeInto(number(view), '+65 6123-4567');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '+6561234567' });
  });

  it('a wrong phone stands in red under the field, in a sentence that names a phone number, and nothing is sent', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'phone' })} onSubmit={onSubmit} />);
    await typeInto(number(view), 'abc');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toBe('Enter a phone number for Singapore, like 8123 4567.');
    expect(mistake(view)).not.toMatch(/email/i);
    expect(number(view).getAttribute('aria-invalid')).toBe('true');
    expect(number(view).getAttribute('aria-describedby')).toContain(field(view).querySelector('.error')?.id);
  });
});

describe('T-URL-001: web address on the fill page', () => {
  it('is a web address box, and javascript: data: and file: are refused with a sentence', async () => {
    for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'file:///etc/passwd', 'https://']) {
      const onSubmit = vi.fn(ok);
      const view = await mount(<FormPage form={one({ type: 'url' })} onSubmit={onSubmit} />);
      expect(box(view).type).toBe('url');
      await typeInto(box(view), bad);
      await send(view);
      expect(onSubmit, bad).not.toHaveBeenCalled();
      expect(mistake(view), bad).toMatch(/web address that starts with http:\/\/ or https:\/\//);
      await cleanup();
    }
  });

  it('a good address is sent as typed and the page has no link in it', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'url' })} onSubmit={onSubmit} />);
    await typeInto(box(view), 'https://example.org/a?b=1');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: 'https://example.org/a?b=1' });
    expect(view.querySelector('a')).toBeNull();
  });
});

describe('T-NUM-001: number on the fill page', () => {
  const limits = { unit: 'SGD', min: '0', max: '1000', decimals: 2 };

  it('says the range before typing, and the unit stands beside the box', async () => {
    const view = await mount(<FormPage form={one({ type: 'number', limits })} onSubmit={ok} />);
    expect(field(view).querySelector('.hint')?.textContent).toBe('Between 0 and 1000, up to 2 decimals');
    expect(field(view).querySelector('.unit')?.textContent).toBe('SGD');
    expect(box(view).getAttribute('aria-describedby')).toContain(field(view).querySelector('.unit')?.id);
    expect(box(view).inputMode).toBe('decimal');
  });

  it('a question with no limits shows no hint and no unit', async () => {
    const view = await mount(<FormPage form={one({ type: 'number' })} onSubmit={ok} />);
    expect(field(view).querySelector('.hint')).toBeNull();
    expect(field(view).querySelector('.unit')).toBeNull();
  });

  it.each([
    ['1e5', /digits only/],
    ['abc', /digits only/],
    ['-1', /at least 0/i],
    ['1000.01', /at most 1000/i],
    ['1.234', /2 decimals/i],
  ])('%j is refused with a sentence under the field', async (typed, message) => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'number', limits })} onSubmit={onSubmit} />);
    await typeInto(box(view), typed);
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toMatch(message);
  });

  it('a good number is sent as text with a dot', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'number', limits })} onSubmit={onSubmit} />);
    await typeInto(box(view), '12.50');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '12.50' });
  });
});

describe('T-NUM-002: comma or dot by the language of the browser', () => {
  it.each([
    ['de', '12,5', '12.5'],
    ['en', '12.5', '12.5'],
    ['en', '1,234.5', '1234.5'],
    ['fr', '1 234,5', '1234.5'],
  ])('in %s %j is sent as %j', async (locale, typed, sent) => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'number' })} locale={locale} onSubmit={onSubmit} />);
    await typeInto(box(view), typed);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: sent });
  });

  it.each([
    ['en', '1,234'],
    ['de', '1.234'],
  ])('in %s %j is doubtful: the page asks which number is meant, and Send waits for the answer', async (locale, typed) => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'number' })} locale={locale} onSubmit={onSubmit} />);
    await typeInto(box(view), typed);
    const ask = field(view).querySelector('[role="group"]') as HTMLElement;
    expect(ask.getAttribute('aria-label')).toBe('Which number do you mean?');
    expect([...ask.querySelectorAll('button')].map((b) => text(b))).toEqual(['1234', '1.234']);
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toBe('Choose which number you mean.');
  });

  it('choosing one of the two readings settles it, and what is sent has a dot', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'number' })} locale="en" onSubmit={onSubmit} />);
    await typeInto(box(view), '1,234');
    await click(getButton(view, '1.234'));
    expect(field(view).querySelector('[role="group"]')).toBeNull();
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '1.234' });
  });

  it('typing again after a choice asks again', async () => {
    const view = await mount(<FormPage form={one({ type: 'number' })} locale="en" onSubmit={ok} />);
    await typeInto(box(view), '1,234');
    await click(getButton(view, '1234'));
    await typeInto(box(view), '2,345');
    expect(field(view).querySelector('[role="group"]')).not.toBeNull();
  });
});

describe('T-YNO-001: yes/no on the fill page', () => {
  it('is two radio buttons, Yes and No, none chosen at first', async () => {
    const view = await mount(<FormPage form={one({ type: 'yesNo' })} onSubmit={ok} />);
    const radios = [...field(view).querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios.map((r) => text(r.closest('label') as HTMLElement))).toEqual(['Yes', 'No']);
    expect(radios.every((r) => !r.checked)).toBe(true);
    expect(field(view).querySelector('fieldset legend')?.textContent).toBe('Thing');
  });

  it('sends yes or no', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'yesNo' })} onSubmit={onSubmit} />);
    await click(field(view).querySelectorAll<HTMLInputElement>('input')[1] as HTMLElement);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: 'no' });
  });

  it('a required yes/no without an answer says so under the field', async () => {
    const view = await mount(<FormPage form={one({ type: 'yesNo', required: true })} onSubmit={ok} />);
    await send(view);
    expect(mistake(view)).toBe('This field is required.');
  });
});

describe('T-DRP-001: dropdown with search', () => {
  const CITIES = ['Berlin', 'Bergen', 'Bern', 'Bonn', 'Bremen', 'Hamburg', 'Hannover', 'Kiel', 'Munich', 'Essen'];
  const setup = (): Form => one({ type: 'dropdown', options: CITIES });
  const combo = (view: HTMLElement): HTMLInputElement => field(view).querySelector('[role="combobox"]') as HTMLInputElement;
  const listed = (view: HTMLElement): string[] => [...view.querySelectorAll('[role="option"]')].map((o) => text(o));

  it('is a combobox with a label, closed at first', async () => {
    const view = await mount(<FormPage form={setup()} onSubmit={ok} />);
    expect(combo(view).getAttribute('aria-expanded')).toBe('false');
    expect(combo(view).getAttribute('aria-autocomplete')).toBe('list');
    expect(field(view).querySelector('label')?.getAttribute('for')).toBe(combo(view).id);
    expect(view.querySelector('[role="listbox"]')).toBeNull();
  });

  it('typing lists only the options that contain the letters', async () => {
    const view = await mount(<FormPage form={setup()} onSubmit={ok} />);
    await typeInto(combo(view), 'ber');
    expect(combo(view).getAttribute('aria-expanded')).toBe('true');
    expect(listed(view)).toEqual(['Berlin', 'Bergen', 'Bern']);
    await typeInto(combo(view), 'zzz');
    expect(listed(view)).toEqual([]);
    expect(text(view.querySelector('[role="listbox"]') as HTMLElement)).toContain('No option matches');
  });

  it('the arrow keys move, Enter chooses, and the answer is the value of the option', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={setup()} onSubmit={onSubmit} />);
    await typeInto(combo(view), 'ber');
    await press(combo(view), 'ArrowDown');
    await press(combo(view), 'ArrowDown');
    const active = combo(view).getAttribute('aria-activedescendant');
    expect(text(document.getElementById(active ?? '') as HTMLElement)).toBe('Bergen');
    expect(document.getElementById(active ?? '')?.getAttribute('aria-selected')).toBe('true');
    await press(combo(view), 'Enter');
    expect(combo(view).value).toBe('Bergen');
    expect(combo(view).getAttribute('aria-expanded')).toBe('false');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: 'bergen' });
  });

  it('Enter in the box does not send the form', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={setup()} onSubmit={onSubmit} />);
    await typeInto(combo(view), 'kiel');
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    combo(view).dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it('Escape closes the list and puts back the text of the choice', async () => {
    const view = await mount(<FormPage form={setup()} onSubmit={ok} />);
    await typeInto(combo(view), 'kie');
    await press(combo(view), 'Enter');
    await typeInto(combo(view), 'xyz');
    await press(combo(view), 'Escape');
    expect(combo(view).getAttribute('aria-expanded')).toBe('false');
    expect(combo(view).value).toBe('Kiel');
  });

  it('a click on an option chooses it', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={setup()} onSubmit={onSubmit} />);
    await typeInto(combo(view), 'mun');
    await click(view.querySelector('[role="option"]') as HTMLElement);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: 'munich' });
  });

  it('text that is no option is not an answer, and a required dropdown says so', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'dropdown', options: CITIES, required: true })} onSubmit={onSubmit} />);
    await typeInto(combo(view), 'Ber');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toBe('This field is required.');
  });
});

describe('T-RAT-001: star rating on the fill page', () => {
  it('is a group of radio buttons named by their stars, none chosen at first', async () => {
    const view = await mount(<FormPage form={one({ type: 'rating', limits: { stars: 4 } })} onSubmit={ok} />);
    const radios = [...field(view).querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios).toHaveLength(4);
    expect(radios.map((r) => text(r.closest('label') as HTMLElement))).toEqual(['★1 star', '★2 stars', '★3 stars', '★4 stars']);
    expect(radios.every((r) => !r.checked)).toBe(true);
  });

  it('five stars are the default, and the answer is the number of the star', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'rating' })} onSubmit={onSubmit} />);
    const radios = [...field(view).querySelectorAll<HTMLInputElement>('input[type="radio"]')];
    expect(radios).toHaveLength(5);
    await click(radios[3] as HTMLElement);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '4' });
  });

  it('the stars up to the chosen one are marked, and the mark is not only a colour', async () => {
    const view = await mount(<FormPage form={one({ type: 'rating' })} onSubmit={ok} />);
    await click(field(view).querySelectorAll<HTMLInputElement>('input')[2] as HTMLElement);
    expect([...field(view).querySelectorAll('label.star')].map((l) => l.classList.contains('on'))).toEqual([true, true, true, false, false]);
  });
});

describe('T-AGR-001: "I agree" on the fill page', () => {
  it('is one box that is never ticked in advance', async () => {
    const view = await mount(<FormPage form={one({ type: 'agree', required: true })} onSubmit={ok} />);
    expect(box(view).type).toBe('checkbox');
    expect(box(view).checked).toBe(false);
    expect(box(view).closest('label')?.textContent).toContain('Thing');
  });

  it('a required box that is not ticked is refused with a red sentence under it', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'agree', required: true })} onSubmit={onSubmit} />);
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistake(view)).toBe('Tick the box to agree.');
  });

  it('a ticked box sends true, and ticking and unticking sends nothing', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one({ type: 'agree' })} onSubmit={onSubmit} />);
    await click(box(view));
    await send(view);
    expect(onSubmit).toHaveBeenLastCalledWith({ thing: 'true' });
    await click(box(view));
    await send(view);
    expect(onSubmit).toHaveBeenLastCalledWith({});
  });

  it('the first values of a draft tick the box only when they say so', async () => {
    const view = await mount(<FormPage form={one({ type: 'agree' })} initialValues={{ thing: 'true' }} onSubmit={ok} />);
    expect(box(view).checked).toBe(true);
  });
});

describe('T-SEC-010: text that looks like code stays text', () => {
  it('a unit, a label and a help text with markup are shown as text', async () => {
    const built = buildForm('Lunch order', [{ label: '<img src=x onerror=alert(1)>', type: 'number' }]);
    const id = built.ids['<img src=x onerror=alert(1)>'] ?? '';
    const form = must(setQuestionLimits(must(editQuestion(built.form, id, { help: '<script>alert(1)</script>' })), id, { unit: '<b>&"' }));
    const view = await mount(<FormPage form={form} onSubmit={ok} />);
    expect(view.querySelector('img, script, b')).toBeNull();
    expect(field(view).querySelector('.unit')?.textContent).toBe('<b>&"');
    expect(text(view)).toContain('<script>alert(1)</script>');
  });
});
