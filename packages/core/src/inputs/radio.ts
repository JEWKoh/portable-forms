import type { InputHandler } from './types.js';

export const radio: InputHandler = {
  type: 'radio',
  hasOptions: true,
  isShape: (value) => typeof value === 'string',
  normalise: (value) => ((value as string) === '' ? undefined : (value as string)),
  schema: (q) => ({ type: 'string', enum: (q.options ?? []).map((o) => o.id) }),
  oneOfSchema: (_q, values) => ({ enum: values ?? [] }),
  render: (value, q) => q.options?.find((o) => o.id === value)?.label ?? String(value),
};
