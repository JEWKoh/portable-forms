import type { InputType } from '../format/types.js';
import type { InputHandler, JsonSchema } from './types.js';

/** The shared part of the text inputs: one string, trimmed, empty means not answered. */
export function textHandler(type: InputType, maxLength: number, extra: JsonSchema = {}): InputHandler {
  return {
    type,
    hasOptions: false,
    isShape: (value) => typeof value === 'string',
    normalise: (value) => {
      const text = (value as string).trim();
      return text === '' ? undefined : text;
    },
    schema: () => ({ type: 'string', minLength: 1, maxLength, ...extra }),
    oneOfSchema: () => undefined,
    render: (value) => String(value),
  };
}
