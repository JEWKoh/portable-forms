import type { ReactNode } from 'react';
import type { Question, QuestionLimits } from '@portable-forms/core';
import { LimitField, limitsKey } from './LimitField';

/** The fewest and most choices of a multiple choice question (F-TYP-03). Empty means no limit. */
export function ChoiceLimits(props: { question: Question; onLimits: (limits: QuestionLimits, key: string) => string | undefined }): ReactNode {
  const { question } = props;
  return (
    <fieldset className="limits">
      <legend>Number of choices</legend>
      <LimitField limitsKey={limitsKey(question)} id="choices-min" label="Fewest choices" value={question.minChoices} onLimit={(v) => props.onLimits({ minChoices: v }, `minChoices:${question.id}`)} />
      <LimitField limitsKey={limitsKey(question)} id="choices-max" label="Most choices" value={question.maxChoices} onLimit={(v) => props.onLimits({ maxChoices: v }, `maxChoices:${question.id}`)} />
    </fieldset>
  );
}
