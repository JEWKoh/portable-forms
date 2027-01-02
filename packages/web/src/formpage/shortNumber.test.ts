import { describe, expect, it } from 'vitest';
import { shortNumber } from './shortNumber';

describe('T-SLD-003: short numbers above a thumb', () => {
  it.each([
    [0, '0'],
    [9999, '9999'],
    [10_000, '10K'],
    [12_500, '12.5K'],
    [-20_000, '-20K'],
    [1_500_000, '1.5M'],
    [2_000_000_000, '2B'],
  ])('%d is %s', (n, text) => expect(shortNumber(n, 'en')).toBe(text));

  it('a number that would lose digits stays whole while it fits, and is rounded only when it is long', () => {
    expect(shortNumber(12_345, 'en')).toBe('12345');
    expect(shortNumber(1_234_567, 'en')).toBe('1.23M');
  });
});
