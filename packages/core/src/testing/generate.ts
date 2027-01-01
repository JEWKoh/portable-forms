import { deriveDataName, deriveOptionValue } from '../dataName.js';
import { allowedOps, visibleItems, type Answers } from '../conditions.js';
import { orderedQuestionIds, getQuestion, optionsOf } from '../format/access.js';
import { INPUT_TYPES, type Condition, type Container, type Form, type InputType, type Item, type Option, type Question } from '../format/types.js';
import { FORMAT_VERSION } from '../format/migrate.js';
import type { AnswerValue } from '../inputs/index.js';

/** A small seeded random number generator (mulberry32). The same seed always gives the same numbers. */
function prng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Random = () => number;

const TYPES: InputType[] = [...INPUT_TYPES];

/** A whole number from 0 to n - 1. */
function below(r: Random, n: number): number {
  return Math.floor(r() * n);
}

function pad(n: number): string {
  return String(n).padStart(6, '0');
}

function makeOptions(r: Random, index: number): Option[] {
  const count = 2 + below(r, 4);
  const values = new Set<string>();
  return Array.from({ length: count }, (_, k) => {
    const label = `Choice ${k + 1}`;
    const value = deriveOptionValue(label, values);
    values.add(value);
    return { id: `opt-${pad(index)}-${k + 1}`, label, value };
  });
}

function makeCondition(r: Random, earlier: Question[]): Condition | undefined {
  if (earlier.length === 0 || r() >= 0.35) return undefined;
  const source = earlier[below(r, earlier.length)] as Question;
  const options = optionsOf(source) ?? [];
  if (options.length === 0 || !allowedOps(source.type).includes('oneOf') || r() < 0.2) return { questionId: source.id, op: 'given' };
  const chosen = options.filter(() => r() < 0.5);
  const values = (chosen.length > 0 ? chosen : [options[0] as Option]).map((o) => o.id);
  return { questionId: source.id, op: r() < 0.5 ? 'oneOf' : 'noneOf', values };
}

function makeQuestion(r: Random, index: number, names: Set<string>, earlier: Question[]): Question {
  const type = TYPES[below(r, TYPES.length)] as InputType;
  const label = `Question ${index} of kind ${type}`;
  const dataName = deriveDataName(label, names);
  names.add(dataName);
  const q: Question = { id: `q-${pad(index)}`, kind: 'question', type, label, required: r() < 0.4, dataName };
  if (r() < 0.3) q.help = `Help for question ${index}`;
  if (type === 'radio' || type === 'checkboxes' || type === 'dropdown' || type === 'ranking') q.options = makeOptions(r, index);
  if (type === 'rating' && r() < 0.6) q.stars = 3 + below(r, 8);
  if (type === 'phone' && r() < 0.5) q.country = ['SG', 'MY', 'GB', 'US'][below(r, 4)] as string;
  if (type === 'address' && r() < 0.5) q.country = ['SG', 'MY', 'GB', 'US'][below(r, 4)] as string;
  if (type === 'number' && r() < 0.7) {
    if (r() < 0.5) q.unit = 'SGD';
    q.decimals = below(r, 4);
    q.min = String(-below(r, 20));
    q.max = String(50 + below(r, 100));
  }
  if ((type === 'slider' || type === 'rangeSlider') && r() < 0.7) {
    q.min = String(-below(r, 20));
    q.max = String(50 + below(r, 100));
    q.step = '1';
  }
  if (type === 'date' || type === 'dateRange') {
    if (r() < 0.5) q.earliest = '2020-01-01';
    if (r() < 0.5) q.latest = '2030-12-31';
  }
  if (type === 'time' && r() < 0.5) {
    q.earliest = '06:00';
    q.latest = '22:00';
  }
  if (type === 'datetime' && r() < 0.5) {
    q.earliest = '2020-01-01T00:00Z';
    q.latest = '2030-12-31T00:00+08:00';
  }
  if (type === 'checkboxes' && r() < 0.4) {
    const count = q.options?.length ?? 1;
    q.minChoices = 1 + below(r, count);
    if (r() < 0.6) q.maxChoices = q.minChoices + below(r, count - q.minChoices + 1);
  }
  const condition = makeCondition(r, earlier);
  if (condition) q.condition = condition;
  return q;
}

/** Puts the questions in reading order into the top container and into sections that open and close at random. */
function layout(r: Random, form: Form, questions: Question[]): void {
  const root = form.items[form.root] as Container;
  let section: Container | undefined;
  let sections = 0;
  for (const q of questions) {
    if (!section && r() < 0.15) {
      sections++;
      section = { id: `sect-${pad(sections)}`, kind: 'container', children: [] };
      if (r() < 0.8) section.title = `Section ${sections}`;
      form.items[section.id] = section;
      root.children.push(section.id);
    } else if (section && r() < 0.25) {
      section = undefined;
    }
    form.items[q.id] = q;
    (section ?? root).children.push(q.id);
  }
}

/**
 * A valid form made from a seed, for tests: sections, all five inputs, options, conditions that point to earlier questions,
 * limits on choices, and sometimes a closing date and a response limit. It parses and it publishes.
 */
export function randomForm(seed: number): Form {
  const r = prng(seed);
  const form: Form = {
    formatVersion: FORMAT_VERSION,
    id: `form-${pad(seed)}`,
    revision: 1,
    title: `Random form ${seed}`,
    status: 'draft',
    root: 'root-000001',
    items: { 'root-000001': { id: 'root-000001', kind: 'container', children: [] } satisfies Item },
  };
  if (r() < 0.5) form.description = `Made from seed ${seed}.`;
  if (r() < 0.3) form.closesAt = '2090-01-01T00:00:00.000Z';
  if (r() < 0.3) form.maxAnswers = 1 + below(r, 500);
  const names = new Set<string>();
  const questions: Question[] = [];
  const count = 2 + below(r, 14);
  for (let i = 1; i <= count; i++) questions.push(makeQuestion(r, i, names, questions));
  layout(r, form, questions);
  return form;
}

function pickSome(r: Random, values: string[], least: number, most: number): string[] {
  const pool = [...values];
  const count = least + below(r, Math.max(most - least, 0) + 1);
  const out: string[] = [];
  while (out.length < count && pool.length > 0) out.push(pool.splice(below(r, pool.length), 1)[0] as string);
  return out;
}

function valueFor(r: Random, q: Question, n: number): AnswerValue {
  const values = (q.options ?? []).map((o) => o.value);
  if (q.type === 'email') return `user${n}@example.org`;
  if (q.type === 'phone') return `+65 8${String(100000 + below(r, 899999)).replace(/(\d{3})(\d{3})/, '$1-$2')}${below(r, 10)}`;
  if (q.type === 'address') {
    const country = q.country ?? 'SG';
    return country === 'SG' ? { country, lines: `${n} Example Road`, postalCode: String(100000 + below(r, 899999)), ...(r() < 0.5 ? { unit: `#0${below(r, 9)}-12` } : {}) } : { country, lines: `${n} Example Lane\nSampleton`, postalCode: `AB${below(r, 9)} 2CD` };
  }
  if (q.type === 'url') return `https://example.org/page${n}?x=${below(r, 100)}`;
  if (q.type === 'number') {
    const low = q.min === undefined ? 0 : Number(q.min);
    return (low + below(r, 30)).toFixed(q.decimals ?? 0);
  }
  if (q.type === 'yesNo') return r() < 0.5 ? 'yes' : 'no';
  if (q.type === 'rating') return String(1 + below(r, q.stars ?? 5));
  if (q.type === 'agree') return 'true';
  if (q.type === 'slider') return String((q.min === undefined ? 0 : Number(q.min)) + below(r, 30));
  if (q.type === 'rangeSlider') {
    const low = (q.min === undefined ? 0 : Number(q.min)) + below(r, 20);
    return [String(low), String(low + below(r, 20))];
  }
  if (q.type === 'date') return `2024-0${1 + below(r, 9)}-${String(10 + below(r, 18))}`;
  if (q.type === 'dateRange') return [`2024-0${1 + below(r, 4)}-10`, `2024-0${5 + below(r, 5)}-20`];
  if (q.type === 'time') return `${String(8 + below(r, 12)).padStart(2, '0')}:${String(below(r, 60)).padStart(2, '0')}`;
  if (q.type === 'datetime') return `2024-0${1 + below(r, 9)}-15T${String(8 + below(r, 12)).padStart(2, '0')}:30${r() < 0.5 ? 'Z' : '+08:00'}`;
  if (q.type === 'ranking') return [...values].sort(() => r() - 0.5);
  if (q.type === 'radio' || q.type === 'dropdown') return values[below(r, values.length)] as string;
  if (q.type === 'checkboxes') return pickSome(r, values, q.minChoices ?? 1, q.maxChoices ?? values.length);
  if (q.type === 'longText') return `Line one ${n}\nLine two ${below(r, 1000)}`;
  return `Answer ${n} ${below(r, 1000)}`;
}

/** Answers for the questions that are shown, all the required ones and most of the others. The answer check accepts them. */
export function randomAnswers(form: Form, seed: number): Answers {
  const r = prng(seed ^ 0x9e3779b9);
  const answers: Answers = {};
  let n = 0;
  for (const id of orderedQuestionIds(form)) {
    const q = getQuestion(form, id);
    if (!q || !visibleItems(form, answers).includes(id)) continue;
    const skip = !q.required && r() < 0.3;
    if (!skip) answers[q.dataName] = valueFor(r, q, ++n);
  }
  return answers;
}
