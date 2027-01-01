import { describe, expect, it } from 'vitest';
import { TEXT_CAPS, textLimitProblem } from './limits.js';

describe('the caps of the text inputs (D-37)', () => {
  it('T-LIM-001: short text takes 500 characters and the message box 5000', () => {
    expect(TEXT_CAPS).toEqual({ shortText: 500, longText: 5000 });
  });
});

describe('textLimitProblem', () => {
  it.each([
    ['shortText', undefined, undefined],
    ['shortText', 3, 100],
    ['shortText', 1, 1],
    ['shortText', undefined, 500],
    ['shortText', 500, 500],
    ['longText', undefined, 5000],
    ['longText', 3, 1200],
  ] as const)('T-LIM-001: %s min %s max %s is fine', (type, min, max) => {
    expect(textLimitProblem(type, min, max)).toBeUndefined();
  });

  it.each([
    ['shortText', 10, 5, 'The fewest cannot be above the most.'],
    ['shortText', 600, undefined, 'The fewest cannot be above 500.'],
    ['shortText', undefined, 600, 'The most cannot be above 500.'],
    ['shortText', undefined, 501, 'The most cannot be above 500.'],
    ['shortText', undefined, 0, 'The most must be at least 1.'],
    ['longText', undefined, 5001, 'The most cannot be above 5000.'],
    ['longText', 5001, undefined, 'The fewest cannot be above 5000.'],
  ] as const)('T-LIM-005: %s min %s max %s says "%s"', (type, min, max, sentence) => {
    expect(textLimitProblem(type, min, max)).toBe(sentence);
  });

  it('T-LIM-001: a number that is not a whole number gets a sentence', () => {
    expect(textLimitProblem('shortText', 2.5, undefined)).toEqual(expect.any(String));
    expect(textLimitProblem('shortText', undefined, Number.NaN)).toEqual(expect.any(String));
    expect(textLimitProblem('shortText', '3', undefined)).toEqual(expect.any(String));
  });

  it('T-LIM-001: the other inputs have no character limits', () => {
    for (const type of ['email', 'radio', 'checkboxes']) {
      expect(textLimitProblem(type, 1, undefined), type).toEqual(expect.any(String));
      expect(textLimitProblem(type, undefined, 10), type).toEqual(expect.any(String));
      expect(textLimitProblem(type, undefined, undefined), type).toBeUndefined();
    }
  });
});
