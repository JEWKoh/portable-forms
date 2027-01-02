import { memo, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { codePoints, lengthHint, limitHint, numberHint, optionsOf, TEXT_CAPS, type Question } from '@portable-forms/core';
import type { AnswerStore } from './store';
import { columnClass } from './columns';
import { Stars, WhichNumber } from './controls';
import { Dropdown } from './Dropdown';
import { fieldClass, type Parts } from './parts';
import { DateField, DateRangeField, DateTimeField, TimeField } from './DateFields';
import { RangeSliderField, SliderField } from './SliderFields';
import { RankingField } from './Ranking';
import { AddressField, PhoneField } from './PhoneAddress';

export interface FieldProps {
  question: Question;
  store: AnswerStore;
  /** Called on each draw of this field. The render counter test uses it. */
  onRender?: ((id: string) => void) | undefined;
}

const COUNTER_PAUSE_MS = 800;

/**
 * "12 of 100 characters", counted on the trimmed text as Send counts it. The visible counter changes at once on every key and is not a
 * live region. A second element with the same sentence is a polite live region, hidden from the eye, that follows the text after a
 * pause, so a screen reader does not speak on every key (F-LIM-07, T-LIM-009).
 */
function Counter(props: { id: string; text: string; max: number }): ReactNode {
  const now = `${codePoints(props.text.trim())} of ${props.max} characters`;
  const [spoken, setSpoken] = useState(now);
  useEffect(() => {
    const timer = setTimeout(() => setSpoken(now), COUNTER_PAUSE_MS);
    return () => clearTimeout(timer);
  }, [now]);
  return (
    <>
      <p className="counter" id={props.id}>
        {now}
      </p>
      <p className="counter-live sr-only" aria-live="polite">
        {spoken}
      </p>
    </>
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
  const hintText = isText ? lengthHint({ min: question.minLength, max: question.maxLength }, TEXT_CAPS[question.type as 'shortText' | 'longText']) : question.type === 'number' ? numberHint(question) : limitHint(question);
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

  const parts: Parts = { question, store, id, value, error, describedBy, mark, help, hint, mistake, counterId };
  if (question.type === 'radio' || question.type === 'checkboxes' || question.type === 'yesNo') return <Choices {...parts} />;
  if (question.type === 'rating') return <Rating {...parts} />;
  if (question.type === 'agree') return <Agree {...parts} />;
  if (question.type === 'dropdown') return <DropdownField {...parts} />;
  if (question.type === 'number') return <NumberField {...parts} />;
  if (question.type === 'slider') return <SliderField {...parts} />;
  if (question.type === 'rangeSlider') return <RangeSliderField {...parts} />;
  if (question.type === 'date') return <DateField {...parts} />;
  if (question.type === 'dateRange') return <DateRangeField {...parts} />;
  if (question.type === 'time') return <TimeField {...parts} />;
  if (question.type === 'datetime') return <DateTimeField {...parts} />;
  if (question.type === 'ranking') return <RankingField {...parts} />;
  if (question.type === 'phone') return <PhoneField {...parts} />;
  if (question.type === 'address') return <AddressField {...parts} />;
  return <TextField {...parts} isText={isText} />;
});


function Choices(p: Parts): ReactNode {
  const { question, store, id, value } = p;
  const chosen = Array.isArray(value) ? value : typeof value === 'string' && value !== '' ? [value] : [];
  const options = optionsOf(question) ?? [];
  const single = question.type !== 'checkboxes';
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <fieldset aria-describedby={p.describedBy}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        <div className={columnClass(options.map((o) => o.label))}>
          {options.map((option) => (
            <label className="choice" key={option.id}>
              <input
                type={single ? 'radio' : 'checkbox'}
                name={id}
                checked={chosen.includes(option.value)}
                onChange={() => {
                  if (single) store.set(question.id, option.value);
                  else store.set(question.id, options.map((o) => o.value).filter((v) => (v === option.value ? !chosen.includes(v) : chosen.includes(v))));
                }}
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {p.mistake}
    </div>
  );
}

function Rating(p: Parts): ReactNode {
  const { question, store } = p;
  const count = optionsOf(question)?.length ?? 0;
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <fieldset aria-describedby={p.describedBy}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        <Stars name={p.id} count={count} value={typeof p.value === 'string' ? p.value : undefined} describedBy={p.describedBy} onChoose={(v) => store.set(question.id, v)} />
      </fieldset>
      {p.mistake}
    </div>
  );
}

/** One box, never ticked in advance. Ticked is `true`. Unticked is no answer (F-INP-07). */
function Agree(p: Parts): ReactNode {
  const { question, store } = p;
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <label className="choice" htmlFor={p.id}>
        <input id={p.id} type="checkbox" checked={p.value === 'true'} aria-invalid={p.error ? true : undefined} aria-describedby={p.describedBy} onChange={(e) => store.set(question.id, e.target.checked ? 'true' : '')} />
        <span>
          {question.label}
          {p.mark}
        </span>
      </label>
      {p.help}
      {p.mistake}
    </div>
  );
}

function DropdownField(p: Parts): ReactNode {
  const { question, store } = p;
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <label htmlFor={p.id}>
        {question.label}
        {p.mark}
      </label>
      {p.help}
      <Dropdown id={p.id} options={question.options ?? []} value={typeof p.value === 'string' ? p.value : undefined} describedBy={p.describedBy} invalid={p.error !== undefined} onChoose={(v) => store.set(question.id, v)} />
      {p.mistake}
    </div>
  );
}

/** A number typed as the language writes it. The unit stands beside the box, and a doubtful text is asked about (D-46). */
function NumberField(p: Parts): ReactNode {
  const { question, store } = p;
  const text = typeof p.value === 'string' ? p.value : '';
  const reading = store.reading(question.id);
  const unitId = `${p.id}-unit`;
  const describedBy = [p.describedBy, question.unit ? unitId : ''].filter(Boolean).join(' ') || undefined;
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <label htmlFor={p.id}>
        {question.label}
        {p.mark}
      </label>
      {p.help}
      {p.hint}
      <div className="with-unit">
        <input id={p.id} type="text" inputMode="decimal" autoComplete="off" value={text} aria-invalid={p.error ? true : undefined} aria-describedby={describedBy} onChange={(e) => store.set(question.id, e.target.value)} />
        {question.unit ? (
          <span className="unit" id={unitId}>
            {question.unit}
          </span>
        ) : null}
      </div>
      {reading?.kind === 'ask' ? <WhichNumber reading={reading} typed={text} onChoose={(choice) => store.confirmNumber(question.id, choice)} /> : null}
      {p.mistake}
    </div>
  );
}

function TextField(p: Parts & { isText: boolean }): ReactNode {
  const { question, store } = p;
  const text = typeof p.value === 'string' ? p.value : '';
  const kinds: Partial<Record<Question['type'], { type: string; autoComplete: string }>> = {
    email: { type: 'email', autoComplete: 'email' },
    url: { type: 'url', autoComplete: 'off' },
  };
  const kind = kinds[question.type] ?? { type: 'text', autoComplete: question.purpose ?? 'off' };
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <label htmlFor={p.id}>
        {question.label}
        {p.mark}
      </label>
      {p.help}
      {p.hint}
      {question.type === 'longText' ? (
        <textarea id={p.id} rows={4} value={text} aria-invalid={p.error ? true : undefined} aria-describedby={p.describedBy} onChange={(e) => store.set(question.id, e.target.value)} />
      ) : (
        <input id={p.id} type={kind.type} autoComplete={kind.autoComplete} value={text} aria-invalid={p.error ? true : undefined} aria-describedby={p.describedBy} onChange={(e) => store.set(question.id, e.target.value)} />
      )}
      {p.isText && question.maxLength !== undefined ? <Counter id={p.counterId} text={text} max={question.maxLength} /> : null}
      {p.mistake}
    </div>
  );
}
