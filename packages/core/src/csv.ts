import type { Answers } from './conditions.js';
import { getQuestion, orderedQuestionIds } from './format/access.js';
import type { Form, Question } from './format/types.js';
import { handlerFor } from './inputs/index.js';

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

function textOf(q: Question | undefined, value: string | string[] | undefined): string {
  if (value === undefined) return '';
  if (!q) return Array.isArray(value) ? value.join('; ') : value;
  const handler = handlerFor(q.type);
  const one = (v: string): string => handler.render(q.type === 'checkboxes' ? [v] : v, q);
  return Array.isArray(value) ? value.map(one).join('; ') : one(value);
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
    if (q) {
      byName.set(q.dataName, q);
      names.push(q.dataName);
    }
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
    const cells = [answer.id, answer.submittedAt, String(answer.version), ...columns.map((name) => textOf(byName?.get(name), Object.hasOwn(answer.values, name) ? answer.values[name] : undefined))];
    lines.push(cells.map(field).join(','));
  }
  return `${BOM}${lines.join(EOL)}${EOL}`;
}
