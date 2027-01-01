import { describe, expect, it } from 'vitest';
import { CoreError } from './errors.js';
import { assertCleanText, findUncleanText } from './text.js';

describe('clean text (NF-SEC-03)', () => {
  it('accepts normal text, emoji pairs, and any shape of value', () => {
    expect(findUncleanText({ a: 'Hello 👍', b: ['é', '日本'], c: 3, d: null, e: true })).toBeUndefined();
    expect(() => assertCleanText('plain')).not.toThrow();
  });

  it.each([
    ['NUL', 'a\u0000b'],
    ['a lone high surrogate', 'a\uD83Db'],
    ['a lone low surrogate', 'a\uDC4Db'],
    ['a high surrogate at the end', 'abc\uD83D'],
  ])('refuses %s in a string', (_name, text) => {
    expect(findUncleanText(text)).toBe('');
    expect(() => assertCleanText(text)).toThrow(CoreError);
  });

  it('finds the bad text anywhere and names where', () => {
    expect(findUncleanText({ values: { a: ['ok', 'b\u0000'] } })).toBe('values.a[1]');
    expect(findUncleanText({ 'k\u0000ey': 'x' })).toBe('k\u0000ey');
  });

  it('the error carries E_BAD_REQUEST', () => {
    try {
      assertCleanText({ x: '\u0000' });
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(CoreError);
      expect((error as CoreError).code).toBe('E_BAD_REQUEST');
      expect((error as CoreError).problems[0]?.path).toBe('x');
    }
  });

  it('refuses a payload that is nested too deep instead of overflowing the stack', () => {
    let deep: unknown = 'x';
    for (let i = 0; i < 1000; i++) deep = [deep];
    expect(findUncleanText(deep)).toBeDefined();
  });
});
