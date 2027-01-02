import { boxOf, goingOn, groupRows, isConsent, isScale, markRows, ownLabel, type Mark } from './choices.js';
import { grids, letterRows, rowsOfCells, tableOf, textsIn, type Table } from './cells.js';
import { cleanLabel, guessColumn, guessType, isAddress, isFamilyName, isGivenName, isOfficeUse, isSignature, unitOf } from './guess.js';
import { around, bottom, capitals, holds, middleY, right, segmentsOf, textHeight, writtenLines, type Segment } from './segments.js';
import type { Box, Scan, ScanField, ScanPage, ScanTable, Shape, UnusedText } from './types.js';

export const CHECK = {
  text: 'This text was hard to read',
  noLabel: 'No text was found for this question',
  noOption: 'An option has no text',
  star: 'The paper marks it as required',
  heading: 'This can be a heading or a question',
  name: 'A name is easier to fill in as one question',
} as const;

export const UNUSED = {
  text: 'Text without a place to answer',
  page: 'Page number',
  signature: 'A signature is not an input yet',
  office: 'For office use: another person fills this on paper',
} as const;

/** Below this the reading of a word is doubtful. */
const SURE = 70;

type Found = { at: Box } & ({ field: Omit<ScanField, 'page' | 'section'> } | { section: string; until?: number } | { unused: string; reason: string });

/** Finds the questions of one page. The order of the steps matters: what one step used, the next one does not see. */
class PageReader {
  private readonly unit: number;
  private readonly segments: Segment[];
  private readonly taken = new Set<Segment>();
  private readonly found: Found[] = [];

  private readonly page: ScanPage;

  constructor(
    page: ScanPage,
    private readonly first: boolean,
    private readonly tables: ScanTable[],
  ) {
    const written = writtenLines(page.words, page.shapes.filter((s) => s.kind === 'line'));
    this.page = { ...page, shapes: [...page.shapes.filter((s) => s.kind !== 'line'), ...written.lines] };
    this.unit = textHeight(written.words);
    this.segments = segmentsOf(written.words, this.shapes('circle', 'square'), this.unit);
  }

  title = '';

  /** The height of a capital letter in the usual text. */
  private get capital(): number {
    return this.unit / 1.32;
  }

  read(): Found[] {
    if (this.first) this.findTitle();
    this.bands();
    this.marks();
    this.boxes();
    this.lines();
    this.rest();
    // From top to bottom. What stands in one row goes from left to right.
    const row = 0.8 * this.unit;
    return this.found.sort((a, b) => (Math.abs(a.at.y - b.at.y) < row ? a.at.x - b.at.x : a.at.y - b.at.y));
  }

  private shapes(...kinds: Shape['kind'][]): Shape[] {
    const edge = this.page.height * 0.012;
    return this.page.shapes.filter((s) => kinds.includes(s.kind) && s.y > edge && bottom(s) < this.page.height - edge);
  }

  private free(): Segment[] {
    return this.segments.filter((s) => !this.taken.has(s));
  }

  private take(...used: (Segment | undefined)[]): void {
    for (const s of used) if (s) this.taken.add(s);
  }

  private add(at: Box, type: ScanField['type'], label: Segment | undefined, more: Partial<ScanField> = {}): void {
    const clean = cleanLabel(label?.text ?? '');
    const checks = [...(more.checks ?? [])];
    if (clean.label === '') checks.push(CHECK.noLabel);
    else if (label && label.sure < SURE) checks.push(CHECK.text);
    if (clean.required) checks.push(CHECK.star);
    this.take(label);
    this.found.push({ at: label ? { ...at, y: Math.min(at.y, label.y) } : at, field: { ...more, box: label ? around([at, label]) : at, type, label: clean.label, required: clean.required, checks } });
  }

  /** The largest text in the upper part of the first page. */
  private findTitle(): void {
    const first = Math.min(...this.shapes('circle', 'square', 'cell').map((s) => s.y));
    const upper = this.segments.filter((s) => s.y < this.page.height * 0.2 && bottom(s) < first).sort((a, b) => capitals(b) - capitals(a))[0];
    if (!upper || capitals(upper) < 1.3 * this.capital) return;
    this.title = upper.text;
    this.take(upper);
  }

  private bands(): void {
    for (const band of this.shapes('band')) {
      const inside = this.free().filter((s) => holds(band, s));
      // The shaded first row of a table has several texts, each in a cell of its own.
      if (inside.length === 0 || this.shapes('cell').some((c) => c.w < 0.9 * band.w && holds(c, inside[0] as Segment))) continue;
      this.take(...inside);
      this.found.push({ at: band, section: inside.map((s) => s.text).join(' ') });
    }
  }

  private marks(): void {
    const rows = markRows(this.shapes('circle', 'square'), this.free(), this.unit);
    this.take(...rows.flat().map((m) => m.text));
    const choices: Mark[][] = [];
    for (const row of rows) {
      if (isScale(row)) this.scale(row);
      else if (isConsent(row)) this.consent(row[0] as Mark);
      else choices.push(row);
    }
    for (const group of groupRows(choices, this.segments, this.unit)) this.choice(group);
  }

  private scale(row: Mark[]): void {
    const shapes = row.map((m) => m.shape);
    const begin = shapes[0] as Shape;
    const left = this.free().filter((s) => right(s) < begin.x + 0.5 * this.unit && Math.abs(middleY(s) - middleY(begin)) < 0.9 * this.unit).sort((a, b) => a.x - b.x);
    const label = left[0];
    const low = left.length > 1 ? left[left.length - 1] : undefined;
    const high = row[row.length - 1]?.text;
    this.take(low);
    this.add(around(shapes), 'rating', label, { stars: Math.min(Math.max(row.length, 3), 10), ...(low && high ? { help: `From ${low.text} to ${high.text}` } : {}) });
  }

  private consent(mark: Mark): void {
    const lines = goingOn(mark.text as Segment, this.segments, this.taken, this.unit);
    this.take(...lines);
    this.add(around([mark.shape, ...lines]), 'agree', { ...around(lines), text: lines.map((l) => l.text).join(' '), sure: Math.min(...lines.map((l) => l.sure)) });
  }

  private choice(rows: Mark[][]): void {
    const all = rows.flat();
    const begin = (rows[0] as Mark[])[0] as Mark;
    const label = this.startOfRow(begin) ?? this.above(begin.shape, 2.6) ?? this.leftOf(begin.shape);
    const options = all.map((m) => m.text?.text ?? '');
    const checks = [...(options.includes('') ? [CHECK.noOption] : []), ...(all.some((m) => m.text && m.text.sure < SURE) && (label?.sure ?? 100) >= SURE ? [CHECK.text] : [])];
    this.add(boxOf(rows, undefined), begin.shape.kind === 'circle' ? 'radio' : 'checkboxes', label, { options, checks });
  }

  /** The question stands in the same row as its answers. */
  private startOfRow(mark: Mark): Segment | undefined {
    return ownLabel([mark], this.free(), this.unit);
  }

  /** The nearest free text above, starting at about the same place. */
  private above(box: Box, most: number): Segment | undefined {
    return this.free()
      .filter((s) => bottom(s) <= box.y + 0.4 * this.unit && box.y - bottom(s) < most * this.unit && s.x > box.x - 3 * this.unit && s.x < box.x + 3 * this.unit)
      .sort((a, b) => bottom(b) - bottom(a))[0];
  }

  private leftOf(box: Box): Segment | undefined {
    return this.free()
      .filter((s) => right(s) < box.x + 0.5 * this.unit && box.x - right(s) < 2.5 * this.unit && bottom(s) > box.y - 1.1 * this.unit && s.y < box.y + 0.5 * this.unit)
      .sort((a, b) => right(b) - right(a))[0];
  }

  /** Labels in one column and lines in the next. Nothing else stands between them. */
  private farLeftOf(line: Box): Segment | undefined {
    const text = this.free()
      .filter((s) => right(s) < line.x && line.x - right(s) < 16 * this.unit && bottom(s) > line.y - 1.1 * this.unit && s.y < line.y + 0.5 * this.unit)
      .sort((a, b) => right(b) - right(a))[0];
    if (!text) return undefined;
    const between = this.page.shapes.some((s) => s.x >= right(text) - this.unit && right(s) <= line.x && Math.abs(bottom(s) - bottom(line)) < 1.5 * this.unit);
    return between ? undefined : text;
  }

  private below(box: Box): Segment | undefined {
    return this.free().filter((s) => s.y >= box.y - 0.2 * this.unit && s.y - bottom(box) < 1.3 * this.unit && Math.abs(s.x - box.x) < 1.2 * this.unit).sort((a, b) => a.y - b.y)[0];
  }

  private boxes(): void {
    const { letters, rest } = letterRows(grids(this.shapes('cell'), this.unit), this.unit);
    for (const row of letters) {
      const box = around(row);
      const label = this.above(box, 2);
      this.add(box, guessType(cleanLabel(label?.text ?? '').label), label);
    }
    for (const grid of rest) {
      const table = tableOf(grid, this.free());
      if (table) this.addTable(table, grid);
      else for (const row of rowsOfCells(grid)) this.row(row);
    }
  }

  private addTable({ heads, rows }: Table, grid: Shape[]): void {
    const box = around(grid);
    const title = this.above(box, 1.6);
    this.take(title, ...this.free().filter((s) => holds(box, s)));
    if (title) this.found.push({ at: title, section: cleanLabel(title.text).label, until: bottom(box) });
    const table = this.tables.push({ title: title ? cleanLabel(title.text).label : '', count: rows.flat().length }) - 1;
    rows.forEach((row, n) => {
      for (const cell of row) {
        const head = heads.find((h) => cell.x + cell.w / 2 > h.cell.x && cell.x + cell.w / 2 < right(h.cell));
        const text = head ? { ...cell, text: `${cleanLabel(head.text).label}, row ${n + 1}`, sure: n === 0 ? head.sure : 100 } : undefined;
        // All cells of one row stand on one height, so that the order stays when the paper is bent.
        const at = { ...cell, y: (row[0] as Shape).y };
        this.add(at, head ? guessColumn(cleanLabel(head.text).label) : 'shortText', text, { table });
      }
    });
  }

  /** A cell that holds lines, marks or other cells, or a text of many lines, is a frame and no place to answer. */
  private isFrame(cell: Shape): boolean {
    return this.page.shapes.some((s) => s !== cell && s.kind !== 'band' && holds(cell, s) && s.w < cell.w) || textsIn(cell, this.segments).length > 3;
  }

  /** Cells side by side. A cell with a text and an empty one after it are a label and its answer. */
  private row(cells: readonly Shape[]): void {
    for (let i = 0; i < cells.length; i++) {
      const cell = cells[i] as Shape;
      const next = cells[i + 1];
      const inside = textsIn(cell, this.segments);
      // The text was used before, as the question of the marks beside it.
      if (this.isFrame(cell) || (inside.length > 0 && inside.every((s) => this.taken.has(s)))) continue;
      if (inside.length > 0 && next && !this.isFrame(next) && textsIn(next, this.segments).length === 0) {
        this.take(...inside);
        const label = { ...around(inside), text: inside.map((s) => s.text).join(' '), sure: Math.min(...inside.map((s) => s.sure)) };
        this.add(next, next.h > 4 * this.unit ? 'longText' : this.typeOf(label.text), label);
        i++;
      } else this.cell(cell);
    }
  }

  private cell(cell: Shape): void {
    const inside = textsIn(cell, this.free());
    if (inside.length > 0) {
      const label = { ...around(inside), text: inside.map((s) => s.text).join(' '), sure: Math.min(...inside.map((s) => s.sure)) };
      this.take(...inside);
      const tall = cell.h > 5 * this.unit;
      this.add(cell, tall ? 'longText' : this.typeOf(label.text), label);
      return;
    }
    const label = this.above(cell, 1.6);
    this.add(cell, cell.h > 2.4 * this.unit ? 'longText' : this.typeOf(label?.text ?? ''), label);
  }

  private typeOf(text: string): ScanField['type'] {
    return guessType(cleanLabel(text).label);
  }

  private lines(): void {
    const width = around([...this.segments, ...this.page.shapes]).w;
    for (const line of this.shapes('line').sort((a, b) => a.y - b.y || a.x - b.x)) {
      const beside = this.leftOf(line) ?? this.farLeftOf(line);
      const over = beside ? undefined : this.above(line, 0.9);
      const wide = line.w > 0.75 * width;
      if (over && wide && Math.abs(over.x - line.x) < this.unit) {
        this.take(over);
        if (over.text === over.text.toUpperCase() || capitals(over) > 1.15 * this.capital) this.found.push({ at: over, section: over.text });
        else this.add(line, this.typeOf(over.text), over, { checks: [CHECK.heading] });
        continue;
      }
      const label = beside ?? this.below(line) ?? over ?? this.above(line, 2);
      // A line without any text near it is an ornament.
      if (!label) continue;
      const unit = unitOf(label.text);
      this.add(line, this.typeOf(label.text), label, unit === undefined ? {} : { unit });
    }
  }

  /** Larger than the other text, short and without a full stop. */
  private looksLikeHeading(s: Segment): boolean {
    return s.sure >= SURE && capitals(s) > 1.18 * this.capital && s.text.length > 3 && s.text.split(' ').length <= 8 && !/[.:;,]$/.test(s.text);
  }

  /** What is left is a heading without a line, or text that asks nothing. */
  private rest(): void {
    for (const s of this.free()) {
      if (/^page\s*\d+/i.test(s.text)) this.found.push({ at: s, unused: s.text, reason: UNUSED.page });
      else if (s.sure >= SURE && /^(part|section|stage|step|reference)\s*[\dA-Z]\b/i.test(s.text)) this.found.push({ at: s, section: s.text });
      else if (this.looksLikeHeading(s)) this.found.push({ at: s, section: s.text });
      else this.found.push({ at: s, unused: s.text, reason: UNUSED.text });
    }
  }
}

/** Signatures and what another person fills in later are not questions (D-60). */
function reasonAgainst(field: { label: string }, section: string | undefined): string | undefined {
  if (section !== undefined && isOfficeUse(section)) return UNUSED.office;
  if (isOfficeUse(field.label)) return UNUSED.office;
  return isSignature(field.label) ? UNUSED.signature : undefined;
}

/** "Address" becomes the address input only when the paper does not ask for its parts on their own. */
function addresses(fields: ScanField[]): void {
  for (const f of fields) {
    if (f.type !== 'shortText' || !isAddress(f.label)) continue;
    const parts = fields.some((o) => o.page === f.page && o.section === f.section && /^(city|postal code|post ?code|zip|block|street|unit( no\.?| number)?)$/i.test(o.label));
    if (!parts) f.type = 'address';
  }
}

function names(fields: ScanField[]): void {
  fields.forEach((f, i) => {
    const next = fields[i + 1];
    if (!next || next.page !== f.page || f.type !== 'shortText') return;
    if ((isGivenName(f.label) && isFamilyName(next.label)) || (isFamilyName(f.label) && isGivenName(next.label))) {
      f.nameWithNext = true;
      f.checks.push(CHECK.name);
    }
  });
}

/** Turns the words and shapes of the pages into questions, in reading order. */
export function recognise(pages: readonly ScanPage[]): Scan {
  const fields: ScanField[] = [];
  const unused: UnusedText[] = [];
  const tables: ScanTable[] = [];
  let title = '';
  let section: string | undefined;
  pages.forEach((page, i) => {
    const reader = new PageReader(page, i === 0, tables);
    const found = reader.read();
    if (i === 0) title = reader.title;
    let outer: { name: string | undefined; until: number } | undefined;
    for (const f of found) {
      if (outer && f.at.y > outer.until - 1) {
        section = outer.name;
        outer = undefined;
      }
      if ('section' in f) {
        if (f.until !== undefined) outer = { name: section, until: f.until };
        section = f.section;
      } else if ('unused' in f) unused.push({ page: i + 1, text: f.unused, reason: f.reason });
      else {
        const against = reasonAgainst(f.field, section);
        if (against) unused.push({ page: i + 1, text: f.field.label, reason: against });
        else fields.push({ ...f.field, page: i + 1, ...(section === undefined ? {} : { section }) });
      }
    }
    if (outer) section = outer.name;
  });
  addresses(fields);
  names(fields);
  return { title, tables, fields, unused };
}
