import { PHONE_DIGITS } from '../format/inputLimits.js';
import { textHandler } from './text.js';
import { phoneFitsCallingCode } from './phoneCountry.js';
import type { CheckProblem } from './types.js';

/** Spaces, hyphens, dots and brackets may be typed. They are not stored. */
const TYPED = /^\+?[0-9\s\-.()]+$/;
const SEPARATORS = /[\s\-.()]/g;
const MOST_TYPED = 64;
const STORED = new RegExp(`^\\+[0-9]{7,${PHONE_DIGITS}}$`);

const SENTENCE = `Enter a phone number with 7 to ${PHONE_DIGITS} digits and its country code, like +65 8123 4567.`;

/**
 * A + and 7 to 15 digits (E.164), stored without what was typed between the digits (D-51). The server does not know the country
 * the person chose, so it accepts a number that is possible for any country of its calling code. The page checks the chosen country
 * with `readPhone` first and then runs this same check.
 */
export const phone = {
  ...textHandler('phone', PHONE_DIGITS + 1, { pattern: `^\\+[0-9]{7,${PHONE_DIGITS}}$` }),
  normalise: (value: unknown): string | undefined => {
    const typed = (value as string).trim();
    if (typed === '') return undefined;
    if (typed.length > MOST_TYPED || !TYPED.test(typed)) return typed;
    const stored = typed.replace(SEPARATORS, '');
    return stored === '' || stored === '+' ? typed : stored;
  },
  check: (value: unknown): CheckProblem | undefined => {
    const text = value as string;
    return STORED.test(text) && !phoneFitsCallingCode(text) ? { rule: 'phone', message: SENTENCE } : undefined;
  },
  message: (rule: string): string | undefined => (rule === 'pattern' || rule === 'maxLength' || rule === 'minLength' ? SENTENCE : undefined),
};
