import { compareDecimal, isDecimalText } from '../inputs/decimal.js';

/** Settings of the simple inputs of Part 3 (D-45). Every one belongs to its own type and nothing else. */
export const DEFAULT_STARS = 5;
export const MIN_STARS = 3;
export const MAX_STARS = 10;
export const MAX_DECIMALS = 10;
export const MAX_UNIT = 20;
/** The fixed most of a phone number (E.164) and of a web address. The designer cannot change them. */
export const PHONE_DIGITS = 15;
export const URL_MAX = 2048;

type Doc = Record<string, unknown>;

function isWhole(value: unknown, least: number, most: number): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= least && value <= most;
}

/** The sentence for a broken setting of a simple input, or undefined when the settings are fine. Works on what a file or a client sent. */
export function inputSettingsProblem(type: unknown, q: Doc): string | undefined {
  const has = (key: string): boolean => q[key] !== undefined;
  if (has('unit')) {
    if (type !== 'number') return 'Only a number question has a unit.';
    if (typeof q['unit'] !== 'string' || q['unit'].trim().length < 1 || q['unit'].length > MAX_UNIT) return `The unit has 1 to ${MAX_UNIT} characters.`;
  }
  for (const [key, word] of [['min', 'smallest'], ['max', 'largest']] as const) {
    if (!has(key)) continue;
    if (type !== 'number') return 'Only a number question has a smallest and a largest.';
    if (typeof q[key] !== 'string' || !isDecimalText(q[key])) return `The ${word} must be a plain number like 12.5.`;
  }
  if (typeof q['min'] === 'string' && typeof q['max'] === 'string' && compareDecimal(q['min'], q['max']) > 0) return 'The smallest cannot be above the largest.';
  if (has('decimals')) {
    if (type !== 'number') return 'Only a number question has decimals.';
    if (!isWhole(q['decimals'], 0, MAX_DECIMALS)) return `Decimals are a whole number from 0 to ${MAX_DECIMALS}.`;
  }
  if (has('stars')) {
    if (type !== 'rating') return 'Only a rating has stars.';
    if (!isWhole(q['stars'], MIN_STARS, MAX_STARS)) return `A rating has ${MIN_STARS} to ${MAX_STARS} stars.`;
  }
  return undefined;
}

/** The types whose options are in the question. Yes/no and rating have fixed ones that the question does not hold. */
export function holdsOptions(type: unknown): boolean {
  return type === 'radio' || type === 'checkboxes' || type === 'dropdown';
}

