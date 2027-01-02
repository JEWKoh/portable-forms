import type { Box, Shape, Word } from './types.js';

/** Words that stand together in one line, such as a label. */
export interface Segment extends Box {
  text: string;
  sure: number;
}

export const right = (b: Box): number => b.x + b.w;
export const bottom = (b: Box): number => b.y + b.h;
export const middleX = (b: Box): number => b.x + b.w / 2;
export const middleY = (b: Box): number => b.y + b.h / 2;
export const holds = (outer: Box, inner: Box): boolean => middleX(inner) > outer.x && middleX(inner) < right(outer) && middleY(inner) > outer.y && middleY(inner) < bottom(outer);

/** The smallest box around all of them. */
export function around(boxes: readonly Box[]): Box {
  const x = Math.min(...boxes.map((b) => b.x));
  const y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map(right)) - x, h: Math.max(...boxes.map(bottom)) - y };
}

/** The height of capital letters. A word with a letter that hangs below the line is taller by about a quarter. */
export const capitals = (w: { text: string; h: number }): number => (/[gjpqy]/.test(w.text) ? w.h / 1.27 : w.h);

/** Places to write that are typed as signs, such as "Name: ______" or "Name: .......". They become lines. */
export function writtenLines(words: readonly Word[], lines: readonly Shape[]): { words: Word[]; lines: Shape[] } {
  const rest: Word[] = [];
  const found: Shape[] = [];
  for (const word of words) {
    const at = /[_.\u2026\u00b7]{5,}/.exec(word.text);
    if (!at) {
      rest.push(word);
      continue;
    }
    const sign = word.w / word.text.length;
    // Dots are narrower than letters, so the place is a guess. The box that a person sees is drawn around label and line.
    const begin = word.x + sign * at.index;
    const line: Shape = { kind: 'line', x: begin, y: bottom(word) - 2, w: right(word) - begin, h: 2 };
    if (!lines.some((l) => Math.abs(l.y - line.y) < word.h && l.x < right(line) && right(l) > line.x)) found.push(line);
    const before = word.text.slice(0, at.index).trim();
    if (before) rest.push({ ...word, text: before, w: begin - word.x });
  }
  return { words: rest, lines: [...lines, ...found] };
}

/** The usual size of the type, a third more than the height of its letters. Every distance is measured with it, so the scale does not matter. */
export function textHeight(words: readonly Word[]): number {
  const heights = words.filter((w) => /[\p{L}\p{N}]{2}/u.test(w.text)).map(capitals).sort((a, b) => a - b);
  return 1.32 * (heights[Math.floor(heights.length * 0.6)] ?? 15);
}

/** Dirt and bits of lines are read as single signs. A star stays, because it says that an answer is needed. */
const isText = (w: Word): boolean => (/[\p{L}\p{N}]/u.test(w.text) && w.sure >= (/^\p{L}{4}/u.test(w.text) ? 15 : 30)) || /^\*+$/.test(w.text);

/** Puts words into segments, from left to right. A wide gap or a mark to tick starts a new one. */
export function segmentsOf(words: readonly Word[], marks: readonly Shape[], unit: number): Segment[] {
  const open: { words: Word[] }[] = [];
  // A lone upright line is the word I.
  const named = words.map((w) => (w.text === '|' ? { ...w, text: 'I' } : w));
  const usable = named.filter((w) => isText(w) && !marks.some((m) => holds(m, w))).sort((a, b) => a.x - b.x);
  for (const word of usable) {
    let best: { words: Word[] } | undefined;
    let least = Infinity;
    for (const s of open) {
      const last = s.words[s.words.length - 1] as Word;
      const gap = word.x - right(last);
      const drop = Math.abs(middleY(word) - middleY(last));
      if (gap < -0.4 * unit || gap > 0.95 * Math.max(unit, Math.min(word.h, last.h)) || drop > 0.5 * Math.max(unit, last.h) || gap + drop >= least) continue;
      if (marks.some((m) => middleX(m) > right(last) && middleX(m) < word.x && Math.abs(middleY(m) - middleY(word)) < unit)) continue;
      best = s;
      least = gap + drop;
    }
    if (best) best.words.push(word);
    else open.push({ words: [word] });
  }
  return open
    .map(({ words: w }) => ({ ...around(w), text: w.map((o) => o.text).join(' ').replace(/\s+/g, ' ').trim(), sure: Math.min(...w.map((o) => o.sure)) }))
    .filter((s) => /[\p{L}\p{N}]{2}|^\p{L}$|^\p{N}$/u.test(s.text))
    .sort((a, b) => a.y - b.y || a.x - b.x);
}
