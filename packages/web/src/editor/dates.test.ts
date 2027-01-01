import { afterEach, describe, expect, it } from 'vitest';
import { isoToLocalInput, localInputToIso } from './dates';

const zone = process.env['TZ'];
afterEach(() => {
  if (zone === undefined) delete process.env['TZ'];
  else process.env['TZ'] = zone;
});

describe('closing date in the time of the browser (F-CLS-01 R1)', () => {
  it('T-CLS-004: a time stored in UTC shows in the time of the browser, at UTC+8', () => {
    process.env['TZ'] = 'Asia/Singapore';
    expect(isoToLocalInput('2028-03-01T17:00:00.000Z')).toBe('2028-03-02T01:00');
    expect(localInputToIso('2028-03-02T01:00')).toBe('2028-03-01T17:00:00.000Z');
  });

  it('T-CLS-004: the same times at UTC-5, and at UTC', () => {
    process.env['TZ'] = 'America/Bogota';
    expect(isoToLocalInput('2028-03-01T17:00:00.000Z')).toBe('2028-03-01T12:00');
    expect(localInputToIso('2028-03-01T12:00')).toBe('2028-03-01T17:00:00.000Z');
    process.env['TZ'] = 'UTC';
    expect(isoToLocalInput('2028-03-01T17:00:00.000Z')).toBe('2028-03-01T17:00');
  });

  it('T-CLS-004: text that is no time gives nothing, in both directions', () => {
    expect(localInputToIso('')).toBeUndefined();
    expect(localInputToIso('tomorrow')).toBeUndefined();
    expect(isoToLocalInput('not a time')).toBe('');
    expect(isoToLocalInput(undefined)).toBe('');
  });
});
