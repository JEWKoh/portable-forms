import { getQuestion, validateAnswer, type Problem, type Version } from '@portable-forms/core';
import type { AnswerStore } from './store';

const EMAIL_SENTENCE = 'Enter an email address, for example name@example.com.';

/** One sentence for a broken rule, in the words of UIUX.md. */
function sentence(form: AnswerStore['form'], problem: Problem): string {
  const q = getQuestion(form, problem.path);
  if (q?.type === 'checkboxes' && problem.rule === 'minItems' && q.minChoices !== undefined) return `Choose at least ${q.minChoices}.`;
  if (q?.type === 'checkboxes' && problem.rule === 'maxItems' && q.maxChoices !== undefined) return `Choose at most ${q.maxChoices}.`;
  if (q?.type === 'email' && (problem.rule === 'pattern' || problem.rule === 'format' || problem.rule === 'type')) return EMAIL_SENTENCE;
  return problem.message === '' ? 'Check this answer.' : problem.message;
}

export interface Checked {
  /** Mistakes by question id. */
  errors: Map<string, string>;
  /** Mistakes that belong to no single question. */
  general: string[];
}

/** The same check as the server, from the same core code, with hidden answers stripped. All mistakes at once (F-FIL-02). */
export function check(store: AnswerStore, version: Pick<Version, 'form' | 'answerSchema'>): Checked {
  const result = validateAnswer(version, store.answersToSend(), { hidden: 'strip' });
  const errors = new Map<string, string>();
  const general: string[] = [];
  if (result.ok) return { errors, general };
  for (const problem of result.problems) {
    if (getQuestion(store.form, problem.path)) {
      if (!errors.has(problem.path)) errors.set(problem.path, sentence(store.form, problem));
    } else general.push(problem.message === '' ? 'Check the answers.' : problem.message);
  }
  return { errors, general };
}
