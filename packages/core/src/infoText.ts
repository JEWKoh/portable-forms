import { visibleItems, type Answers } from './conditions.js';
import { getQuestion, orderedItemIds } from './format/access.js';
import type { Form, Question } from './format/types.js';
import { ID_PATTERN } from './ids.js';
import { handlerFor, type AnswerValue } from './inputs/index.js';

/** A mark is two braces, an id and two braces. Anything else between the braces is a mark that is not well formed. */
const MARK = /\{\{([^{}]*)\}\}/g;

/** The answer to a question as words for people, with the labels of the options. Nothing for no answer. A list reads one by one. */
export function answerText(question: Question, value: AnswerValue | undefined): string {
  if (value === undefined) return '';
  const handler = handlerFor(question.type);
  if (typeof value === 'object' && !Array.isArray(value)) return handler.render(value, question);
  const one = (v: string): string => handler.render(handler.isList ? [v] : v, question);
  return Array.isArray(value) ? value.map(one).join('; ') : one(value);
}

/**
 * The words of an information text, with each mark `{{id}}` replaced by the answer to that question as plain text (D-84, D-96).
 * `answers` are by data name. A mark gives nothing when its id is no question, when the question is not before the text, when it is
 * not shown, when it has no answer, and when the mark is not well formed. The result is text for a paragraph, never markup, and an
 * answer is not read for marks again. Nothing is shortened: the answer is as long as the form took it.
 */
export function fillMarks(form: Form, infoId: string, answers: Answers): string {
  const info = Object.hasOwn(form.items, infoId) ? form.items[infoId] : undefined;
  if (info?.kind !== 'info') return '';
  if (!info.text.includes('{{')) return info.text;
  const order = orderedItemIds(form);
  const at = order.indexOf(infoId);
  const shown = new Set(visibleItems(form, answers));
  return info.text.replace(MARK, (_mark, inner: string) => {
    if (!ID_PATTERN.test(inner)) return '';
    const question = getQuestion(form, inner);
    const place = order.indexOf(inner);
    if (!question || place < 0 || place > at || !shown.has(inner)) return '';
    return answerText(question, Object.hasOwn(answers, question.dataName) ? answers[question.dataName] : undefined);
  });
}
