import type { Answers } from './conditions.js';
import type { Form, Question } from './format/types.js';
import type { AnswerValue } from './inputs/index.js';

/** The answer to a question as words for people, with option labels. Nothing for no answer. */
export function answerText(...args: [Question, AnswerValue | undefined]): string {
  return `stub ${args.length}`;
}

/**
 * The words of an information text, with each mark `{{id}}` replaced by the answer to that earlier, shown question as plain text (D-84, D-96).
 * A mark that names no earlier shown question with an answer, and a mark that is not well formed, gives nothing.
 */
export function fillMarks(...args: [Form, string, Answers]): string {
  return `stub ${args.length}`;
}
