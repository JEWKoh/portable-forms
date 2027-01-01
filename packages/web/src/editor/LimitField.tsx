import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import type { Question } from '@portable-forms/core';
import { TextInput } from './TextInput';

/** A string that changes when a saved limit of the question changes. */
export function limitsKey(q: Question): string {
  return [q.minLength, q.maxLength, q.minChoices, q.maxChoices, q.unit, q.min, q.max, q.decimals, q.stars, q.step, q.earliest, q.latest, q.country, q.addressKind].join(',');
}

/** A whole number from a field, an empty field as null (the limit is removed), or undefined for text that is not a number. */
function numberOf(text: string): number | null | undefined {
  const clean = text.trim();
  if (clean === '') return null;
  return /^\d{1,5}$/.test(clean) ? Number(clean) : undefined;
}

/** One number field of the Limits section: a whole number, empty removes the limit. */
export function LimitField(props: {
  id: string;
  label: string;
  value: number | undefined;
  placeholder?: string;
  helpId?: string;
  limitsKey: string;
  onLimit: (value: number | null) => string | undefined;
}): ReactNode {
  return <SettingField {...props} text={props.value === undefined ? '' : String(props.value)} maxLength={5} parse={numberOf} notValid="Use a whole number, or leave the field empty." onSet={props.onLimit} />;
}

/**
 * One field of the Limits section. Empty removes the setting. A value that core refuses stays in the field, with the sentence
 * beside it, and nothing is saved (F-LIM-04). `onSet` returns the sentence of a refusal. `parse` gives the value, null for an empty
 * field, or undefined for text that cannot be a value (then `notValid` is the sentence).
 */
export function SettingField<T>(props: {
  id: string;
  label: string;
  /** The saved value as it is written in the field. */
  text: string;
  maxLength: number;
  placeholder?: string | undefined;
  /** Id of a help line that belongs to the field. */
  helpId?: string | undefined;
  /** Changes when any limit of the question is saved, so a refused value is tried again against the new state. */
  limitsKey: string;
  parse: (text: string) => T | null | undefined;
  notValid: string;
  onSet: (value: T | null) => string | undefined;
}): ReactNode {
  const [error, setError] = useState<string>();
  const refused = useRef<{ value: T | null } | undefined>(undefined);
  const retry = useRef(props.onSet);
  retry.current = props.onSet;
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
        value={props.text}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        invalid={error !== undefined}
        describedBy={describedBy}
        onText={(text) => {
          const parsed = props.parse(text);
          const problem = parsed === undefined ? props.notValid : props.onSet(parsed);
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
