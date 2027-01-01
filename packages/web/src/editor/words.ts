import { getQuestion, type Form } from '@portable-forms/core';

function plural(n: number): string {
  return `${n} ${n === 1 ? 'question depends' : 'questions depend'}`;
}

/** The notice after a move or a delete that leaves questions with a condition on a later or missing question. */
export function impact(count: number, label: string): string {
  return `${plural(count)} on "${label}". Choose a new condition for them or make them always visible.`;
}

/** The level of indent: how many questions lead up to this one through conditions. */
export function levelOf(form: Form, id: string): number {
  let level = 0;
  const seen = new Set<string>([id]);
  let next = getQuestion(form, id)?.condition?.questionId;
  while (next !== undefined && !seen.has(next) && getQuestion(form, next)) {
    level++;
    seen.add(next);
    next = getQuestion(form, next)?.condition?.questionId;
  }
  return level;
}

/** The notice after a section and its questions were deleted, and other questions had a condition on them. */
export function impactGone(count: number): string {
  return `${plural(count)} on the deleted questions. Choose a new condition for them or make them always visible.`;
}
