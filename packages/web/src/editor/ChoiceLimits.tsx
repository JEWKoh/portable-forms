import type { ReactNode } from 'react';
import type { Question, QuestionPatch } from '@portable-forms/core';
import { TextInput } from './TextInput';

/** A whole number from a field, an empty field as null (the limit is removed), or undefined for text that is not a number. */
function numberOf(text: string): number | null | undefined {
  const clean = text.trim();
  if (clean === '') return null;
  return /^\d{1,5}$/.test(clean) ? Number(clean) : undefined;
}

/** The fewest and most choices of a choose several question (F-TYP-03). Empty means no limit. */
export function ChoiceLimits(props: { question: Question; onPatch: (patch: QuestionPatch, key?: string) => void; onProblem: (message: string | undefined) => void }): ReactNode {
  const { question } = props;
  const field = (id: string, label: string, key: 'minChoices' | 'maxChoices', value: number | undefined): ReactNode => (
    <div className="limit">
      <label htmlFor={id}>{label}</label>
      <TextInput
        id={id}
        value={value === undefined ? '' : String(value)}
        maxLength={5}
        onText={(text) => {
          const parsed = numberOf(text);
          if (parsed === undefined) return props.onProblem('Use a whole number, or leave the field empty.');
          props.onProblem(undefined);
          props.onPatch({ [key]: parsed }, `${key}:${question.id}`);
        }}
      />
    </div>
  );
  return (
    <fieldset className="limits">
      <legend>Number of choices</legend>
      {field('choices-min', 'Fewest choices', 'minChoices', question.minChoices)}
      {field('choices-max', 'Most choices', 'maxChoices', question.maxChoices)}
    </fieldset>
  );
}
