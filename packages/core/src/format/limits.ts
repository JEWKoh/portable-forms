import type { Form } from './types.js';

export const MAX_QUESTIONS = 100;
export const MAX_SECTIONS = 50;
export const COUNT_SHOWN_FROM = 80;

export function questionCount(form: Form): number {
  let n = 0;
  for (const item of Object.values(form.items)) if (item.kind === 'question') n++;
  return n;
}

/** Containers other than the root. */
export function sectionCount(form: Form): number {
  let n = 0;
  for (const item of Object.values(form.items)) if (item.kind === 'container' && item.id !== form.root) n++;
  return n;
}

/** "80 of 100 questions" from 80 questions on, otherwise nothing. */
export function countLabel(form: Form): string | undefined {
  const n = questionCount(form);
  return n >= COUNT_SHOWN_FROM ? `${n} of ${MAX_QUESTIONS} questions` : undefined;
}
