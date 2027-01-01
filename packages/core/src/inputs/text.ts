import type { InputType } from '../format/types.js';
import { asText, type InputHandler, type JsonSchema } from './types.js';

/** The shared part of the text inputs: one string, trimmed, empty means not answered. */
export function textHandler(type: InputType, maxLength: number, extra: JsonSchema = {}): InputHandler {
  return {
    type,
    hasOptions: false,
    isList: false,
    isShape: (value) => typeof value === 'string',
    normalise: (value) => {
      const text = (value as string).trim();
      return text === '' ? undefined : text;
    },
    schema: (q) => {
      const own = type === 'shortText' || type === 'longText';
      return { type: 'string', minLength: (own ? q.minLength : undefined) ?? 1, maxLength: (own ? q.maxLength : undefined) ?? maxLength, ...extra };
    },
    oneOfSchema: () => undefined,
    render: (value) => asText(value),
  };
}
