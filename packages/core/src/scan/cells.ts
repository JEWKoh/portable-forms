import { bottom, holds, middleY, right, type Segment } from './segments.js';
import type { Shape } from './types.js';

/** Cells that share their edges. */
export function grids(cells: readonly Shape[], unit: number): Shape[][] {
  const near = 0.45 * unit;
  const touch = (a: Shape, b: Shape): boolean => a.x < right(b) + near && b.x < right(a) + near && a.y < bottom(b) + near && b.y < bottom(a) + near;
  const groups: Shape[][] = [];
  for (const cell of cells) {
    const mine = groups.filter((g) => g.some((c) => touch(c, cell)));
    const joined = [cell, ...mine.flat()];
    for (const g of mine) groups.splice(groups.indexOf(g), 1);
    groups.push(joined);
  }
  return groups.map((g) => g.sort((a, b) => a.y - b.y || a.x - b.x));
}

/** Cells in rows from top to bottom, each from left to right. */
export function rowsOfCells(grid: readonly Shape[]): Shape[][] {
  const rows: Shape[][] = [];
  for (const cell of [...grid].sort((a, b) => a.x - b.x)) {
    const row = rows.find((r) => {
      const last = r[r.length - 1] as Shape;
      return Math.abs(middleY(last) - middleY(cell)) < 0.5 * Math.min(last.h, cell.h);
    });
    if (row) row.push(cell);
    else rows.push([cell]);
  }
  return rows.sort((a, b) => (a[0] as Shape).y - (b[0] as Shape).y);
}

/** A box for one letter. */
const isLetterBox = (cell: Shape, unit: number): boolean => cell.w < 2.7 * unit && cell.h < 3.2 * unit && cell.h > 0.6 * cell.w;

/** Takes the rows of letter boxes out of the grids. Groups such as 2, 2 and 4 boxes for a date are one field. */
export function letterRows(all: readonly Shape[][], unit: number): { letters: Shape[][]; rest: Shape[][] } {
  const isLetters = (g: readonly Shape[]): boolean => g.every((c) => isLetterBox(c, unit)) && rowsOfCells(g).length === 1;
  const rows: Shape[][] = [];
  for (const g of all.filter(isLetters).sort((a, b) => (a[0] as Shape).x - (b[0] as Shape).x)) {
    const before = rows.find((r) => {
      const last = r[r.length - 1] as Shape;
      const first = g[0] as Shape;
      return Math.abs(last.y - first.y) < unit && first.x - right(last) < 2 * unit;
    });
    if (before) before.push(...g);
    else rows.push([...g]);
  }
  const letters = rows.filter((r) => r.length >= 3);
  const used = new Set(letters.flat());
  return { letters, rest: all.filter((g) => !g.some((c) => used.has(c))) };
}

export interface Table {
  heads: { cell: Shape; text: string; sure: number }[];
  rows: Shape[][];
}

export const textsIn = (cell: Shape, segments: readonly Segment[]): Segment[] => segments.filter((s) => holds(cell, s));

/** A grid whose first row has a text in each cell and whose other rows are empty. */
export function tableOf(grid: readonly Shape[], segments: readonly Segment[]): Table | undefined {
  const [first, ...rows] = rowsOfCells(grid);
  if (!first || first.length < 2 || rows.length === 0) return undefined;
  const heads = first.map((cell) => {
    const inside = textsIn(cell, segments);
    return { cell, text: inside.map((s) => s.text).join(' '), sure: Math.min(100, ...inside.map((s) => s.sure)) };
  });
  if (heads.some((h) => h.text === '') || rows.flat().some((c) => textsIn(c, segments).length > 0)) return undefined;
  return { heads, rows };
}
