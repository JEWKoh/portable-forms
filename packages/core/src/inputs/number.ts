import { MAX_DECIMALS } from '../format/inputLimits.js';
import type { Question } from '../format/types.js';
import { compareDecimal, decimalPlaces, isDecimalText } from './decimal.js';
import { asText, type InputHandler } from './types.js';

const MOST_CHARACTERS = 40;

function places(q: Question): number {
  return q.decimals ?? MAX_DECIMALS;
}

const SHAPE = 'Use digits only, like 12.5';

/**
 * A plain decimal: digits, one sign, a dot. The fill page turns what was typed (comma or dot, by language) into this text (D-46).
 * The schema says the shape and the places. A range of decimals is a rule of `check`, and the schema only carries it as x-min and x-max.
 */
export const number: InputHandler = {
  type: 'number',
  hasOptions: false,
  isList: false,
  isShape: (value) => typeof value === 'string',
  normalise: (value) => {
    const text = (value as string).trim();
    return text === '' ? undefined : text;
  },
  schema: (q) => {
    const d = places(q);
    const schema: Record<string, unknown> = { type: 'string', minLength: 1, maxLength: MOST_CHARACTERS, pattern: d === 0 ? '^-?[0-9]+$' : `^-?[0-9]+(\\.[0-9]{1,${d}})?$` };
    if (q.min !== undefined) schema['x-min'] = q.min;
    if (q.max !== undefined) schema['x-max'] = q.max;
    return schema;
  },
  oneOfSchema: () => undefined,
  check: (value, q) => {
    const text = asText(value);
    if (!isDecimalText(text)) return { rule: 'pattern', message: SHAPE };
    const d = places(q);
    if (decimalPlaces(text) > d) return { rule: 'pattern', message: d === 0 ? 'Enter a whole number without decimals' : `Use at most ${d} ${d === 1 ? 'decimal' : 'decimals'} here` };
    if (q.min !== undefined && compareDecimal(text, q.min) < 0) return { rule: 'range', message: `Enter a number of at least ${q.min}` };
    if (q.max !== undefined && compareDecimal(text, q.max) > 0) return { rule: 'range', message: `Enter a number of at most ${q.max}` };
    return undefined;
  },
  message: (rule) => (rule === 'pattern' || rule === 'maxLength' ? SHAPE : undefined),
  render: (value) => asText(value),
};
