import type { ReactNode } from 'react';
import { sliderBounds, type Question } from '@portable-forms/core';
import { WhichNumber } from './controls';
import { fieldClass, type Parts } from './parts';

/** The number a slider shows for a typed text, or nothing when the text is not a number of this language. */
function positionOf(text: string, readText: (typed: string) => string | undefined): number | undefined {
  const dotted = readText(text);
  const n = dotted === undefined ? Number.NaN : Number(dotted);
  return Number.isFinite(n) ? n : undefined;
}

interface OneSlider {
  id: string;
  question: Question;
  /** The text in the number box. Empty is not answered. */
  text: string;
  describedBy: string | undefined;
  invalid: boolean;
  /** The name of the slider for a screen reader. */
  name: string;
  readText: (typed: string) => string | undefined;
  /** Something typed in the number box. */
  onText: (text: string) => void;
  /** The slider was moved. */
  onSlide: (text: string) => void;
}

/**
 * A number box and a slider that start empty. The slider is marked "not answered" (no thumb, and the value text says so) until it is
 * moved or a number is typed, so "not answered" never looks like an answer (F-INP-08 R2). The box is the way that always works.
 */
function Scale(p: OneSlider): ReactNode {
  const b = sliderBounds(p.question);
  const empty = p.text.trim() === '';
  const at = empty ? undefined : positionOf(p.text, p.readText);
  const shown = at === undefined ? Number(b.min) : Math.min(Math.max(at, Number(b.min)), Number(b.max));
  return (
    <div className="scale">
      <input
        id={p.id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className="scale-box"
        value={p.text}
        aria-invalid={p.invalid ? true : undefined}
        aria-describedby={p.describedBy}
        onChange={(e) => p.onText(e.target.value)}
      />
      <input
        type="range"
        className="scale-range"
        min={b.min}
        max={b.max}
        step={b.step}
        value={shown}
        data-empty={at === undefined ? 'true' : undefined}
        aria-valuetext={at === undefined ? 'Not answered' : p.text.trim()}
        aria-label={p.name}
        aria-describedby={p.describedBy}
        onChange={(e) => p.onSlide(e.target.value)}
      />
    </div>
  );
}

export function SliderField(p: Parts): ReactNode {
  const { question, store } = p;
  const text = typeof p.value === 'string' ? p.value : '';
  const reading = store.reading(question.id);
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <label htmlFor={p.id}>
        {question.label}
        {p.mark}
      </label>
      {p.help}
      {p.hint}
      <Scale
        id={p.id}
        question={question}
        text={text}
        describedBy={p.describedBy}
        invalid={p.error !== undefined}
        name={`${question.label} slider`}
        readText={(typed) => {
          const r = store.readTyped(typed);
          return r?.kind === 'ok' ? r.text : undefined;
        }}
        onText={(next) => store.set(question.id, next)}
        onSlide={(next) => store.set(question.id, next)}
      />
      {text.trim() !== '' ? (
        <button type="button" className="clear-answer" aria-label={`Clear the answer to "${question.label}"`} onClick={() => store.set(question.id, '')}>
          Clear
        </button>
      ) : null}
      {reading?.kind === 'ask' ? <WhichNumber reading={reading} typed={text} onChoose={(choice) => store.confirmNumber(question.id, choice)} /> : null}
      {p.mistake}
    </div>
  );
}

/** Two numbers on one scale, the lower and the upper. Both start empty. A slider that is dragged never passes the other one. */
export function RangeSliderField(p: Parts): ReactNode {
  const { question, store } = p;
  const list = Array.isArray(p.value) ? p.value : [];
  const low = list[0] ?? '';
  const high = list[1] ?? '';
  const set = (which: 0 | 1, next: string): void => store.set(question.id, which === 0 ? [next, high] : [low, next]);
  const readText = (typed: string): string | undefined => {
    const r = store.readTyped(typed);
    return r?.kind === 'ok' ? r.text : undefined;
  };
  // Dragging stops at the other slider. Typing in a box is free, and the check says when the lower value is above the upper.
  const dragged = (which: 0 | 1, next: string): void => {
    const other = which === 0 ? readText(high) : readText(low);
    const n = Number(next);
    const limit = other === undefined ? undefined : Number(other);
    const past = limit !== undefined && (which === 0 ? n > limit : n < limit);
    set(which, past ? String(limit) : next);
  };
  const props = { question, describedBy: p.describedBy, invalid: p.error !== undefined, readText };
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <fieldset aria-describedby={p.describedBy}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        {p.hint}
        <div className="scale-pair">
          <div className="scale-part">
            <label htmlFor={`${p.id}-low`}>Lower value</label>
            <Scale {...props} id={`${p.id}-low`} text={low} name="Lower value slider" onText={(t) => set(0, t)} onSlide={(t) => dragged(0, t)} />
          </div>
          <div className="scale-part">
            <label htmlFor={`${p.id}-high`}>Upper value</label>
            <Scale {...props} id={`${p.id}-high`} text={high} name="Upper value slider" onText={(t) => set(1, t)} onSlide={(t) => dragged(1, t)} />
          </div>
        </div>
        {list.some((v) => v.trim() !== '') ? (
          <button type="button" className="clear-answer" aria-label={`Clear the answer to "${question.label}"`} onClick={() => store.set(question.id, ['', ''])}>
            Clear
          </button>
        ) : null}
      </fieldset>
      {p.mistake}
    </div>
  );
}
