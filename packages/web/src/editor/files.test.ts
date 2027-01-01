import { describe, expect, it } from 'vitest';
import { fileNameFor } from './files';

describe('file name from the title (F-IMP-01 R3)', () => {
  it('T-IMP-001: letters, digits, - and _ stay, everything else becomes one dash', () => {
    expect(fileNameFor('Event feedback', '.json')).toBe('Event-feedback.json');
    expect(fileNameFor('Lunch order: week 3 / "final"', '.json')).toBe('Lunch-order-week-3-final.json');
    expect(fileNameFor('a_b-c', '.csv')).toBe('a_b-c.csv');
  });

  it('T-IMP-001: no path, no dots, no control characters, no long names, and a title with no letters has a fallback', () => {
    for (const title of ['../../etc/passwd', '..\\x', 'a\u0000b\nc', '\u202Eevil', 'x'.repeat(500)]) {
      const name = fileNameFor(title, '.json');
      expect(name, title).toMatch(/^[A-Za-z0-9_-]{1,80}\.json$/);
    }
    expect(fileNameFor('日本語', '.json')).toBe('form.json');
    expect(fileNameFor('', '.json')).toBe('form.json');
    expect(fileNameFor('---', '.json')).toBe('form.json');
  });
});
