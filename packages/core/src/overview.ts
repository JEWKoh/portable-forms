import type { Answers } from './conditions.js';
import { getQuestion, optionsOf, orderedQuestionIds } from './format/access.js';
import type { Form, InputType, Question } from './format/types.js';
import { compareDecimal, isDecimalText, meanOfDecimals } from './inputs/decimal.js';
import type { AnswerValue } from './inputs/index.js';

/** One stored answer with the form of the version it was made for. */
export interface OverviewEntry {
  version: number;
  form: Form;
  values: Answers;
}

export interface QuestionOverview {
  questionId: string;
  label: string;
  type: InputType;
  /** How many answers have a value for this question. */
  answered: number;
  /** A count per option, for choices, yes/no, dropdown, rating and agree. Options nobody chose count 0. */
  counts?: { value: string; label: string; count: number }[];
  /** For number and slider: smallest, largest and mean, as exact decimal texts. Absent when no answer is a number. */
  numbers?: { smallest: string; largest: string; mean: string };
}

const COUNTED: readonly InputType[] = ['radio', 'checkboxes', 'dropdown', 'yesNo', 'rating', 'agree'];
const NUMERIC: readonly InputType[] = ['number', 'slider'];

function valuesOf(q: Question, entries: readonly OverviewEntry[]): AnswerValue[] {
  const out: AnswerValue[] = [];
  for (const { form, values } of entries) {
    const own = getQuestion(form, q.id);
    if (!own || !Object.hasOwn(values, own.dataName)) continue;
    const value = values[own.dataName];
    if (value !== undefined) out.push(value);
  }
  return out;
}

function countsOf(q: Question, values: readonly AnswerValue[]): NonNullable<QuestionOverview['counts']> {
  const counts = q.type === 'agree' ? [{ value: 'true', label: 'Yes', count: 0 }] : (optionsOf(q) ?? []).map((o) => ({ value: o.value, label: o.label, count: 0 }));
  for (const value of values) {
    for (const one of typeof value === 'string' ? [value] : Array.isArray(value) ? value : []) {
      const found = counts.find((c) => c.value === one);
      if (found) found.count++;
    }
  }
  return counts;
}

function numbersOf(values: readonly AnswerValue[]): QuestionOverview['numbers'] {
  const list = values.filter((v): v is string => typeof v === 'string' && isDecimalText(v));
  if (list.length === 0) return undefined;
  const sorted = [...list].sort(compareDecimal);
  return { smallest: sorted[0] as string, largest: sorted[sorted.length - 1] as string, mean: meanOfDecimals(list) };
}

/**
 * A short overview of the answers of a form, one line per question (F-OVW-01). The questions and their options are those of the newest
 * version found in the entries. Each answer is read with the form of its own version. A value of the wrong kind is counted as answered
 * and left out of the counts and the numbers.
 */
export function overviewOf(entries: readonly OverviewEntry[]): QuestionOverview[] {
  if (entries.length === 0) return [];
  const newest = entries.reduce((a, b) => (b.version > a.version ? b : a)).form;
  const out: QuestionOverview[] = [];
  for (const id of orderedQuestionIds(newest)) {
    const q = getQuestion(newest, id);
    if (!q) continue;
    const values = valuesOf(q, entries);
    const line: QuestionOverview = { questionId: q.id, label: q.label, type: q.type, answered: values.length };
    if (COUNTED.includes(q.type)) line.counts = countsOf(q, values);
    if (NUMERIC.includes(q.type)) {
      const numbers = numbersOf(values);
      if (numbers) line.numbers = numbers;
    }
    out.push(line);
  }
  return out;
}
