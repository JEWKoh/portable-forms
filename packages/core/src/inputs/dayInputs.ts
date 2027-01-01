import type { Question } from '../format/types.js';
import { DAY_PATTERN, isRealDay, MOMENT_PATTERN, isMoment, momentMs, isClockTime, TIME_PATTERN } from './days.js';
import { isText, isTexts, tidyText, tidyTexts } from './shapes.js';
import { asText, type InputHandler } from './types.js';

const DAY_SENTENCE = 'Enter a real day as YYYY-MM-DD, like 2024-02-29.';
const BOTH_DAYS = 'Give both days.';
const END_FIRST = 'The end cannot be before the start.';
const TIME_SENTENCE = 'Enter a time from 00:00 to 23:59, like 09:30.';
const MOMENT_SENTENCE = 'Enter a day and a time with its time zone, like 2024-02-29T10:30+08:00.';

/** "between X and Y", "on or after X" and so on, the same words in the hint and in the refusal. */
function window(noun: string, earliest: string | undefined, latest: string | undefined): string {
  if (earliest !== undefined && latest !== undefined) return `Choose ${noun} between ${earliest} and ${latest}.`;
  return earliest !== undefined ? `Choose ${noun} on or after ${earliest}.` : `Choose ${noun} on or before ${latest}.`;
}

/** A value outside earliest and latest, by the order of `compare`. */
function outside(value: string, q: Question, noun: string, compare: (a: string, b: string) => number): { rule: string; message: string } | undefined {
  const { earliest, latest } = q;
  const low = earliest !== undefined && compare(value, earliest) < 0;
  const high = latest !== undefined && compare(value, latest) > 0;
  return low || high ? { rule: 'range', message: window(noun, earliest, latest) } : undefined;
}

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const byInstant = (a: string, b: string): number => momentMs(a) - momentMs(b);

function dayProblem(text: string, q: Question): { rule: string; message: string } | undefined {
  if (!isRealDay(text)) return { rule: 'pattern', message: DAY_SENTENCE };
  return outside(text, q, 'a day', byText);
}

const limits = (q: Question): Record<string, unknown> => ({ ...(q.earliest === undefined ? {} : { 'x-earliest': q.earliest }), ...(q.latest === undefined ? {} : { 'x-latest': q.latest }) });

/** A real calendar day, stored as YYYY-MM-DD, with an earliest and a latest day (D-49). */
export const date: InputHandler = {
  type: 'date',
  hasOptions: false,
  isList: false,
  isShape: isText,
  normalise: tidyText,
  schema: (q) => ({ type: 'string', minLength: 1, maxLength: 10, pattern: DAY_PATTERN, ...limits(q) }),
  oneOfSchema: () => undefined,
  check: (value, q) => dayProblem(asText(value), q),
  message: (rule) => (rule === 'pattern' || rule === 'maxLength' ? DAY_SENTENCE : undefined),
  render: (value) => asText(value),
};

/** Two days, the start first. The end is not before the start. Earliest and latest apply to both. */
export const dateRange: InputHandler = {
  type: 'dateRange',
  hasOptions: false,
  isList: true,
  isShape: isTexts,
  normalise: tidyTexts,
  schema: (q) => ({ type: 'array', minItems: 2, maxItems: 2, items: { type: 'string', minLength: 1, maxLength: 10, pattern: DAY_PATTERN }, ...limits(q) }),
  oneOfSchema: () => undefined,
  check: (value, q) => {
    const list = value as string[];
    if (list.length !== 2) return { rule: list.length < 2 ? 'minItems' : 'maxItems', message: BOTH_DAYS };
    if (list.some((v) => v === '')) return { rule: 'minItems', message: BOTH_DAYS };
    for (const text of list) {
      const found = dayProblem(text, q);
      if (found) return found;
    }
    return (list[0] as string) > (list[1] as string) ? { rule: 'order', message: END_FIRST } : undefined;
  },
  message: (rule) => (rule === 'minItems' || rule === 'maxItems' ? BOTH_DAYS : rule === 'pattern' || rule === 'maxLength' || rule === 'minLength' ? DAY_SENTENCE : undefined),
  render: (value) => (Array.isArray(value) ? value.join(' to ') : asText(value)),
};

/** A time of day HH:MM from 00:00 to 23:59, with an earliest and a latest time. */
export const time: InputHandler = {
  type: 'time',
  hasOptions: false,
  isList: false,
  isShape: isText,
  normalise: tidyText,
  schema: (q) => ({ type: 'string', minLength: 1, maxLength: 5, pattern: TIME_PATTERN, ...limits(q) }),
  oneOfSchema: () => undefined,
  check: (value, q) => (isClockTime(asText(value)) ? outside(asText(value), q, 'a time', byText) : { rule: 'pattern', message: TIME_SENTENCE }),
  message: (rule) => (rule === 'pattern' || rule === 'maxLength' ? TIME_SENTENCE : undefined),
  render: (value) => asText(value),
};

/** A day and a time with the time zone: YYYY-MM-DDTHH:MM and Z or an offset. Earliest and latest compare the instant. */
export const datetime: InputHandler = {
  type: 'datetime',
  hasOptions: false,
  isList: false,
  isShape: isText,
  normalise: tidyText,
  schema: (q) => ({ type: 'string', minLength: 1, maxLength: 22, pattern: MOMENT_PATTERN, ...limits(q) }),
  oneOfSchema: () => undefined,
  check: (value, q) => (isMoment(asText(value)) ? outside(asText(value), q, 'a moment', byInstant) : { rule: 'pattern', message: MOMENT_SENTENCE }),
  message: (rule) => (rule === 'pattern' || rule === 'maxLength' ? MOMENT_SENTENCE : undefined),
  render: (value) => {
    const text = asText(value);
    const at = text.indexOf('T');
    if (!isMoment(text)) return text;
    const zone = text.slice(at + 6);
    return `${text.slice(0, at)} ${text.slice(at + 1, at + 6)} ${zone === 'Z' ? 'UTC' : zone}`;
  },
};
