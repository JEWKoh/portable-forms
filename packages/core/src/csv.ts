import type { Answers } from './conditions.js';
import { getQuestion, orderedQuestionIds } from './format/access.js';
import type { Form, Question } from './format/types.js';
import { handlerFor, type AnswerValue } from './inputs/index.js';

/** One stored answer with the form copy of the version it was made for. */
export interface CsvEntry {
  answer: { id: string; submittedAt: string; version: number; values: Answers };
  form: Form;
}

const FIXED = ['_id', '_submitted_at', '_version'];
const BOM = '\uFEFF';
const EOL = '\r\n';
const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

/** A cell that starts like a formula gets a single quote in front, so a spreadsheet shows it as text (F-CSV-01 R6). */
function guard(cell: string): string {
  return FORMULA_START.test(cell) ? `'${cell}` : cell;
}

/** RFC 4180: a cell with a comma, a quote or a line break is in quotes, and quotes are doubled. */
function field(cell: string): string {
  const safe = guard(cell);
  return NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

function textOf(q: Question | undefined, value: AnswerValue | undefined): string {
  if (value === undefined) return '';
  if (typeof value === 'object' && !Array.isArray(value)) return q ? handlerFor(q.type).render(value, q) : Object.values(value).join('; ');
  if (!q) return Array.isArray(value) ? value.join('; ') : value;
  const handler = handlerFor(q.type);
  const one = (v: string): string => handler.render(handler.isList ? [v] : v, q);
  return Array.isArray(value) ? value.map(one).join('; ') : one(value);
}

/** The column of one part of an address. A data name has no dot, so this name is never a data name (D-52). */
/** The parts of an address as columns, in the order of the responses (D-52). */
const CSV_PARTS = ['lines', 'unit', 'building', 'postalCode', 'country'] as const;

const partColumn = (dataName: string, part: string): string => `${dataName}.${part}`;

/** The cell of a column: the text of an answer, or one part of an address. A part that is not in the answer is empty. */
function cellOf(column: string, byName: Map<string, Question> | undefined, values: Answers): string {
  const dot = column.indexOf('.');
  const name = dot === -1 ? column : column.slice(0, dot);
  const value = Object.hasOwn(values, name) ? values[name] : undefined;
  if (dot === -1) return textOf(byName?.get(name), value);
  const part = column.slice(dot + 1);
  if (value === undefined || typeof value !== 'object' || Array.isArray(value)) return '';
  return Object.hasOwn(value, part) ? (value[part] as string) : '';
}

interface Version {
  byName: Map<string, Question>;
  names: string[];
}

function versionOf(form: Form): Version {
  const byName = new Map<string, Question>();
  const names: string[] = [];
  for (const id of orderedQuestionIds(form)) {
    const q = getQuestion(form, id);
    if (!q) continue;
    byName.set(q.dataName, q);
    if (q.type === 'address') names.push(...CSV_PARTS.map((part) => partColumn(q.dataName, part)));
    else names.push(q.dataName);
  }
  return { byName, names };
}

/** The data names of the newest version in their order, then the names that only older versions have. */
function columnsOf(versions: Map<number, Version>): string[] {
  const columns: string[] = [];
  for (const number of [...versions.keys()].sort((a, b) => b - a)) {
    for (const name of versions.get(number)?.names ?? []) if (!columns.includes(name)) columns.push(name);
  }
  return columns;
}

/**
 * The answers of a form as a CSV file (D-30): a BOM, RFC 4180 quoting, CRLF, formula guard.
 * Each answer is read with the form of its own version. The rows come in the order given.
 */
export function answersToCsv(entries: readonly CsvEntry[]): string {
  const versions = new Map<number, Version>();
  for (const { answer, form } of entries) if (!versions.has(answer.version)) versions.set(answer.version, versionOf(form));
  const columns = columnsOf(versions);
  const lines = [[...FIXED, ...columns].map(field).join(',')];
  for (const { answer } of entries) {
    const byName = versions.get(answer.version)?.byName;
    const cells = [answer.id, answer.submittedAt, String(answer.version), ...columns.map((column) => cellOf(column, byName, answer.values))];
    lines.push(cells.map(field).join(','));
  }
  return `${BOM}${lines.join(EOL)}${EOL}`;
}
