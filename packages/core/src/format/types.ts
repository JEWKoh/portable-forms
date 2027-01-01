/** Form format version 1 (D-03, openapi.yaml schema Form). */

export const INPUT_TYPES = ['shortText', 'longText', 'email', 'radio', 'checkboxes'] as const;
export type InputType = (typeof INPUT_TYPES)[number];

export function isInputType(value: unknown): value is InputType {
  return typeof value === 'string' && (INPUT_TYPES as readonly string[]).includes(value);
}

export interface Option {
  id: string;
  label: string;
  /** Made from the label. Answers hold it. Follows the label until the question is published, then it is frozen (D-21). */
  value: string;
}

/** Shown when the earlier question `questionId` has an answer that fits. No condition means always shown. */
export interface Condition {
  questionId: string;
  op: 'oneOf' | 'noneOf' | 'given';
  /** Option ids for oneOf and noneOf. */
  values?: string[];
}

export interface Question {
  id: string;
  kind: 'question';
  type: InputType;
  label: string;
  help?: string;
  required: boolean;
  dataName: string;
  options?: Option[];
  condition?: Condition;
}

/** An ordered list of ids. Part 1 has one container, the root. Sections can hold lists later. */
export interface Container {
  id: string;
  kind: 'container';
  children: string[];
}

export type Item = Question | Container;

/** What was published for one question id: its data name and the values of its options, for good. */
export interface FrozenName {
  dataName: string;
  options?: Record<string, string>;
}

export type FormStatus = 'draft' | 'published' | 'closed';

export interface Form {
  formatVersion: number;
  id: string;
  /** Owned by the store. Core commands never change it. */
  revision: number;
  title: string;
  description?: string;
  status: FormStatus;
  publishedVersion?: number;
  createdAt?: string;
  updatedAt?: string;
  /** Id of the top container. */
  root: string;
  /** Owned by the store, written by publishing, never inside a version's copy of the form (D-21). */
  frozenNames?: Record<string, FrozenName>;
  items: Record<string, Item>;
}

/** A published, frozen copy (D-08). */
export interface Version {
  formId: string;
  version: number;
  publishedAt: string;
  form: Form;
  answerSchema: Record<string, unknown>;
}
