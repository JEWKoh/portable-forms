import { TEXT_CAPS, type Loss, type Question } from '@portable-forms/core';
import { kindName } from './kinds';

function rangeWords(loss: { min?: number; max?: number }): string {
  const parts: string[] = [];
  if (loss.min !== undefined) parts.push(`the fewest of ${loss.min} characters`);
  if (loss.max !== undefined) parts.push(`the most of ${loss.max} characters`);
  return parts.join(' and ');
}

/** What a change of type would lose, in the words of UIUX.md. */
export function lossWords(question: Question, to: Question['type'], loss: Loss): string {
  const way = `Going from "${kindName(question.type)}" to "${kindName(to)}"`;
  switch (loss.kind) {
    case 'choiceLimits':
      return `${way} removes the limits on the number of choices.`;
    case 'textLimit':
      return `${way} limits answers to ${loss.to} characters instead of ${loss.from}.`;
    case 'textRange':
      return `${way} removes ${rangeWords(loss)}, because short text takes ${TEXT_CAPS.shortText}.`;
    case 'emailCheck':
      return `${way} stops checking that the answer looks like an email address.`;
  }
}

/** The notice after a limit was lowered because options went (F-TYP-03 R4). */
export function loweredWords(before: Question, after: Question): string | undefined {
  const count = after.options?.length ?? 0;
  const out: string[] = [];
  if (before.minChoices !== after.minChoices && after.minChoices !== undefined) out.push(`The smallest number of choices is now ${after.minChoices}, because there are ${count} options.`);
  if (before.maxChoices !== after.maxChoices && after.maxChoices !== undefined) out.push(`The largest number of choices is now ${after.maxChoices}, because there are ${count} options.`);
  return out.length > 0 ? out.join(' ') : undefined;
}
