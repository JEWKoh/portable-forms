import type { Form } from './types.js';

export const MAX_QUESTIONS = 100;
export const MAX_SECTIONS = 50;
export const MAX_PAGES = 20;
export const MAX_STAGES = 10;
export const COUNT_SHOWN_FROM = 80;
export const MAX_INFO_TEXTS = 50;
export const MAX_INFO_TEXT = 2000;
export const MAX_CLOSING = 2000;

export function questionCount(form: Form): number {
  let n = 0;
  for (const item of Object.values(form.items)) if (item.kind === 'question') n++;
  return n;
}

/** Information texts do not count as questions, and have a limit of their own. */
export function infoCount(form: Form): number {
  let n = 0;
  for (const item of Object.values(form.items)) if (item.kind === 'info') n++;
  return n;
}

function containersOf(form: Form, level: 'page' | 'stage' | undefined): number {
  let n = 0;
  for (const item of Object.values(form.items)) if (item.kind === 'container' && item.id !== form.root && item.level === level) n++;
  return n;
}

/** Containers other than the root that are neither a Page nor a Stage. */
export function sectionCount(form: Form): number {
  return containersOf(form, undefined);
}

export function pageCount(form: Form): number {
  return containersOf(form, 'page');
}

export function stageCount(form: Form): number {
  return containersOf(form, 'stage');
}

/** "80 of 100 questions" from 80 questions on, otherwise nothing. */
export function countLabel(form: Form): string | undefined {
  const n = questionCount(form);
  return n >= COUNT_SHOWN_FROM ? `${n} of ${MAX_QUESTIONS} questions` : undefined;
}

/** The most characters a text question takes when the designer sets no most (D-37). */
export const TEXT_CAPS = { shortText: 500, longText: 5000 } as const;

function isWhole(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

/** The sentence for a broken limit on characters, or undefined when the limits are fine. Short text and message box only. */
export function textLimitProblem(type: unknown, min: unknown, max: unknown): string | undefined {
  if (min === undefined && max === undefined) return undefined;
  if (type !== 'shortText' && type !== 'longText') return 'Only short text and a message box have limits on characters.';
  const cap = TEXT_CAPS[type];
  if ((min !== undefined && !isWhole(min)) || (max !== undefined && !isWhole(max))) {
    if (max !== undefined && typeof max === 'number' && Number.isInteger(max) && max < 1) return 'The most must be at least 1.';
    return 'Limits on characters are whole numbers of 1 or more.';
  }
  if (max !== undefined && max > cap) return `The most cannot be above ${cap}.`;
  if (min !== undefined && min > cap) return `The fewest cannot be above ${cap}.`;
  if (min !== undefined && max !== undefined && min > max) return 'The fewest cannot be above the most.';
  return undefined;
}
