import { describe, expect, it } from 'vitest';
import { deriveDataName, deriveOptionValue } from './dataName.js';

describe('data names', () => {
  it.each([
    ['Main dish', 'main_dish'],
    ['  Your E-mail address?  ', 'your_e_mail_address'],
    ['Café crème', 'cafe_creme'],
    ['2nd helping', 'q_2nd_helping'],
    ['日本語', 'question'],
    ['', 'question'],
  ])('%j becomes %j', (label, expected) => {
    expect(deriveDataName(label, new Set())).toBe(expected);
  });

  it('T-QST-003: a taken name gets a number', () => {
    expect(deriveDataName('Name', new Set(['name']))).toBe('name_2');
    expect(deriveDataName('Name', new Set(['name', 'name_2']))).toBe('name_3');
  });

  it('stays within 64 characters and the pattern, even with a suffix', () => {
    const long = 'a'.repeat(200);
    const first = deriveDataName(long, new Set());
    const second = deriveDataName(long, new Set([first]));
    for (const name of [first, second]) expect(name).toMatch(/^[a-z][a-z0-9_]{0,63}$/);
    expect(second).not.toBe(first);
  });

  it.each([
    ['18 or over', '18_or_over'],
    ['Under 18', 'under_18'],
    ['  Café crème!  ', 'cafe_creme'],
    ['日本語', 'option'],
    ['', 'option'],
  ])('T-QST-012: the option value of %j is %j and may start with a digit', (label, expected) => {
    expect(deriveOptionValue(label, new Set())).toBe(expected);
  });

  it('T-QST-012: a taken option value gets a number, and the value stays within the pattern', () => {
    expect(deriveOptionValue('Yes', new Set(['yes']))).toBe('yes_2');
    expect(deriveOptionValue('Yes', new Set(['yes', 'yes_2']))).toBe('yes_3');
    const long = deriveOptionValue('9'.repeat(200), new Set());
    expect(long).toMatch(/^[a-z0-9][a-z0-9_]{0,63}$/);
    expect(deriveOptionValue('9'.repeat(200), new Set([long]))).toMatch(/^[a-z0-9][a-z0-9_]{0,63}$/);
  });
});
