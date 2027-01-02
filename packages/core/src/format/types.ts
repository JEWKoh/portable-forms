import type { Purpose } from '../inputs/purpose.js';

/** Form format version 4 (D-03, D-22, D-45, D-79, openapi.yaml schema Form). */

export const INPUT_TYPES = ['shortText', 'longText', 'email', 'radio', 'checkboxes', 'phone', 'url', 'number', 'yesNo', 'dropdown', 'rating', 'agree', 'slider', 'rangeSlider', 'date', 'dateRange', 'time', 'datetime', 'ranking', 'address'] as const;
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
  /** Checkboxes only. Fewest and most choices an answer may hold (D-22). */
  minChoices?: number;
  maxChoices?: number;
  /** Short text and message box only. Fewest and most characters, counted by code points (D-37, D-38). No most means the cap of the type. */
  minLength?: number;
  maxLength?: number;
  /** Number only. Text of 1 to 20 characters such as SGD or % (D-45). */
  unit?: string;
  /** Number, slider and range slider. Smallest and largest value, as decimal texts so no binary rounding happens (D-45). */
  min?: string;
  max?: string;
  /** Number only. Most places after the point, a whole number from 0 to 10. */
  decimals?: number;
  /** Rating only. Whole number from 3 to 10. No value means 5. */
  stars?: number;
  /** Slider and range slider only. Decimal text above 0. The largest minus the smallest is a whole number of steps (D-49). */
  step?: string;
  /** Date, date range (a day YYYY-MM-DD), time (HH:MM) and date and time (a moment with its offset). Earliest not after latest (D-49). */
  earliest?: string;
  latest?: string;
  /** Phone and address. The start country of the country field, two capital letters of the list of countries. Singapore when missing (D-51). */
  country?: string;
  /** Short text only. What the browser may fill in, a word of HTML autocomplete such as name. Nothing when missing (D-62). */
  purpose?: Purpose;
  /** Address only. Old files only: read and ignored, never written. The country of the answer decides the shape (D-52). */
  addressKind?: 'sg' | 'any';
  /** Rating only. Format 4. Answers may be halves such as "3.5". Missing means whole stars (D-83). */
  halfStars?: boolean;
}

export const LAYOUTS = ['all', 'scroll', 'wizard'] as const;
/** `all` is one long page with load all, `scroll` is one long page that loads as you scroll, `wizard` is Pages (D-81). */
export type Layout = (typeof LAYOUTS)[number];

export function isLayout(value: unknown): value is Layout {
  return typeof value === 'string' && (LAYOUTS as readonly string[]).includes(value);
}

export const LEVELS = ['page', 'stage'] as const;
export type Level = (typeof LEVELS)[number];

export function isLevel(value: unknown): value is Level {
  return typeof value === 'string' && (LEVELS as readonly string[]).includes(value);
}

/**
 * An ordered list of ids. The root holds sections and questions, or Pages, or Stages (D-79).
 * Without a level a container is a Section: a title and questions only (D-22).
 */
export interface Container {
  id: string;
  kind: 'container';
  /** Format 4. `page` or `stage`. Missing means a Section. The root has none. */
  level?: Level;
  /** Sections, Pages and Stages. The root has none. */
  title?: string;
  /** Pages only. The Page holds a declaration: an information text and the question "I agree" (D-84). */
  declaration?: boolean;
  /** Shown when the earlier question has an answer that fits, as for a question. What is hidden is not required, not sent and not stored (F-CND-09). The root has none. */
  condition?: Condition;
  children: string[];
}

/** An information text: words on the page, no answer, no data name (D-84). Format 4. A mark `{{id}}` shows the answer to an earlier question. */
export interface InfoItem {
  id: string;
  kind: 'info';
  text: string;
  /** An information text has no condition, so that every item that has one is a question or a container. */
  condition?: undefined;
}

export type Item = Question | Container | InfoItem;

/** What was published for one question id: its data name and the values of its options, for good. */
export interface FrozenName {
  dataName: string;
  options?: Record<string, string>;
}

/** What a question is called until somebody gives it a text. The editor shows it as a placeholder. */
export const UNNAMED_QUESTION = 'Untitled question';

/** An option is called "Option 1" until somebody gives it a text. The editor shows that as a placeholder. */
export const isUnnamedOption = (label: string): boolean => /^Option \d+$/.test(label);

/** A choice needs something to choose from. */
export const MIN_OPTIONS = 2;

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
  /** ISO time text in UTC. After it the form takes no answers. Belongs to the live form, not to a version's copy (D-32). */
  closesAt?: string;
  /** Whole number, 1 to 10,000. Live form only (D-32). */
  maxAnswers?: number;
  /** Format 4. How the form is shown. Missing means `all`, one long page with load all (D-80, D-81). Frozen with the published version. */
  layout?: Layout;
  /** Format 4. A Wizard shows a Page to check answers before Send. Missing means true (D-86). Frozen with the published version. */
  review?: boolean;
  /** Format 4. The words on the page after a successful send. Missing means "Your answer was sent." (D-84). Frozen with the published version. */
  closing?: string;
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
