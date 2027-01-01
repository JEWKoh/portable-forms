import { PHONE_DIGITS } from '../format/inputLimits.js';
import { textHandler } from './text.js';

/** Spaces, hyphens, dots and brackets may be typed. They are not stored. */
const TYPED = /^\+?[0-9\s\-.()]+$/;
const SEPARATORS = /[\s\-.()]/g;
const MOST_TYPED = 64;

const SENTENCE = `Enter a phone number with 7 to ${PHONE_DIGITS} digits, like +65 6123 4567.`;

/** An optional + and 7 to 15 digits (E.164), stored without what was typed between the digits (D-45). */
export const phone = {
  ...textHandler('phone', PHONE_DIGITS + 1, { pattern: `^\\+?[0-9]{7,${PHONE_DIGITS}}$` }),
  normalise: (value: unknown): string | undefined => {
    const typed = (value as string).trim();
    if (typed === '') return undefined;
    if (typed.length > MOST_TYPED || !TYPED.test(typed)) return typed;
    const stored = typed.replace(SEPARATORS, '');
    return stored === '' || stored === '+' ? typed : stored;
  },
  message: (rule: string): string | undefined => (rule === 'pattern' || rule === 'maxLength' || rule === 'minLength' ? SENTENCE : undefined),
};
