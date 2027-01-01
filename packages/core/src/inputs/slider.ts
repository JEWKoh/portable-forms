import { sliderBounds } from '../format/inputLimits.js';
import type { Question } from '../format/types.js';
import { compareDecimal, isDecimalText, isOnStep } from './decimal.js';
import { isText, isTexts, tidyText, tidyTexts } from './shapes.js';
import { asText, type InputHandler } from './types.js';

const MOST_CHARACTERS = 40;
const SHAPE = 'Use digits only, with a dot for decimals, like 12.5.';
const BOTH = 'Give both values.';
const ORDER = 'The lower value cannot be above the upper value.';
const DECIMAL_PATTERN = '^-?[0-9]+(\\.[0-9]+)?$';

function bounds(q: Question): Record<string, unknown> {
  const b = sliderBounds(q);
  return { 'x-min': b.min, 'x-max': b.max, 'x-step': b.step };
}

/** A problem of one value: not a decimal, outside the limits or off the step. */
function problemOf(text: string, q: Question): { rule: string; message: string } | undefined {
  if (!isDecimalText(text)) return { rule: 'pattern', message: SHAPE };
  const { min, max, step } = sliderBounds(q);
  if (compareDecimal(text, min) < 0) return { rule: 'range', message: `At least ${min}.` };
  if (compareDecimal(text, max) > 0) return { rule: 'range', message: `At most ${max}.` };
  if (!isOnStep(text, min, step)) return { rule: 'step', message: `Choose a value on a step of ${step}, counted from ${min}.` };
  return undefined;
}

/** A number on a slider, stored as a decimal text. Inside the limits and on a step from the smallest. The slider starts empty (D-49). */
export const slider: InputHandler = {
  type: 'slider',
  hasOptions: false,
  isList: false,
  isShape: isText,
  normalise: tidyText,
  schema: (q) => ({ type: 'string', minLength: 1, maxLength: MOST_CHARACTERS, pattern: DECIMAL_PATTERN, ...bounds(q) }),
  oneOfSchema: () => undefined,
  check: (value, q) => problemOf(asText(value), q),
  message: (rule) => (rule === 'pattern' || rule === 'maxLength' ? SHAPE : undefined),
  render: (value) => asText(value),
};

/** Two numbers, the lower first. Each as for the slider, and the lower not above the upper. */
export const rangeSlider: InputHandler = {
  type: 'rangeSlider',
  hasOptions: false,
  isList: true,
  isShape: isTexts,
  normalise: tidyTexts,
  schema: (q) => ({ type: 'array', minItems: 2, maxItems: 2, items: { type: 'string', minLength: 1, maxLength: MOST_CHARACTERS, pattern: DECIMAL_PATTERN }, ...bounds(q) }),
  oneOfSchema: () => undefined,
  check: (value, q) => {
    const list = value as string[];
    if (list.length !== 2) return { rule: list.length < 2 ? 'minItems' : 'maxItems', message: BOTH };
    if (list.some((v) => v === '')) return { rule: 'minItems', message: BOTH };
    for (const text of list) {
      const found = problemOf(text, q);
      if (found) return found;
    }
    return compareDecimal(list[0] as string, list[1] as string) > 0 ? { rule: 'order', message: ORDER } : undefined;
  },
  message: (rule) => (rule === 'minItems' || rule === 'maxItems' ? BOTH : rule === 'pattern' || rule === 'maxLength' || rule === 'minLength' ? SHAPE : undefined),
  render: (value) => (Array.isArray(value) ? value.join(' to ') : asText(value)),
};
