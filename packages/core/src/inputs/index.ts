import type { InputType } from '../format/types.js';
import { checkboxes } from './checkboxes.js';
import { email } from './email.js';
import { longText } from './longText.js';
import { radio } from './radio.js';
import { shortText } from './shortText.js';
import type { InputHandler } from './types.js';

export type { AnswerValue, InputHandler, JsonSchema } from './types.js';

/** The registry: one handler per input type. */
export const INPUT_HANDLERS: Record<InputType, InputHandler> = { shortText, longText, email, radio, checkboxes };

export function handlerFor(type: InputType): InputHandler {
  return INPUT_HANDLERS[type];
}
export * from './length.js';
