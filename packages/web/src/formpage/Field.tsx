import { memo, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { codePoints, lengthHint, TEXT_CAPS, type Question } from '@portable-forms/core';
import type { AnswerStore } from './store';
import { columnClass } from './columns';

export interface FieldProps {
  question: Question;
  store: AnswerStore;
  /** Called on each draw of this field. The render counter test uses it. */
  onRender?: ((id: string) => void) | undefined;
}

const COUNTER_PAUSE_MS = 800;

/** "12 of 100 characters", counted on the trimmed text as Send counts it. in a polite live region. It follows the text after a pause, so a screen reader does not speak on every key. */
function Counter(props: { id: string; text: string; max: number }): ReactNode {
  const [shown, setShown] = useState(() => codePoints(props.text.trim()));
  useEffect(() => {
    const timer = setTimeout(() => setShown(codePoints(props.text.trim())), COUNTER_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [props.text]);
  return (
    <p className="counter" id={props.id} aria-live="polite">
      {`${shown} of ${props.max} characters`}
    </p>
  );
}

/**
 * One question of the fill page. It reads its own value and its own mistake from the store,
 * so a key press draws this field and no other (D-17, NF-PERF-01). `memo` keeps the others still when the page draws.
 */
export const Field = memo(function Field({ question, store, onRender }: FieldProps): ReactNode {
  onRender?.(question.id);
  const subscribe = useMemo(() => store.subscribe(question.id), [store, question.id]);
  const value = useSyncExternalStore(subscribe, () => store.get(question.id));
  const error = useSyncExternalStore(subscribe, () => store.getError(question.id));
  const id = `q-${question.id}`;
  const helpId = `${id}-help`;
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const counterId = `${id}-counter`;
  const isText = question.type === 'shortText' || question.type === 'longText';
  const hintText = isText ? lengthHint({ min: question.minLength, max: question.maxLength }, TEXT_CAPS[question.type as 'shortText' | 'longText']) : undefined;
  const describedBy = [question.help ? helpId : '', hintText ? hintId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined;
  const mark = question.required ? (
    <>
      {' '}
      <span className="req">(required)</span>
    </>
  ) : null;
  const help = question.help ? (
    <p className="help" id={helpId}>
      {question.help}
    </p>
  ) : null;
  const hint = hintText ? (
    <p className="hint" id={hintId}>
      {hintText}
    </p>
  ) : null;
  const mistake = error ? (
    <p className="error" id={errorId}>
      {error}
    </p>
  ) : null;

  if (question.type === 'radio' || question.type === 'checkboxes') {
    const chosen = Array.isArray(value) ? value : typeof value === 'string' && value !== '' ? [value] : [];
    const options = question.options ?? [];
    return (
      <div className={error ? 'field wrong' : 'field'} data-question={question.id}>
        <fieldset aria-describedby={describedBy}>
          <legend>
            {question.label}
            {mark}
          </legend>
          {help}
          <div className={columnClass(options.map((o) => o.label))}>
            {options.map((option) => (
              <label className="choice" key={option.id}>
                <input
                  type={question.type === 'radio' ? 'radio' : 'checkbox'}
                  name={id}
                  checked={chosen.includes(option.value)}
                  onChange={() => {
                    if (question.type === 'radio') store.set(question.id, option.value);
                    else store.set(question.id, options.map((o) => o.value).filter((v) => (v === option.value ? !chosen.includes(v) : chosen.includes(v))));
                  }}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        {mistake}
      </div>
    );
  }

  const text = typeof value === 'string' ? value : '';
  return (
    <div className={error ? 'field wrong' : 'field'} data-question={question.id}>
      <label htmlFor={id}>
        {question.label}
        {mark}
      </label>
      {help}
      {hint}
      {question.type === 'longText' ? (
        <textarea id={id} rows={4} value={text} aria-invalid={error ? true : undefined} aria-describedby={describedBy} onChange={(e) => store.set(question.id, e.target.value)} />
      ) : (
        <input
          id={id}
          type={question.type === 'email' ? 'email' : 'text'}
          autoComplete={question.type === 'email' ? 'email' : 'off'}
          value={text}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => store.set(question.id, e.target.value)}
        />
      )}
      {isText && question.maxLength !== undefined ? <Counter id={counterId} text={text} max={question.maxLength} /> : null}
      {mistake}
    </div>
  );
});
