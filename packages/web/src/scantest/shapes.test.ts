import { describe, expect, it } from 'vitest';
import { readMessage } from './shapes';

describe('T-SCN-002: what the closed frame may say', () => {
  it('takes the counts, the start and a failure', () => {
    expect(readMessage({ kind: 'ready' })).toBe('ready');
    expect(readMessage({ kind: 'shapes', circles: 4, squares: 3, lines: 2, ms: 120, extra: 'dropped' })).toEqual({ circles: 4, squares: 3, lines: 2, ms: 120 });
    expect(readMessage({ kind: 'failed', why: 'x'.repeat(500) })).toEqual(new Error('x'.repeat(200)));
  });

  it.each([[null], ['ready'], [{}], [{ kind: 'shapes' }], [{ kind: 'shapes', circles: -1, squares: 0, lines: 0, ms: 1 }], [{ kind: 'shapes', circles: '<b>4</b>', squares: 0, lines: 0, ms: 1 }], [{ kind: 'shapes', circles: 1.5, squares: 0, lines: 0, ms: 1 }], [{ kind: 'other', circles: 1, squares: 0, lines: 0, ms: 1 }]])('%j is not heard', (data) => {
    expect(readMessage(data)).toBeUndefined();
  });
});
