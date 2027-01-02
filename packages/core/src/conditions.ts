import type { Problem } from './errors.js';
import { getQuestion, optionsOf, optionValues, orderedItemIds, orderedQuestionIds } from './format/access.js';
import type { Condition, Form, InputType, Item, Question } from './format/types.js';
import { INPUT_HANDLERS, type AnswerValue } from './inputs/index.js';

/** Answers by data name. Text for the inputs with one value (an option value for a choice), a list of option values for checkboxes, an object of parts for an address. */
export type Answers = Record<string, AnswerValue>;

type Op = Condition['op'];

/** The rules a designer may choose for a question as the source of a condition. Text offers only "given". */
export function allowedOps(type: InputType): Op[] {
  return (INPUT_HANDLERS[type].hasOptions && type !== 'ranking') || type === 'yesNo' || type === 'rating' ? ['oneOf', 'noneOf', 'given'] : ['given'];
}

function valueOf(answers: Answers, dataName: string): AnswerValue | undefined {
  return Object.hasOwn(answers, dataName) ? answers[dataName] : undefined;
}

function chosen(value: AnswerValue | undefined): string[] {
  if (value === undefined || typeof value === 'object' && !Array.isArray(value)) return [];
  return Array.isArray(value) ? value : [value];
}

function isGiven(value: AnswerValue | undefined): boolean {
  if (value === undefined) return false;
  if (typeof value === 'string') return value.trim() !== '';
  return Array.isArray(value) ? value.length > 0 : Object.keys(value).length > 0;
}

function holds(condition: Condition, source: Question, answers: Answers): boolean {
  const value = valueOf(answers, source.dataName);
  if (condition.op === 'given') return isGiven(value);
  // "None of" waits for an answer, so a question is not shown for something nobody answered.
  if (condition.op === 'noneOf' && !isGiven(value)) return false;
  const values = optionValues(source, condition.values);
  const any = chosen(value).some((v) => values.includes(v));
  return condition.op === 'oneOf' ? any : !any;
}

/**
 * The ids of the questions and the information texts that are shown for these answers, in order.
 * A question is shown when it has no condition, or when its source is shown and the condition holds, and when every Section, Page
 * and Stage around it is shown (F-CND-09). A Section, a Page or a Stage has a condition like a question.
 * A source that is missing or not earlier cannot be read, so its dependant is hidden.
 */
export function visibleItems(form: Form, answers: Answers): string[] {
  const shown = new Set<string>();
  const order: string[] = [];
  const seen = new Set<string>();
  const show = (id: string, parentShown: boolean): void => {
    if (seen.has(id)) return;
    seen.add(id);
    const item = Object.hasOwn(form.items, id) ? form.items[id] : undefined;
    if (!item) return;
    const c = item.condition;
    const source = c && shown.has(c.questionId) ? getQuestion(form, c.questionId) : undefined;
    const open = parentShown && (!c || (source !== undefined && holds(c, source, answers)));
    if (item.kind === 'question' || item.kind === 'info') {
      if (open) {
        if (item.kind === 'question') shown.add(id);
        order.push(id);
      }
      return;
    }
    for (const child of item.children) show(child, open);
  };
  show(form.root, true);
  return order;
}

/** Ids of the shown questions that must be answered. A hidden question is never required. */
export function requiredQuestions(form: Form, answers: Answers): string[] {
  return visibleItems(form, answers).filter((id) => getQuestion(form, id)?.required === true);
}

/** The answers without those of hidden questions. Names that are no question are kept, so the caller can refuse them. */
export function stripHidden(form: Form, answers: Answers): Answers {
  const visible = new Set(visibleItems(form, answers));
  const hidden = new Set<string>();
  for (const id of orderedQuestionIds(form)) {
    const q = getQuestion(form, id);
    if (q && !visible.has(id)) hidden.add(q.dataName);
  }
  const out: Answers = {};
  for (const [name, value] of Object.entries(answers)) if (!hidden.has(name)) out[name] = value;
  return out;
}

/** Ids of the questions whose condition names this question. */
export function dependantsOf(form: Form, id: string): string[] {
  return orderedQuestionIds(form).filter((q) => getQuestion(form, q)?.condition?.questionId === id);
}

/** The line in the editor: If "Did you enjoy it?" is No. Nothing for a question without a usable condition. */
export function describeCondition(form: Form, question: Question): string | undefined {
  const c = question.condition;
  if (!c) return undefined;
  const source = getQuestion(form, c.questionId);
  if (!source) return undefined;
  const labels = (c.values ?? []).map((v) => optionsOf(source)?.find((o) => o.id === v)?.label ?? v);
  const head = `If "${source.label}" is`;
  if (c.op === 'given') return `${head} given`;
  if (c.op === 'oneOf') return labels.length === 1 ? `${head} ${labels[0]}` : `${head} one of ${labels.join(', ')}`;
  return `${head} none of ${labels.join(', ')}`;
}

const WORDS = { question: 'Question', section: 'Section', page: 'Page', stage: 'Stage' } as const;

function nameOf(item: Item): string {
  if (item.kind === 'question') return `${WORDS.question} '${item.label}'`;
  if (item.kind === 'info') return `Information text '${item.text.slice(0, 40)}'`;
  return `${WORDS[item.level ?? 'section']} '${item.title ?? 'without a title'}'`;
}

/** Every condition that cannot work, each naming the questions, Sections, Pages or Stages affected (F-CND-06, F-CND-09). Publishing waits until this is empty. */
export function findProblems(form: Form): Problem[] {
  const problems: Problem[] = [];
  // The reading order of every item. A part is before its own questions, so a source inside the part is not earlier than the part.
  const place = new Map(orderedItemIds(form).map((id, i) => [id, i]));
  for (const id of orderedItemIds(form)) {
    const item = form.items[id];
    const c = item?.condition;
    if (!item || !c) continue;
    const me = nameOf(item);
    const add = (rule: string, message: string): void => void problems.push({ path: id, rule, message });
    const source = getQuestion(form, c.questionId);
    const at = place.get(id) ?? 0;
    const sourceAt = place.get(c.questionId);
    if (c.questionId === id) {
      add('condition-self', `${me} depends on itself.`);
    } else if (!source || sourceAt === undefined) {
      add('condition-deleted', `${me} depends on a question that was deleted.`);
    } else if (sourceAt > at) {
      add('condition-later', `${me} depends on '${source.label}' which is now below it.`);
    } else if (!allowedOps(source.type).includes(c.op)) {
      add('condition-op', `${me} uses a rule that '${source.label}' cannot give.`);
    } else if (c.op !== 'given') {
      const values = c.values ?? [];
      if (values.length === 0) add('condition-values', `${me} has a condition with no choice selected.`);
      else if (values.some((v) => !optionsOf(source)?.some((o) => o.id === v))) {
        add('condition-option', `${me} waits for a choice of '${source.label}' that no longer exists.`);
      }
    }
  }
  return problems;
}
