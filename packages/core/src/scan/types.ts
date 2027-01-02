import type { InputType } from '../format/types.js';

/** A place on a page, in pixels from the upper left corner. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Word extends Box {
  text: string;
  /** How sure the reading is, from 0 to 100. The text of a PDF is 100. */
  sure: number;
}

/** What the picture shows: marks to tick, cells of boxes and tables, lines to write on, grey bands behind a heading. */
export interface Shape extends Box {
  kind: 'circle' | 'square' | 'cell' | 'line' | 'band';
}

export interface ScanPage {
  width: number;
  height: number;
  words: Word[];
  shapes: Shape[];
}

/** A question found on paper. A person checks each one before it is used. */
export interface ScanField {
  page: number;
  /** Where the question stands on the page, with its label. */
  box: Box;
  section?: string;
  type: InputType;
  label: string;
  help?: string;
  options?: string[];
  stars?: number;
  unit?: string;
  required: boolean;
  /** Why a person should look twice, in words. Empty when nothing is doubtful. */
  checks: string[];
  /** The table that it came from, as its place in `tables`. */
  table?: number;
  /** The question after this one looks like the other half of a name (F-SCN-04). */
  nameWithNext?: boolean;
}

export interface UnusedText {
  page: number;
  text: string;
  reason: string;
}

export interface ScanTable {
  title: string;
  /** How many questions the table became. */
  count: number;
}

export interface Scan {
  title: string;
  tables: ScanTable[];
  fields: ScanField[];
  unused: UnusedText[];
}
