import { isPurpose } from '../inputs/purpose.js';
import { isClockTime, isMoment, isRealDay, momentMs } from '../inputs/days.js';
import { isCountryCode } from '../inputs/countries.js';
import { compareDecimal, isDecimalText, isOnStep } from '../inputs/decimal.js';

/** Settings of the simple inputs of Part 3 (D-45). Every one belongs to its own type and nothing else. */
export const DEFAULT_STARS = 5;
export const MIN_STARS = 3;
export const MAX_STARS = 10;
export const MAX_DECIMALS = 10;
export const MAX_UNIT = 20;
/** The fixed most of a phone number (E.164) and of a web address. The designer cannot change them. */
export const PHONE_DIGITS = 15;
export const URL_MAX = 2048;

/** What a slider uses when the designer set nothing (D-49). */
export const DEFAULT_SLIDER = { min: '0', max: '100', step: '1' } as const;

type Doc = Record<string, unknown>;

/** The smallest, the largest and the step of a slider or a range slider, with the defaults filled in. */
export function sliderBounds(q: { min?: string | undefined; max?: string | undefined; step?: string | undefined }): { min: string; max: string; step: string } {
  return { min: q.min ?? DEFAULT_SLIDER.min, max: q.max ?? DEFAULT_SLIDER.max, step: q.step ?? DEFAULT_SLIDER.step };
}

const SLIDERS = ['slider', 'rangeSlider'];
const HAS_RANGE = ['number', 'slider', 'rangeSlider'];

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
    if (!HAS_RANGE.includes(type as string)) return 'Only a number, slider or range slider question has a smallest and a largest.';
    if (typeof q[key] !== 'string' || !isDecimalText(q[key])) return `The ${word} must be a plain number like 12.5.`;
  }
  if (typeof q['min'] === 'string' && typeof q['max'] === 'string' && compareDecimal(q['min'], q['max']) > 0) return 'The smallest cannot be above the largest.';
  const sliderProblem = SLIDERS.includes(type as string) ? slidersProblem(q) : has('step') ? 'Only a slider or range slider question has a step.' : undefined;
  if (sliderProblem !== undefined) return sliderProblem;
  if (has('decimals')) {
    if (type !== 'number') return 'Only a number question has decimals.';
    if (!isWhole(q['decimals'], 0, MAX_DECIMALS)) return `Decimals are a whole number from 0 to ${MAX_DECIMALS}.`;
  }
  if (has('stars')) {
    if (type !== 'rating') return 'Only a rating has stars.';
    if (!isWhole(q['stars'], MIN_STARS, MAX_STARS)) return `A rating has ${MIN_STARS} to ${MAX_STARS} stars.`;
  }
  if (has('halfStars')) {
    if (type !== 'rating') return 'Only a rating can have half stars';
    if (typeof q['halfStars'] !== 'boolean') return 'Half stars must be on or off';
  }
  if (has('purpose')) {
    if (type !== 'shortText') return 'Only short text has something for the browser to fill in.';
    if (!isPurpose(q['purpose'])) return 'This is nothing that a browser can fill in.';
  }
  const placeProblem = placeSettingsProblem(type, q);
  return placeProblem ?? dayLimitsProblem(type, q);
}

/** The start country of a phone and of an address, and the old kind of an address, which is read and ignored (D-51, D-52). */
function placeSettingsProblem(type: unknown, q: Doc): string | undefined {
  if (q['country'] !== undefined) {
    if (type !== 'phone' && type !== 'address') return 'Only a phone or an address question has a start country.';
    if (!isCountryCode(q['country'])) return 'The start country must be a country of the list, in two capital letters like SG.';
  }
  if (q['addressKind'] !== undefined) {
    if (type !== 'address') return 'Only an address question has a kind.';
    if (q['addressKind'] !== 'sg' && q['addressKind'] !== 'any') return 'The kind of an address is sg (Singapore) or any (any country).';
  }
  return undefined;
}

function slidersProblem(q: Doc): string | undefined {
  if (q['step'] !== undefined && (typeof q['step'] !== 'string' || !isDecimalText(q['step']) || compareDecimal(q['step'], '0') <= 0)) return 'The step must be a plain number above 0.';
  const { min, max, step } = sliderBounds(q);
  if (compareDecimal(min, max) > 0) return 'The smallest cannot be above the largest.';
  if (!isOnStep(max, min, step)) return 'The largest must be a whole number of steps above the smallest.';
  return undefined;
}

const DAY_TYPES = ['date', 'dateRange'];

function validLimit(type: string, value: unknown): boolean {
  if (typeof value !== 'string') return false;
  if (DAY_TYPES.includes(type)) return isRealDay(value);
  return type === 'time' ? isClockTime(value) : isMoment(value);
}

/** Earliest and latest of the date, time and moment inputs, and nothing of the kind on other types. */
function dayLimitsProblem(type: unknown, q: Doc): string | undefined {
  const given = ['earliest', 'latest'].filter((key) => q[key] !== undefined);
  if (given.length === 0) return undefined;
  const kind = type as string;
  if (![...DAY_TYPES, 'time', 'datetime'].includes(kind)) return 'Only a date, time or date and time question has an earliest and a latest.';
  const word = DAY_TYPES.includes(kind) ? 'a real day like 2024-02-29' : kind === 'time' ? 'a time like 09:30' : 'a moment like 2024-02-29T10:30+08:00';
  for (const key of given) if (!validLimit(kind, q[key])) return `The ${key} must be ${word}.`;
  const { earliest, latest } = q as { earliest?: string; latest?: string };
  if (earliest !== undefined && latest !== undefined) {
    const after = kind === 'datetime' ? momentMs(earliest) > momentMs(latest) : earliest > latest;
    if (after) return 'The earliest cannot be after the latest.';
  }
  return undefined;
}

/** The types whose options are in the question. Yes/no and rating have fixed ones that the question does not hold. */
export function holdsOptions(type: unknown): boolean {
  return type === 'radio' || type === 'checkboxes' || type === 'dropdown' || type === 'ranking';
}

