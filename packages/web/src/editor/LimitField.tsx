import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Question } from '@portable-forms/core';
import { TextInput } from './TextInput';

/** A string that changes when a saved limit of the question changes. */
export function limitsKey(q: Question): string {
  return [q.minLength, q.maxLength, q.minChoices, q.maxChoices].join(',');
}

/** A whole number from a field, an empty field as null (the limit is removed), or undefined for text that is not a number. */
function numberOf(text: string): number | null | undefined {
  const clean = text.trim();
  if (clean === '') return null;
  return /^\d{1,5}$/.test(clean) ? Number(clean) : undefined;
}

/**
 * One number field of the Limits section. Empty removes the limit. A number that core refuses stays in the field, with the sentence
 * beside it, and nothing is saved (F-LIM-04). `onLimit` returns the sentence of a refusal.
 */
export function LimitField(props: {
  id: string;
  label: string;
  value: number | undefined;
  placeholder?: string;
  /** Id of a help line that belongs to the field. */
  helpId?: string;
  /** Changes when any limit of the question is saved, so a refused number is tried again against the new state. */
  limitsKey: string;
  onLimit: (value: number | null) => string | undefined;
}): ReactNode {
  const [error, setError] = useState<string>();
  const refused = useRef<{ value: number | null } | undefined>(undefined);
  const retry = useRef(props.onLimit);
  retry.current = props.onLimit;
  useEffect(() => {
    if (refused.current === undefined) return;
    const again = retry.current(refused.current.value);
    if (again === undefined) refused.current = undefined;
    setError(again);
  }, [props.limitsKey]);
  const errorId = `${useId()}-error`;
  const describedBy = [props.helpId, error ? errorId : undefined].filter(Boolean).join(' ') || undefined;
  return (
    <div className="limit">
      <label htmlFor={props.id}>{props.label}</label>
      <TextInput
        id={props.id}
        value={props.value === undefined ? '' : String(props.value)}
        maxLength={5}
        placeholder={props.placeholder}
        invalid={error !== undefined}
        describedBy={describedBy}
        onText={(text) => {
          const parsed = numberOf(text);
          const problem = parsed === undefined ? 'Use a whole number, or leave the field empty.' : props.onLimit(parsed);
          refused.current = parsed !== undefined && problem !== undefined ? { value: parsed } : undefined;
          setError(problem);
        }}
      />
      {error ? (
        <p id={errorId} className="error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}
