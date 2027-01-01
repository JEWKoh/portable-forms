import { TEXT_CAPS, type Loss, type Question } from '@portable-forms/core';
import { kindName } from './kinds';

function rangeWords(loss: { min?: number; max?: number }): string {
  const parts: string[] = [];
  if (loss.min !== undefined) parts.push(`the fewest of ${loss.min} characters`);
  if (loss.max !== undefined) parts.push(`the most of ${loss.max} characters`);
  return parts.join(' and ');
}

function joined(parts: string[]): string {
  return parts.length < 2 ? (parts[0] ?? '') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1] ?? ''}`;
}

function numberWords(loss: { unit?: string; min?: string; max?: string; decimals?: number; step?: string }): string {
  const parts: string[] = [];
  if (loss.unit !== undefined) parts.push(`the unit (${loss.unit})`);
  if (loss.min !== undefined) parts.push(`the smallest number (${loss.min})`);
  if (loss.max !== undefined) parts.push(`the largest number (${loss.max})`);
  if (loss.decimals !== undefined) parts.push(`the decimals (${loss.decimals})`);
  if (loss.step !== undefined) parts.push(`the step (${loss.step})`);
  return joined(parts);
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
    case 'phoneCheck':
      return `${way} stops checking that the answer looks like a phone number${loss.country === undefined ? '' : ' and drops the start country'}.`;
    case 'addressParts':
      return `${way} turns the parts into one text, with one part on each line.`;
    case 'yesNoTexts':
      return `${way} replaces the texts "${loss.first}" and "${loss.second}" with Yes and No.`;
    case 'numberSettings':
      return `${way} removes ${numberWords(loss)}.`;
    case 'stars':
      return `${way} removes the setting of ${loss.stars} stars.`;
    case 'dayLimits':
      return `${way} removes ${joined([...(loss.earliest === undefined ? [] : [`the earliest day (${loss.earliest})`]), ...(loss.latest === undefined ? [] : [`the latest day (${loss.latest})`])])}.`;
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
