// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setQuestionLimits, type Form } from '@portable-forms/core';
import { cleanup, click, getButton, mount, press, text, type as typeInto } from '../testing/dom';
import { buildForm, must } from '../testing/fixtures';
import { FormPage } from './FormPage';

afterEach(cleanup);

type Limits = Parameters<typeof setQuestionLimits>[2];

/** A form with one question "Thing" of the type phone or address. */
function one(type: 'phone' | 'address', options: { required?: boolean; limits?: Limits } = {}): Form {
  const built = buildForm('Lunch order', [{ label: 'Thing', type, ...(options.required ? { required: true } : {}) }]);
  return options.limits ? must(setQuestionLimits(built.form, built.ids['Thing'] ?? '', options.limits)) : built.form;
}

const ok = (): { ok: true } => ({ ok: true });
const send = (view: HTMLElement): Promise<void> => click(getButton(view, 'Send'));

/** The control a visible label names, inside the group. */
function control(view: HTMLElement, label: string): HTMLInputElement | HTMLTextAreaElement {
  const found = [...view.querySelectorAll('label')].filter((l) => text(l).replace(/ \(required\)$/, '') === label);
  if (found.length !== 1) throw new Error(`Expected one label "${label}", found ${found.length}`);
  return document.getElementById((found[0] as HTMLLabelElement).htmlFor) as HTMLInputElement;
}

/** The sentence under the field of a label, linked to it with aria-describedby. */
function mistakeOf(view: HTMLElement, label: string): string | undefined {
  const box = control(view, label);
  const ids = (box.getAttribute('aria-describedby') ?? '').split(/\s+/);
  const error = ids.map((id) => document.getElementById(id)).find((el) => el?.classList.contains('error'));
  return error?.textContent ?? undefined;
}

const options = (view: HTMLElement): string[] => [...view.querySelectorAll('[role="option"]')].map((o) => text(o));

describe('T-PHC-002 T-PHC-003: phone with a country on the fill page (F-INP-15)', () => {
  it('is one group named by the question, with the fields Country and Phone number, and the tokens', async () => {
    const view = await mount(<FormPage form={one('phone')} onSubmit={ok} />);
    const group = view.querySelector('fieldset') as HTMLElement;
    expect(text(group.querySelector('legend') as HTMLElement)).toBe('Thing');
    const country = control(view, 'Country');
    const number = control(view, 'Phone number');
    expect(country.getAttribute('role')).toBe('combobox');
    expect(country.getAttribute('autocomplete')).toBe('tel-country-code');
    expect(country.value).toBe('Singapore (+65)');
    expect(number.type).toBe('tel');
    expect(number.getAttribute('autocomplete')).toBe('tel-national');
    expect(number.inputMode).toBe('tel');
    // The country comes before the number.
    expect(country.compareDocumentPosition(number) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(view.querySelector('img, svg:not(.field-icon), .flag')).toBeNull();
  });

  it('starts with the country of the designer', async () => {
    const view = await mount(<FormPage form={one('phone', { limits: { country: 'MY' } })} onSubmit={ok} />);
    expect(control(view, 'Country').value).toBe('Malaysia (+60)');
  });

  it.each([
    ['singa', 'Singapore (+65)'],
    ['MY', 'Malaysia (+60)'],
    ['+44', 'United Kingdom (+44)'],
    ['65', 'Singapore (+65)'],
  ])('the country field finds "%s" and lists %s', async (typed, row) => {
    const view = await mount(<FormPage form={one('phone')} onSubmit={ok} />);
    await typeInto(control(view, 'Country'), typed);
    expect(options(view)).toContain(row);
  });

  it('the country field works with the arrow keys, Enter and Escape like the dropdown', async () => {
    const view = await mount(<FormPage form={one('phone')} onSubmit={ok} />);
    const country = control(view, 'Country');
    await typeInto(country, 'malay');
    expect(country.getAttribute('aria-expanded')).toBe('true');
    await press(country, 'ArrowDown');
    await press(country, 'Enter');
    expect(country.value).toBe('Malaysia (+60)');
    expect(country.getAttribute('aria-expanded')).toBe('false');
    await typeInto(country, 'zz');
    await press(country, 'Escape');
    expect(country.value).toBe('Malaysia (+60)');
  });

  it('keeps what was typed in the number box and sends the international form', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('phone')} onSubmit={onSubmit} />);
    for (const typed of ['8', '8123', '8123-4567', '(8123) 4567']) {
      await typeInto(control(view, 'Phone number'), typed);
      expect(control(view, 'Phone number').value).toBe(typed);
    }
    await typeInto(control(view, 'Phone number'), '8123 4567');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '+6581234567' });
  });

  it.each([
    ['MY', '012-345 6789', '+60123456789'],
    ['GB', '07400 123456', '+447400123456'],
    ['US', '(201) 555-0123', '+12015550123'],
    ['SG', '+65 8123 4567', '+6581234567'],
  ])('the example number of %s (%s) is sent as %s', async (country, typed, stored) => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('phone', { limits: { country } })} onSubmit={onSubmit} />);
    await typeInto(control(view, 'Phone number'), typed);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: stored });
  });

  it.each([
    ['+60 12-345 6789', 'Malaysia (+60)'],
    ['+44 7400 123456', 'United Kingdom (+44)'],
    ['+1 201 555 0123', 'United States (+1)'],
  ])('a number with a country code, %s, sets the country to %s and keeps the text', async (typed, shown) => {
    const view = await mount(<FormPage form={one('phone')} onSubmit={ok} />);
    await typeInto(control(view, 'Phone number'), typed);
    expect(control(view, 'Country').value).toBe(shown);
    expect(control(view, 'Phone number').value).toBe(typed);
  });

  it('a shared calling code keeps the chosen country', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('phone', { limits: { country: 'CA' } })} onSubmit={onSubmit} />);
    expect(control(view, 'Country').value).toBe('Canada (+1)');
    await typeInto(control(view, 'Phone number'), '+1 604 555 0199');
    expect(control(view, 'Country').value).toBe('Canada (+1)');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: '+16045550199' });
  });

  it('a change of country with a number typed keeps the text and checks it again', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('phone')} onSubmit={onSubmit} />);
    await typeInto(control(view, 'Phone number'), '8123 4567');
    await typeInto(control(view, 'Country'), 'United States');
    await press(control(view, 'Country'), 'Enter');
    expect(control(view, 'Country').value).toBe('United States (+1)');
    expect(control(view, 'Phone number').value).toBe('8123 4567');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistakeOf(view, 'Phone number')).toBe('Enter a number like (201) 555-0123');
  });

  it('a wrong number shows the message of its country under the number box, in red, linked to it', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('phone')} onSubmit={onSubmit} />);
    await typeInto(control(view, 'Phone number'), 'abc');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistakeOf(view, 'Phone number')).toBe('Enter a number like 8123 4567');
    expect(control(view, 'Phone number').getAttribute('aria-invalid')).toBe('true');
    expect(control(view, 'Country').getAttribute('aria-invalid')).toBeNull();
  });

  it('a number of the wrong length is refused, and the mistake goes when it is right', async () => {
    const view = await mount(<FormPage form={one('phone')} onSubmit={ok} />);
    await typeInto(control(view, 'Phone number'), '8123 456');
    await send(view);
    expect(mistakeOf(view, 'Phone number')).toBe('Enter a number like 8123 4567');
    await typeInto(control(view, 'Phone number'), '8123 4567');
    expect(mistakeOf(view, 'Phone number')).toBeUndefined();
  });

  it('a required phone with nothing typed says so under the number box', async () => {
    const view = await mount(<FormPage form={one('phone', { required: true })} onSubmit={ok} />);
    await send(view);
    expect(mistakeOf(view, 'Phone number')).toBe('Please fill in this field');
  });

  it('a phone that is not required and empty is no answer', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('phone')} onSubmit={onSubmit} />);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({});
  });

  it('text that looks like code stays text', async () => {
    const view = await mount(<FormPage form={one('phone')} onSubmit={ok} />);
    await typeInto(control(view, 'Phone number'), '<img src=x onerror=1>');
    await send(view);
    expect(mistakeOf(view, 'Phone number')).toBe('Enter a number like 8123 4567');
    expect(view.querySelector('img')).toBeNull();
  });
});

/** Chooses a country in the searchable country field, as a person does: types the name and presses Enter. */
async function choose(view: HTMLElement, name: string): Promise<void> {
  await typeInto(control(view, 'Country'), name);
  await press(control(view, 'Country'), 'Enter');
}

const SG_LABELS = ['Country', 'Block or house number and street', 'Unit number, optional', 'Building name, optional', 'Postal code'];

describe('T-ADR-002: address on the fill page (F-INP-16), built around its country (D-52)', () => {
  it('is one group with a visible label for each part, the Country first, and the tokens and keyboards of Singapore', async () => {
    const view = await mount(<FormPage form={one('address')} onSubmit={ok} />);
    const group = view.querySelector('fieldset') as HTMLElement;
    expect(text(group.querySelector('legend') as HTMLElement)).toBe('Thing');
    expect([...group.querySelectorAll('label')].map((l) => text(l))).toEqual(SG_LABELS);
    const country = control(view, 'Country');
    expect(country.getAttribute('role')).toBe('combobox');
    expect(country.getAttribute('autocomplete')).toBe('country');
    expect(country.value).toBe('Singapore (+65)');
    const lines = control(view, 'Block or house number and street');
    expect(lines.getAttribute('autocomplete')).toBe('address-line1');
    expect(lines.inputMode).toBe('text');
    expect(control(view, 'Unit number, optional').getAttribute('autocomplete')).toBe('address-line2');
    expect(control(view, 'Building name, optional').getAttribute('autocomplete')).toBe('off');
    const postal = control(view, 'Postal code');
    expect(postal.getAttribute('autocomplete')).toBe('postal-code');
    expect(postal.inputMode).toBe('numeric');
  });

  it('starts with the start country of the designer, and another country shows one box of lines with its help and an optional postal code', async () => {
    const view = await mount(<FormPage form={one('address', { limits: { country: 'MY' } })} onSubmit={ok} />);
    const group = view.querySelector('fieldset') as HTMLElement;
    expect([...group.querySelectorAll('label')].map((l) => text(l))).toEqual(['Country', 'Address', 'Postal code, optional']);
    expect(control(view, 'Country').value).toBe('Malaysia (+60)');
    const lines = control(view, 'Address');
    expect(lines.tagName).toBe('TEXTAREA');
    expect(lines.getAttribute('autocomplete')).toBe('street-address');
    expect(lines.getAttribute('aria-describedby')?.split(/\s+/).map((id) => document.getElementById(id)?.textContent)).toContain('as you would write it on an envelope');
    expect(control(view, 'Postal code, optional').getAttribute('autocomplete')).toBe('postal-code');
    expect(control(view, 'Postal code, optional').inputMode).toBe('text');
  });

  it('the old kind of a question is ignored: the country field starts in Singapore', async () => {
    const old = one('address');
    const id = Object.keys(old.items)[0] as string;
    const form = { ...old, items: { ...old.items, [id]: { ...old.items[id], addressKind: 'any' } } } as Form;
    const view = await mount(<FormPage form={form} onSubmit={ok} />);
    expect(control(view, 'Country').value).toBe('Singapore (+65)');
    expect([...view.querySelectorAll('fieldset label')].map((l) => text(l))).toEqual(SG_LABELS);
  });

  it('the country of an address is found by name, short name and calling code, like the phone, and shows no flag', async () => {
    const view = await mount(<FormPage form={one('address')} onSubmit={ok} />);
    await typeInto(control(view, 'Country'), 'Malay');
    expect(options(view)).toContain('Malaysia (+60)');
    await typeInto(control(view, 'Country'), 'GB');
    expect(options(view)[0]).toBe('United Kingdom (+44)');
    expect(view.querySelector('img, svg:not(.field-icon), .flag')).toBeNull();
  });

  it('a required Singapore address with every part empty marks the street and the postal code only', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('address', { required: true })} onSubmit={onSubmit} />);
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistakeOf(view, 'Block or house number and street')).toBe('Please fill in this field');
    expect(mistakeOf(view, 'Postal code')).toBe('Please fill in this field');
    expect(mistakeOf(view, 'Country')).toBeUndefined();
    expect(mistakeOf(view, 'Unit number, optional')).toBeUndefined();
    expect(mistakeOf(view, 'Building name, optional')).toBeUndefined();
    expect(control(view, 'Postal code').getAttribute('aria-invalid')).toBe('true');
    expect(control(view, 'Unit number, optional').getAttribute('aria-invalid')).toBeNull();
    expect(view.querySelectorAll('.error')).toHaveLength(2);
  });

  it('a required address of another country with nothing typed marks the address only', async () => {
    const view = await mount(<FormPage form={one('address', { required: true, limits: { country: 'GB' } })} onSubmit={ok} />);
    await send(view);
    expect(mistakeOf(view, 'Address')).toBe('Please fill in this field');
    expect(mistakeOf(view, 'Postal code, optional')).toBeUndefined();
    expect(view.querySelectorAll('.error')).toHaveLength(1);
  });

  it('each part missing is named under its own field, and the mistake goes when the part is given', async () => {
    const view = await mount(<FormPage form={one('address', { required: true })} onSubmit={ok} />);
    await typeInto(control(view, 'Block or house number and street'), '12 Example Road');
    await send(view);
    expect(mistakeOf(view, 'Block or house number and street')).toBeUndefined();
    expect(mistakeOf(view, 'Postal code')).toBe('Please fill in this field');
    await typeInto(control(view, 'Postal code'), '123456');
    expect(mistakeOf(view, 'Postal code')).toBeUndefined();
  });

  it('sends one object with the country, and the postal code of Singapore without its space', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('address', { required: true })} onSubmit={onSubmit} />);
    await typeInto(control(view, 'Block or house number and street'), '12 Example Road');
    await typeInto(control(view, 'Postal code'), '123 456');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: { country: 'SG', lines: '12 Example Road', postalCode: '123456' } });
  });

  it('sends every part that was filled', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('address')} onSubmit={onSubmit} />);
    await typeInto(control(view, 'Block or house number and street'), '12 Example Road');
    await typeInto(control(view, 'Unit number, optional'), '#03-45');
    await typeInto(control(view, 'Building name, optional'), 'Sample Court');
    await typeInto(control(view, 'Postal code'), '123456');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: { country: 'SG', lines: '12 Example Road', unit: '#03-45', building: 'Sample Court', postalCode: '123456' } });
  });

  it('only the start country is no answer, and a part typed next to it makes the answer that must be complete', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('address')} onSubmit={onSubmit} />);
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({});
    onSubmit.mockClear();
    await typeInto(control(view, 'Unit number, optional'), '#03-45');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistakeOf(view, 'Block or house number and street')).toBe('Please fill in this field');
    expect(mistakeOf(view, 'Postal code')).toBe('Please fill in this field');
    expect(mistakeOf(view, 'Unit number, optional')).toBeUndefined();
  });

  it('another country than the start country typed alone is an answer that must be complete', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('address')} onSubmit={onSubmit} />);
    await choose(view, 'Malaysia');
    await send(view);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(mistakeOf(view, 'Address')).toBe('Please fill in this field');
  });

  it('choosing the start country again with nothing else typed is no answer again', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('address')} onSubmit={onSubmit} />);
    await choose(view, 'Malaysia');
    await choose(view, 'Singapore');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({});
  });

  it('a postal code of the wrong shape says so under the postal code', async () => {
    const view = await mount(<FormPage form={one('address')} onSubmit={ok} />);
    await typeInto(control(view, 'Block or house number and street'), '12 Example Road');
    await typeInto(control(view, 'Postal code'), '12A456');
    await send(view);
    expect(mistakeOf(view, 'Postal code')).toBe('Enter a postal code of 6 digits');
  });

  it('changing the country keeps the lines and the postal code that were typed, and the unit and the building come back with Singapore', async () => {
    const view = await mount(<FormPage form={one('address')} onSubmit={ok} />);
    await typeInto(control(view, 'Block or house number and street'), '12 Example Road');
    await typeInto(control(view, 'Unit number, optional'), '#03-45');
    await typeInto(control(view, 'Building name, optional'), 'Sample Court');
    await typeInto(control(view, 'Postal code'), '123456');
    await choose(view, 'Malaysia');
    expect([...view.querySelectorAll('fieldset label')].map((l) => text(l))).toEqual(['Country', 'Address', 'Postal code, optional']);
    expect(control(view, 'Address').value).toBe('12 Example Road');
    expect(control(view, 'Postal code, optional').value).toBe('123456');
    await choose(view, 'Singapore');
    expect([...view.querySelectorAll('fieldset label')].map((l) => text(l))).toEqual(SG_LABELS);
    expect(control(view, 'Block or house number and street').value).toBe('12 Example Road');
    expect(control(view, 'Unit number, optional').value).toBe('#03-45');
    expect(control(view, 'Building name, optional').value).toBe('Sample Court');
    expect(control(view, 'Postal code').value).toBe('123456');
  });

  it('the unit and the building are not sent for another country, and the answer holds that country', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('address', { required: true })} onSubmit={onSubmit} />);
    await typeInto(control(view, 'Block or house number and street'), '12 Example Road');
    await typeInto(control(view, 'Unit number, optional'), '#03-45');
    await typeInto(control(view, 'Building name, optional'), 'Sample Court');
    await typeInto(control(view, 'Postal code'), '123456');
    await choose(view, 'Malaysia');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: { country: 'MY', lines: '12 Example Road', postalCode: '123456' } });
  });

  it('another country: the answer is the object, with the lines in one box and the postal code as typed', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('address', { required: true, limits: { country: 'GB' } })} onSubmit={onSubmit} />);
    await typeInto(control(view, 'Address'), '1 Example Lane\nSampleton');
    await typeInto(control(view, 'Postal code, optional'), 'AB1 2CD');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: { country: 'GB', lines: '1 Example Lane\nSampleton', postalCode: 'AB1 2CD' } });
  });

  it('the postal code of another country is optional and may be left out', async () => {
    const onSubmit = vi.fn(ok);
    const view = await mount(<FormPage form={one('address', { required: true, limits: { country: 'GB' } })} onSubmit={onSubmit} />);
    await typeInto(control(view, 'Address'), '1 Example Lane');
    await send(view);
    expect(onSubmit).toHaveBeenCalledWith({ thing: { country: 'GB', lines: '1 Example Lane' } });
  });

  it('more than 5 lines and a text over its fixed most are refused under the address', async () => {
    const view = await mount(<FormPage form={one('address', { limits: { country: 'GB' } })} onSubmit={ok} />);
    await typeInto(control(view, 'Address'), '1\n2\n3\n4\n5\n6');
    await send(view);
    expect(mistakeOf(view, 'Address')).toBe('Use at most 5 lines in total');
    await typeInto(control(view, 'Address'), 'x'.repeat(501));
    await send(view);
    expect(mistakeOf(view, 'Address')).toBe('Use at most 500 characters here');
  });

  it('a part over its fixed most is refused under its own field', async () => {
    const view = await mount(<FormPage form={one('address')} onSubmit={ok} />);
    await typeInto(control(view, 'Block or house number and street'), 'x'.repeat(201));
    await typeInto(control(view, 'Building name, optional'), '<script>window.__ran=1</script>');
    await typeInto(control(view, 'Postal code'), '123456');
    await send(view);
    expect(mistakeOf(view, 'Block or house number and street')).toBe('Use at most 200 characters here');
    expect(mistakeOf(view, 'Building name, optional')).toBeUndefined();
    expect(view.querySelector('script')).toBeNull();
  });

  it('says nothing about whether the address exists and offers no search', async () => {
    const view = await mount(<FormPage form={one('address')} onSubmit={ok} />);
    expect(text(view)).not.toMatch(/verif|exists|search for/i);
    expect(view.querySelector('a')).toBeNull();
  });
});

describe('T-SUG-004: what the designer lets the browser fill in (F-SUG-02)', () => {
  it('a short text has the token only when the designer set it', async () => {
    const { form, ids } = buildForm('Lunch order', [{ label: 'Name', type: 'shortText' }, { label: 'Dish', type: 'shortText' }]);
    const view = await mount(<FormPage form={must(setQuestionLimits(form, ids['Name'] ?? '', { purpose: 'name' }))} onSubmit={ok} />);
    expect(control(view, 'Name').getAttribute('autocomplete')).toBe('name');
    expect(control(view, 'Dish').getAttribute('autocomplete')).toBe('off');
  });
});
