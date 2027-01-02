import { around, bottom, middleY, right, type Segment } from './segments.js';
import type { Shape } from './types.js';

export interface Mark {
  shape: Shape;
  text?: Segment;
}

/** Marks beside each other. Paper bends, so each one is compared with its neighbour on the left and not with the first. */
function rowsOf(marks: readonly Shape[]): Shape[][] {
  const rows: Shape[][] = [];
  for (const m of [...marks].sort((a, b) => a.x - b.x)) {
    const row = rows.find((r) => {
      const last = r[r.length - 1] as Shape;
      return last.kind === m.kind && Math.abs(middleY(last) - middleY(m)) < 0.55 * Math.max(m.h, last.h);
    });
    if (row) row.push(m);
    else rows.push([m]);
  }
  return rows.sort((a, b) => (a[0] as Shape).y - (b[0] as Shape).y);
}

/** The text right of a mark. */
function textAt(mark: Shape, segments: readonly Segment[], unit: number): Segment | undefined {
  return segments.filter((s) => s.x > right(mark) - 0.3 * unit && s.x < right(mark) + 1.6 * unit && Math.abs(middleY(s) - middleY(mark)) < 0.7 * unit).sort((a, b) => a.x - b.x)[0];
}

/** The text left of a mark, for papers that put the mark behind the answer. */
function textBefore(mark: Shape, segments: readonly Segment[], unit: number): Segment | undefined {
  return segments.filter((s) => right(s) < mark.x + 0.3 * unit && right(s) > mark.x - 1.6 * unit && Math.abs(middleY(s) - middleY(mark)) < 0.7 * unit).sort((a, b) => right(b) - right(a))[0];
}

export function markRows(marks: readonly Shape[], segments: readonly Segment[], unit: number): Mark[][] {
  return rowsOf(marks).map((row) => {
    const after = row.map((m) => textAt(m, segments, unit));
    const before = row.map((m) => textBefore(m, segments, unit));
    const texts = after[row.length - 1] === undefined && before.every((t) => t !== undefined) ? before : after;
    return row.map((shape, i) => {
      const text = texts[i];
      return text ? { shape, text } : { shape };
    });
  });
}

/** Three or more circles side by side with at most one text after them: a scale from low to high. */
export const isScale = (row: readonly Mark[]): boolean => row.length >= 3 && row.every((m) => m.shape.kind === 'circle') && row.filter((m) => m.text).length <= 1;

/** One square with a whole sentence beside it. */
export const isConsent = (row: readonly Mark[]): boolean => row.length === 1 && row[0]?.shape.kind === 'square' && (row[0].text?.text.split(' ').length ?? 0) >= 5;

/** The first text of a row that stands left of its answers: a question of its own, as in "Is food served?  Yes o  No o". */
export function ownLabel(row: readonly Mark[], segments: readonly Segment[], unit: number): Segment | undefined {
  const begin = row[0] as Mark;
  const from = Math.min(begin.shape.x, begin.text?.x ?? Infinity);
  return segments.filter((s) => s !== begin.text && right(s) < from && Math.abs(middleY(s) - middleY(begin.shape)) < 0.7 * unit).sort((a, b) => a.x - b.x)[0];
}

/** Rows that belong to one question: the same marks, close together, starting at the same place, and no text of their own between them. */
export function groupRows(rows: readonly Mark[][], segments: readonly Segment[], unit: number): Mark[][][] {
  const groups: Mark[][][] = [];
  const beside = new Set(rows.flat().map((m) => m.text));
  for (const row of rows) {
    const last = groups[groups.length - 1];
    const above = last?.[last.length - 1]?.[0]?.shape;
    const here = row[0]?.shape;
    const free = segments.filter((s) => !beside.has(s));
    const between = above && here && (ownLabel(row, free, unit) !== undefined || free.some((s) => middleY(s) > bottom(above) && middleY(s) < here.y && s.x < here.x + 3 * unit));
    if (last && above && here && above.kind === here.kind && here.y - above.y < 2.7 * unit && Math.abs(here.x - above.x) < 1.2 * unit && !between) last.push(row);
    else groups.push([row]);
  }
  return groups;
}

/** The lines below the first line of a text that go on with it: they start at the same place and no mark stands beside them. */
export function goingOn(first: Segment, segments: readonly Segment[], taken: ReadonlySet<Segment>, unit: number): Segment[] {
  const all = [first];
  for (const s of segments) {
    const last = all[all.length - 1] as Segment;
    if (!taken.has(s) && s !== first && Math.abs(s.x - first.x) < 0.6 * unit && s.y > last.y && s.y - last.y < 1.75 * unit) all.push(s);
  }
  return all;
}

export const boxOf = (rows: readonly Mark[][], label: Segment | undefined): ReturnType<typeof around> => around([...rows.flat().flatMap((m) => (m.text ? [m.shape, m.text] : [m.shape])), ...(label ? [label] : [])]);
