import { getQuestion } from '../format/access.js';
import type { Form, InputType } from '../format/types.js';

/** A single choice list up to this many options is best as buttons. More are better in a dropdown (F-SUG-01). */
export const MOST_OPTIONS_AS_BUTTONS = 7;

/**
 * The control that fits the number of options better, or undefined when the control is fine or the question has no such choice.
 * Two options: yes/no. Up to 7: single choice. More: dropdown. It only suggests. Nothing changes until the designer taps.
 */
export function suggestControl(form: Form, id: string): InputType | undefined {
  const q = getQuestion(form, id);
  if (!q || (q.type !== 'radio' && q.type !== 'dropdown')) return undefined;
  const count = q.options?.length ?? 0;
  if (count < 2) return undefined;
  const fits: InputType = count === 2 ? 'yesNo' : count <= MOST_OPTIONS_AS_BUTTONS ? 'radio' : 'dropdown';
  return fits === q.type ? undefined : fits;
}
