import { optionValues } from '../format/access.js';
import { asText, type InputHandler } from './types.js';

export const radio: InputHandler = {
  type: 'radio',
  hasOptions: true,
  isList: false,
  isShape: (value) => typeof value === 'string',
  normalise: (value) => ((value as string) === '' ? undefined : (value as string)),
  schema: (q) => ({ type: 'string', enum: (q.options ?? []).map((o) => o.value) }),
  oneOfSchema: (q, values) => ({ enum: optionValues(q, values) }),
  render: (value, q) => q.options?.find((o) => o.value === value)?.label ?? asText(value),
};
