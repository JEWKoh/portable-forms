import { isTexts } from './shapes.js';
import type { InputHandler } from './types.js';

const SENTENCE = 'Rank every option once.';

/** Every option of the question exactly once, in the order the person chose (D-49). */
export const ranking: InputHandler = {
  type: 'ranking',
  hasOptions: true,
  isList: true,
  isShape: isTexts,
  normalise: (value) => ((value as string[]).length === 0 ? undefined : (value as string[])),
  schema: (q) => {
    const values = (q.options ?? []).map((o) => o.value);
    return { type: 'array', items: { type: 'string', enum: values }, minItems: values.length, maxItems: values.length, uniqueItems: true };
  },
  // Every answer holds every option, so no rule can name one of them.
  oneOfSchema: () => undefined,
  message: (rule) => (['enum', 'minItems', 'maxItems', 'uniqueItems'].includes(rule) ? SENTENCE : undefined),
  render: (value, q) => (typeof value === 'string' ? [value] : Array.isArray(value) ? value : []).map((v) => q.options?.find((o) => o.value === v)?.label ?? v).join(', '),
};
