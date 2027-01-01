import { ADDRESS_PARTS, addressProblems, getQuestion, phoneMessage, validateAnswer, type Answers, type Problem, type Question, type Version } from '@portable-forms/core';
import { partKey, type AnswerStore } from './store';

const EMAIL_SENTENCE = 'Enter an email address, for example name@example.com.';

/** One sentence for a broken rule, in the words of UIUX.md. */
function sentence(store: AnswerStore, problem: Problem): string {
  const form = store.form;
  const q = getQuestion(form, problem.path);
  if (q?.type === 'checkboxes' && problem.rule === 'minItems' && q.minChoices !== undefined) return `Choose at least ${q.minChoices}.`;
  if (q?.type === 'checkboxes' && problem.rule === 'maxItems' && q.maxChoices !== undefined) return `Choose at most ${q.maxChoices}.`;
  // The phone says the country and shows an example number of it.
  if (q?.type === 'phone' && problem.rule !== 'required') return phoneMessage(store.countryOf(q.id));
  if (q?.type === 'email' && (problem.rule === 'pattern' || problem.rule === 'format' || problem.rule === 'type')) return EMAIL_SENTENCE;
  return problem.message === '' ? 'Check this answer.' : problem.message;
}

/**
 * Each broken part of an address has its own sentence, under its own field. An address that is required and empty marks every part that is
 * not optional. Any other mistake of the address stands under the group.
 */
function addressMistakes(store: AnswerStore, q: Question, problem: Problem, errors: Map<string, string>): void {
  const isPart = (ADDRESS_PARTS as readonly string[]).includes(problem.rule);
  if (isPart) {
    const key = partKey(q.id, problem.rule);
    if (!errors.has(key)) errors.set(key, problem.message);
  } else if (problem.rule === 'required') {
    for (const missing of addressProblems({}, q)) errors.set(partKey(q.id, missing.part), missing.message);
  } else if (!errors.has(q.id)) errors.set(q.id, sentence(store, problem));
}

export interface Checked {
  /** Mistakes by question id. */
  errors: Map<string, string>;
  /** Mistakes that belong to no single question. */
  general: string[];
  /** The answers as the server will store them: trimmed, a phone without its separators. Empty when something is wrong. */
  values: Answers;
}

/** The same check as the server, from the same core code, with hidden answers stripped. All mistakes at once (F-FIL-02). */
export function check(store: AnswerStore, version: Pick<Version, 'form' | 'answerSchema'>): Checked {
  const result = validateAnswer(version, store.answersToSend(), { hidden: 'strip' });
  const errors = new Map<string, string>();
  const general: string[] = [];
  let values: Answers = {};
  if (result.ok) values = result.value;
  else {
    for (const problem of result.problems) {
      const q = getQuestion(store.form, problem.path);
      if (q?.type === 'address') addressMistakes(store, q, problem, errors);
      else if (q) {
        if (!errors.has(problem.path)) errors.set(problem.path, sentence(store, problem));
      } else general.push(problem.message === '' ? 'Check the answers.' : problem.message);
    }
  }
  // A doubtful number such as 1,234 is asked about. The sentence replaces the one about its form.
  for (const id of store.pendingNumbers()) errors.set(id, 'Choose which number you mean.');
  return { errors, general, values };
}
