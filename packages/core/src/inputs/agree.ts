import type { InputHandler } from './types.js';

const TICK = 'Tick the box to agree.';

/** "I agree": the answer is `true` when the box is ticked, and there is no answer otherwise. Never ticked in advance (D-45). */
export const agree: InputHandler = {
  type: 'agree',
  hasOptions: false,
  isList: false,
  isShape: (value) => typeof value === 'string',
  normalise: (value) => ((value as string) === '' ? undefined : (value as string)),
  schema: () => ({ type: 'string', enum: ['true'] }),
  oneOfSchema: () => undefined,
  message: (rule) => (rule === 'enum' || rule === 'required' ? TICK : undefined),
  render: () => 'Yes',
};
