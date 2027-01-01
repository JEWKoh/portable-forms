import type { InputType } from '@portable-forms/core';

/** The five inputs and the words a designer sees for them (F-QST-01). */
export const KINDS: { type: InputType; name: string }[] = [
  { type: 'shortText', name: 'Short text' },
  { type: 'longText', name: 'Message box' },
  { type: 'email', name: 'Email' },
  { type: 'radio', name: 'Choose one' },
  { type: 'checkboxes', name: 'Choose several' },
];

export function kindName(type: InputType): string {
  return KINDS.find((k) => k.type === type)?.name ?? type;
}
