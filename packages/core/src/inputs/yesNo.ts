import { optionValues } from '../format/access.js';
import { asText, type InputHandler } from './types.js';

/** Two fixed answers, the texts `yes` and `no`. The question holds no options (D-45). */
export const yesNo: InputHandler = {
  type: 'yesNo',
  hasOptions: false,
  isList: false,
  isShape: (value) => typeof value === 'string',
  normalise: (value) => ((value as string) === '' ? undefined : (value as string)),
  schema: () => ({ type: 'string', enum: ['yes', 'no'] }),
  oneOfSchema: (q, values) => ({ enum: optionValues(q, values) }),
  message: (rule) => (rule === 'enum' ? 'Pick either yes or no' : undefined),
  render: (value) => (value === 'yes' ? 'Yes' : value === 'no' ? 'No' : asText(value)),
};
