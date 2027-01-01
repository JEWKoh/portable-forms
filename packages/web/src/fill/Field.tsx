import { memo, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import type { Question } from '@portable-forms/core';
import type { AnswerStore } from './store';

export interface FieldProps {
  question: Question;
  store: AnswerStore;
  /** Called on each draw of this field. The render counter test uses it. */
  onRender?: ((id: string) => void) | undefined;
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
  const describedBy = [question.help ? helpId : '', error ? errorId : ''].filter(Boolean).join(' ') || undefined;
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
  const mistake = error ? (
    <p className="error" id={errorId}>
      {error}
    </p>
  ) : null;

  if (question.type === 'radio' || question.type === 'checkboxes') {
    const chosen = Array.isArray(value) ? value : typeof value === 'string' && value !== '' ? [value] : [];
    const options = question.options ?? [];
    return (
      <div className="field" data-question={question.id}>
        <fieldset aria-describedby={describedBy}>
          <legend>
            {question.label}
            {mark}
          </legend>
          {help}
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
        </fieldset>
        {mistake}
      </div>
    );
  }

  const text = typeof value === 'string' ? value : '';
  return (
    <div className="field" data-question={question.id}>
      <label htmlFor={id}>
        {question.label}
        {mark}
      </label>
      {help}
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
      {mistake}
    </div>
  );
});
