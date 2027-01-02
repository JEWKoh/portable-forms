import { beforeAll, describe, expect, it } from 'vitest';
import { readMessage, weaknesses } from './prepare';

/** Node has no ImageData. */
class Picture {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
}
beforeAll(() => {
  (globalThis as { ImageData?: unknown }).ImageData = Picture;
});

const quality = { sharp: 60, light: 220, cut: false };
const shape = { kind: 'circle', x: 10, y: 20, w: 30, h: 30 };
const good = (): Record<string, unknown> => ({ kind: 'page', picture: new Picture(1556, 2200), text: new Picture(1556, 2200), shapes: [shape], quality });

describe('T-SCN-002: what the closed frame may say', () => {
  it('takes the start, a page and a failure, and keeps nothing else of them', () => {
    expect(readMessage({ kind: 'ready' })).toBe('ready');
    const page = good();
    expect(readMessage({ ...page, extra: 'dropped', shapes: [{ ...shape, html: '<b>x</b>' }] })).toEqual({ picture: page['picture'], text: page['text'], shapes: [shape], quality });
    expect(readMessage({ kind: 'failed', why: '<b>anything</b>' })).toEqual(new Error('The picture could not be prepared'));
  });

  it.each([
    ['nothing', null],
    ['a text', 'ready'],
    ['another kind', { ...good, kind: 'other' }],
    ['a picture that is none', { picture: { width: 10, height: 10 } }],
    ['a picture that is too large', { text: new Picture(9000, 10) }],
    ['shapes that are no list', { shapes: 'many' }],
    ['too many shapes', { shapes: Array.from({ length: 5001 }, () => shape) }],
    ['a shape of another kind', { shapes: [{ ...shape, kind: 'star' }] }],
    ['a place that is no number', { shapes: [{ ...shape, x: '10' }] }],
    ['a place far outside', { shapes: [{ ...shape, x: 1e9 }] }],
    ['a place that is not a number at all', { shapes: [{ ...shape, w: NaN }] }],
    ['a quality without numbers', { quality: { sharp: 'very', light: 1, cut: false } }],
  ])('%s is not heard', (_, part) => {
    expect(readMessage(typeof part === 'object' && part !== null ? { ...good(), ...part } : part)).toBeUndefined();
  });
});

describe('T-SCN-014: a picture that is too poor is named before the words are read', () => {
  it('says what is wrong, and nothing for a good picture', () => {
    expect(weaknesses(quality)).toEqual([]);
    expect(weaknesses({ sharp: 12, light: 122, cut: true })).toEqual(['The picture is blurred, so words can be read wrongly.', 'The picture is dark, so lines and boxes can be missed.', 'The edge of the paper is cut off, so questions can be missing.']);
  });
});
