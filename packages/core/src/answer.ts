import { Validator } from '@cfworker/json-schema';
import { findUncleanText } from './text.js';
import { visibleItems, type Answers } from './conditions.js';
import { failWith, ok, type Problem, type Result } from './errors.js';
import { getQuestion, orderedQuestionIds } from './format/access.js';
import { TEXT_CAPS } from './format/limits.js';
import type { Condition, Container, Form, Item, Question, Version } from './format/types.js';
import { handlerFor, lengthMessage, lengthProblem, type AnswerValue, type JsonSchema } from './inputs/index.js';

const DRAFT_2020_12 = 'https://json-schema.org/draft/2020-12/schema';

/** The name is in the answer. `properties` is listed too, so strict validators know the name. */
function present(name: string): JsonSchema {
  return { type: 'object', required: [name], properties: { [name]: {} } };
}

/** The schema of "this condition holds", for the source question. */
function conditionSchema(c: Condition, source: Question): JsonSchema {
  const name = source.dataName;
  if (c.op === 'given') return present(name);
  const match = handlerFor(source.type).oneOfSchema(source, c.values);
  const oneOf: JsonSchema = { type: 'object', required: [name], properties: { [name]: match ?? {} } };
  return c.op === 'noneOf' ? { allOf: [present(name), { not: oneOf }] } : oneOf;
}

/**
 * The fragments that must all hold for an item to be shown: its own condition, those of the Sections, Pages and Stages around it,
 * and those of the chain above each source. false = never shown. `path` holds the items being read, so a loop ends (F-CND-09).
 */
function visibility(form: Form, item: Item, parents: Map<string, Container>, path = new Set<string>()): JsonSchema[] | false {
  if (path.has(item.id)) return false;
  path.add(item.id);
  const out: JsonSchema[] = [];
  for (let at: Item | undefined = item; at; at = parents.get(at.id)) {
    const c = at.condition;
    if (!c) continue;
    const source = getQuestion(form, c.questionId);
    const above = source ? visibility(form, source, parents, path) : false;
    if (!source || above === false) {
      path.delete(item.id);
      return false;
    }
    out.push(conditionSchema(c, source), ...above);
  }
  path.delete(item.id);
  return out;
}

/**
 * JSON Schema draft 2020-12 of the answers to a form, conditions included (D-09, F-CND-07).
 * Applies to normalised answers: empty values are absent. A hidden question must be absent. A shown required one must be present.
 */
export function jsonSchemaFor(source: Form | { form: Form }): JsonSchema {
  const form = 'items' in source ? source : source.form;
  const properties: Record<string, JsonSchema> = {};
  const required: string[] = [];
  const allOf: JsonSchema[] = [];
  const parents = new Map<string, Container>();
  for (const item of Object.values(form.items)) if (item.kind === 'container') for (const child of item.children) parents.set(child, item);
  for (const id of orderedQuestionIds(form)) {
    const q = getQuestion(form, id);
    if (!q) continue;
    properties[q.dataName] = handlerFor(q.type).schema(q);
    const shown = visibility(form, q, parents);
    if (shown === false) allOf.push({ not: present(q.dataName) });
    else if (shown.length === 0) {
      if (q.required) required.push(q.dataName);
    } else {
      allOf.push({
        if: shown.length === 1 ? shown[0] : { allOf: shown },
        then: q.required ? present(q.dataName) : {},
        else: { not: present(q.dataName) },
      });
    }
  }
  const schema: JsonSchema = { $schema: DRAFT_2020_12, type: 'object', additionalProperties: false, properties, required };
  if (allOf.length > 0) schema['allOf'] = allOf;
  return schema;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const validators = new WeakMap<object, Validator>();

function validatorFor(schema: JsonSchema): Validator {
  let v = validators.get(schema);
  if (!v) {
    v = new Validator(schema, '2020-12', false);
    validators.set(schema, v);
  }
  return v;
}

// The keywords that only wrap the real cause of a mistake.
const WRAPPERS = new Set(['allOf', 'if', 'properties', 'items', 'not', 'additionalProperties', 'false', 'contains']);

const MESSAGES: Record<string, string> = {
  required: 'Please fill in this field',
  minLength: 'Please fill in this field',
  maxLength: 'This answer is too long',
  enum: 'Pick one of the options',
  type: 'This answer has the wrong format',
  pattern: 'This answer has the wrong format',
  minItems: 'Choose at least one of these',
  maxItems: 'You chose too many options here',
  uniqueItems: 'Each option can be chosen once',
};

export interface ValidateOptions {
  /** `refuse` (default, the server) answers E_HIDDEN_ANSWER. `strip` (the fill page) drops the value. */
  hidden?: 'refuse' | 'strip';
}

/**
 * Checks an answer against a published version. Returns the normalised values, or every problem at once.
 * Order: characters (E_BAD_REQUEST), shape (E_VALIDATION, never a throw), hidden (E_HIDDEN_ANSWER), schema (E_VALIDATION).
 */
export function validateAnswer(version: Pick<Version, 'form' | 'answerSchema'>, input: unknown, options: ValidateOptions = {}): Result<Answers> {
  const unclean = findUncleanText(input);
  if (unclean !== undefined) return failWith('E_BAD_REQUEST', [{ path: unclean, rule: 'characters', message: 'The text holds characters that cannot be stored.' }]);
  if (!isRecord(input)) return failWith('E_VALIDATION', [{ path: '', rule: 'type', message: 'The answer must be an object.' }]);

  const { form } = version;
  const byName = new Map<string, Question>();
  for (const id of orderedQuestionIds(form)) {
    const q = getQuestion(form, id);
    if (q) byName.set(q.dataName, q);
  }

  const shape: Problem[] = [];
  const values: Answers = {};
  for (const [name, raw] of Object.entries(input)) {
    const q = byName.get(name);
    if (!q) {
      shape.push({ path: name, rule: 'unknown', message: 'There is no such question.' });
      continue;
    }
    const handler = handlerFor(q.type);
    if (!handler.isShape(raw)) {
      shape.push({ path: q.id, rule: 'type', message: 'This answer has the wrong format' });
      continue;
    }
    const value: AnswerValue | undefined = handler.normalise(raw, q);
    if (value !== undefined) values[name] = value;
  }
  if (shape.length > 0) return failWith('E_VALIDATION', shape);

  const shown = new Set(visibleItems(form, values));
  const hidden: Problem[] = [];
  for (const name of Object.keys(values)) {
    const q = byName.get(name);
    if (q && !shown.has(q.id)) {
      hidden.push({ path: q.id, rule: 'hidden', message: `'${q.label}' is not shown for these answers, so it cannot be answered.` });
      if (options.hidden === 'strip') delete values[name];
    }
  }
  if (hidden.length > 0 && options.hidden !== 'strip') return failWith('E_HIDDEN_ANSWER', hidden);

  const checked = checkProblems(byName, values);
  const problems = [...lengthProblems(byName, values), ...checked];
  const reported = new Set(checked.map((p) => p.path));
  const result = validatorFor(version.answerSchema).validate(values);
  if (result.valid && problems.length === 0) return ok(values);
  const seen = new Set<string>(problems.map((p) => `${p.path}|${p.rule}`));
  for (const p of problems) if (p.rule === 'length') seen.add(`${p.path}|length`);
  for (const e of result.valid ? [] : result.errors) {
    if (WRAPPERS.has(e.keyword)) continue;
    const inside = e.instanceLocation.split('/')[1];
    const named = e.keyword === 'required' && inside === undefined ? /"([^"]+)"/.exec(e.error)?.[1] : inside;
    const q = named === undefined ? undefined : byName.get(named);
    const path = q?.id ?? named ?? '';
    // The parts of an address have their own problems from the handler (one for each part). The schema says the same again.
    if (q?.type === 'address' && reported.has(path)) continue;
    const key = `${path}|${e.keyword}`;
    if (seen.has(key) || ((e.keyword === 'maxLength' || e.keyword === 'minLength') && seen.has(`${path}|length`))) continue;
    seen.add(key);
    problems.push({ path, rule: e.keyword, message: (q === undefined ? undefined : handlerFor(q.type).message?.(e.keyword, q)) ?? MESSAGES[e.keyword] ?? e.error });
  }
  return failWith('E_VALIDATION', problems);
}

/** Text answers outside the limits of the designer or the cap of the type, with the sentence that says by how much (D-38). Same code in the browser. */
function lengthProblems(byName: Map<string, Question>, values: Answers): Problem[] {
  const out: Problem[] = [];
  for (const [name, value] of Object.entries(values)) {
    const q = byName.get(name);
    if (!q || (q.type !== 'shortText' && q.type !== 'longText') || typeof value !== 'string') continue;
    const problem = lengthProblem(value, { min: q.minLength, max: q.maxLength ?? TEXT_CAPS[q.type] });
    if (problem) out.push({ path: q.id, rule: 'length', message: lengthMessage(problem) });
  }
  return out;
}

/** Rules the JSON Schema cannot say, such as the range of a number. The sentence is the handler's. Same code in the browser. */
function checkProblems(byName: Map<string, Question>, values: Answers): Problem[] {
  const out: Problem[] = [];
  for (const [name, value] of Object.entries(values)) {
    const q = byName.get(name);
    const found = q === undefined ? undefined : handlerFor(q.type).check?.(value, q);
    if (!q || !found) continue;
    for (const one of Array.isArray(found) ? found : [found]) out.push({ path: q.id, rule: one.rule, message: one.message });
  }
  return out;
}

/** The label of each answered question and the text of the answer, by data name (for the list of answers). */
export function answerLabels(form: Form, values: Answers): Record<string, { question: string; answer: string }> {
  const out: Record<string, { question: string; answer: string }> = {};
  for (const id of orderedQuestionIds(form)) {
    const q = getQuestion(form, id);
    if (!q || !Object.hasOwn(values, q.dataName)) continue;
    const value = values[q.dataName];
    if (value !== undefined) out[q.dataName] = { question: q.label, answer: handlerFor(q.type).render(value, q) };
  }
  return out;
}
