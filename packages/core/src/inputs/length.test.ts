import { describe, expect, it } from 'vitest';
import { codePoints, lengthHint, lengthMessage, lengthProblem } from './length.js';

describe('counting characters by code points (D-38)', () => {
  it('T-LIM-002: plain text counts one per character, and nothing counts zero', () => {
    expect(codePoints('')).toBe(0);
    expect(codePoints('abc')).toBe(3);
    expect(codePoints('naïve')).toBe(5);
  });

  it('T-LIM-002: an emoji is one character, also one made of two code units', () => {
    expect(codePoints('😀')).toBe(1);
    expect(codePoints('😀😀😀')).toBe(3);
    expect(codePoints('a😀b')).toBe(3);
    expect('😀'.length).toBe(2);
  });

  it('T-LIM-002: a lone surrogate counts one and a long text is counted without trouble', () => {
    expect(codePoints('\ud83d')).toBe(1);
    expect(codePoints('x'.repeat(200000))).toBe(200000);
    expect(codePoints('😀'.repeat(50000))).toBe(50000);
  });
});

describe('the verdict on a length', () => {
  it('T-LIM-002: inside the limits there is no problem', () => {
    expect(lengthProblem('abc', { min: 3, max: 10 })).toBeUndefined();
    expect(lengthProblem('abcdefghij', { min: 3, max: 10 })).toBeUndefined();
    expect(lengthProblem('anything at all', {})).toBeUndefined();
    expect(lengthProblem('😀😀😀', { max: 3 })).toBeUndefined();
  });

  it('T-LIM-002: over the most says by how much', () => {
    expect(lengthProblem('abcdefghijkl', { min: 3, max: 10 })).toEqual({ kind: 'over', by: 2 });
    expect(lengthProblem('😀😀😀😀', { max: 3 })).toEqual({ kind: 'over', by: 1 });
  });

  it('T-LIM-002: under the fewest says by how much', () => {
    expect(lengthProblem('a', { min: 3, max: 10 })).toEqual({ kind: 'under', by: 2 });
    expect(lengthProblem('ab', { min: 3 })).toEqual({ kind: 'under', by: 1 });
  });
});

describe('the sentences of a length problem', () => {
  it('T-LIM-002: too many, singular and plural', () => {
    expect(lengthMessage({ kind: 'over', by: 1 })).toBe('Your answer is 1 character too long');
    expect(lengthMessage({ kind: 'over', by: 2 })).toBe('Your answer is 2 characters too long');
  });

  it('T-LIM-002: more needed, singular and plural', () => {
    expect(lengthMessage({ kind: 'under', by: 1 })).toBe('Your answer is 1 character too short');
    expect(lengthMessage({ kind: 'under', by: 3 })).toBe('Your answer is 3 characters too short');
  });

  it('T-LIM-003: the hint before typing follows the limits the designer set', () => {
    expect(lengthHint({ max: 100 }, 500)).toBe('At most 100 characters');
    expect(lengthHint({ min: 3 }, 500)).toBe('At least 3 characters');
    expect(lengthHint({ min: 3, max: 100 }, 500)).toBe('Between 3 and 100 characters');
  });

  it('T-LIM-003: without limits of the designer there is no hint, the cap alone is not said', () => {
    expect(lengthHint({}, 500)).toBeUndefined();
  });
});
