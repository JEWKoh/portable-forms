import { PHONE_DIGITS, URL_MAX } from '../format/inputLimits.js';
import type { InputType, Question } from '../format/types.js';

/** The sentence before typing, from the settings of a number question. Nothing when there are none. */
export function numberHint(q: Question): string | undefined {
  const { min, max, decimals } = q;
  const range = min !== undefined && max !== undefined ? `Between ${min} and ${max}` : min !== undefined ? `At least ${min}` : max !== undefined ? `At most ${max}` : undefined;
  const places = decimals === undefined ? undefined : decimals === 0 ? 'whole numbers only' : `up to ${decimals} ${decimals === 1 ? 'decimal' : 'decimals'}`;
  if (range !== undefined && places !== undefined) return `${range}, ${places}`;
  if (range !== undefined) return range;
  return places === undefined ? undefined : `${places.charAt(0).toUpperCase()}${places.slice(1)}`;
}

/** The fixed most of a phone number or a web address, as the editor says it. Other types have none. */
export function fixedMostOf(type: InputType): string | undefined {
  if (type === 'phone') return `At most ${PHONE_DIGITS} digits, with or without a + at the start`;
  if (type === 'url') return `At most ${URL_MAX} characters`;
  return undefined;
}

