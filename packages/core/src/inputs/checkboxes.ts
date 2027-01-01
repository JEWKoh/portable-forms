import type { InputHandler } from './types.js';

export const checkboxes: InputHandler = {
  type: 'checkboxes',
  hasOptions: true,
  isShape: (value) => Array.isArray(value) && value.every((v) => typeof v === 'string'),
  normalise: (value) => ((value as string[]).length === 0 ? undefined : (value as string[])),
  schema: (q) => {
    const ids = (q.options ?? []).map((o) => o.id);
    return { type: 'array', items: { type: 'string', enum: ids }, minItems: 1, maxItems: ids.length, uniqueItems: true };
  },
  oneOfSchema: (_q, values) => ({ type: 'array', contains: { enum: values ?? [] } }),
  render: (value, q) => (value as string[]).map((v) => q.options?.find((o) => o.id === v)?.label ?? v).join(', '),
};
