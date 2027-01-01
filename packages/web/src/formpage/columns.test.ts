import { describe, expect, it } from 'vitest';
import { columnClass } from './columns';

describe('options in columns (F-FIL-07)', () => {
  it('T-FIL-009: a column is wide enough for the longest option', () => {
    expect(columnClass(['Male', 'Female', 'Unknown'])).toBe('choices in-columns letters-8');
    expect(columnClass(['Monday', 'Friday evening'])).toBe('choices in-columns letters-18');
  });

  it('T-FIL-009: wide signs count as two letters', () => {
    expect(columnClass(['\u5973', '\u4e0d\u77e5\u9053\u4e0d\u77e5'])).toBe('choices in-columns letters-12');
  });

  it('T-FIL-009: with one long option all stand one below the other', () => {
    expect(columnClass(['Yes', 'No, and I would like somebody to call me'])).toBe('choices');
  });
});
