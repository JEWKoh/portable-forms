import { optionValues } from '../format/access.js';
import type { InputHandler } from './types.js';

export const checkboxes: InputHandler = {
  type: 'checkboxes',
  hasOptions: true,
  isList: true,
  isShape: (value) => Array.isArray(value) && value.every((v) => typeof v === 'string'),
  normalise: (value) => ((value as string[]).length === 0 ? undefined : (value as string[])),
  schema: (q) => {
    const ids = (q.options ?? []).map((o) => o.value);
    return { type: 'array', items: { type: 'string', enum: ids }, minItems: q.minChoices ?? 1, maxItems: q.maxChoices ?? ids.length, uniqueItems: true };
  },
  oneOfSchema: (q, values) => ({ type: 'array', contains: { enum: optionValues(q, values) } }),
  render: (value, q) => (value as string[]).map((v) => q.options?.find((o) => o.value === v)?.label ?? v).join(', '),
};
