import { useId, useState, type ReactNode } from 'react';
import { TEXT_CAPS, type Question, type QuestionLimits } from '@portable-forms/core';
import { ChoiceLimits } from './ChoiceLimits';
import { LimitField, limitsKey } from './LimitField';

export function hasLimits(question: Question): boolean {
  return question.type === 'shortText' || question.type === 'longText' || question.type === 'checkboxes';
}

function isSet(q: Question): boolean {
  return q.minLength !== undefined || q.maxLength !== undefined || q.minChoices !== undefined || q.maxChoices !== undefined;
}

function TextLimits(props: { question: Question; type: 'shortText' | 'longText'; onLimits: (limits: QuestionLimits, key: string) => string | undefined }): ReactNode {
  const { question } = props;
  const cap = TEXT_CAPS[props.type];
  const help = `${useId()}-cap`;
  return (
    <fieldset className="limits">
      <legend>Number of characters</legend>
      <LimitField limitsKey={limitsKey(question)} id="chars-min" label="Fewest characters" value={question.minLength} onLimit={(v) => props.onLimits({ minLength: v }, `minLength:${question.id}`)} />
      <LimitField limitsKey={limitsKey(question)} id="chars-max" label="Most characters" value={question.maxLength} placeholder={String(cap)} helpId={help} onLimit={(v) => props.onLimits({ maxLength: v }, `maxLength:${question.id}`)} />
      <p id={help} className="muted">{`Without a number, answers may have up to ${cap} characters.`}</p>
    </fieldset>
  );
}

/** The closed section "Limits" of a question: fewest and most characters, or choices. Open or closed is not saved with the form (F-LIM-01). */
export function Limits(props: { question: Question; onLimits: (limits: QuestionLimits, key: string) => string | undefined }): ReactNode {
  const { question } = props;
  const [open, setOpen] = useState(false);
  const region = useId();
  if (!hasLimits(question)) return null;
  return (
    <div className="limits-section">
      <button type="button" className="limits-toggle" aria-expanded={open} aria-controls={region} onClick={() => setOpen((v) => !v)}>
        {isSet(question) ? 'Limits (set)' : 'Limits'}
      </button>
      <div id={region} hidden={!open}>
        {question.type === 'checkboxes' ? <ChoiceLimits question={question} onLimits={props.onLimits} /> : <TextLimits question={question} type={question.type as 'shortText' | 'longText'} onLimits={props.onLimits} />}
      </div>
    </div>
  );
}
