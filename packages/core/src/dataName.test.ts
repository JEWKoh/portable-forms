import { describe, expect, it } from 'vitest';
import { deriveDataName } from './dataName.js';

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
});
