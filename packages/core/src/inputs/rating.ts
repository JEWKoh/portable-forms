import { optionValues } from '../format/access.js';
import { DEFAULT_STARS } from '../format/inputLimits.js';
import type { Question } from '../format/types.js';
import { asText, type InputHandler } from './types.js';

function stars(q: Question): number {
  return q.stars ?? DEFAULT_STARS;
}

/** A whole number from 1 to the number of stars, as text (D-45). */
export const rating: InputHandler = {
  type: 'rating',
  hasOptions: false,
  isList: false,
  isShape: (value) => typeof value === 'string',
  normalise: (value) => ((value as string) === '' ? undefined : (value as string)),
  schema: (q) => ({ type: 'string', enum: Array.from({ length: stars(q) }, (_, i) => String(i + 1)) }),
  oneOfSchema: (q, values) => ({ enum: optionValues(q, values) }),
  message: (rule, q) => (rule === 'enum' ? `Pick a rating from 1 to ${stars(q)}.` : undefined),
  render: (value, q) => `${asText(value)} of ${stars(q)} stars`,
};
