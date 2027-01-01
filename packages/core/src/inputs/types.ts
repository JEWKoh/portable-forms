import type { Condition, InputType, Question } from '../format/types.js';

export type AnswerValue = string | string[];
export type JsonSchema = Record<string, unknown>;

/**
 * Everything one input type knows. A new type is a new handler file and a line in inputs/index.ts.
 * The order of use: isShape, then normalise, then the schema checks the rest.
 */
export interface InputHandler {
  type: InputType;
  /** The question holds a list of options. */
  hasOptions: boolean;
  /** The answer is a list of texts. The CSV writes each one through `render`. */
  isList: boolean;
  /** Is the value of the right kind (text, or a list of text)? Never throws. */
  isShape(value: unknown): boolean;
  /** Tidy a value of the right shape. undefined means "not answered". */
  normalise(value: unknown, question: Question): AnswerValue | undefined;
  /** JSON Schema of one answer to this question. */
  schema(question: Question): JsonSchema;
  /** JSON Schema that holds when the answer is the value of one of these option ids. undefined where the type has no such rule. */
  oneOfSchema(question: Question, values: Condition['values']): JsonSchema | undefined;
  /** A rule the JSON Schema cannot say (a range of decimals). Runs on a normalised value of the right shape. */
  check?(value: AnswerValue, question: Question): { rule: string; message: string } | undefined;
  /** The sentence for a broken schema keyword of this input, or undefined for the general sentence. */
  message?(rule: string, question: Question): string | undefined;
  /** The answer as text for people, with option labels. */
  render(value: AnswerValue, question: Question): string;
}
