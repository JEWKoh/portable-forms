import type { ReactNode } from 'react';
import { sliderBounds } from '@portable-forms/core';
import { WhichNumber } from './controls';
import { fieldClass, type Parts } from './parts';
import { Track, type Thumb } from './Track';

/** The number a slider shows for a typed text, or nothing when the text is not a number of this language. */
function positionOf(text: string, readText: (typed: string) => string | undefined): number | undefined {
  const dotted = readText(text);
  const n = dotted === undefined ? Number.NaN : Number(dotted);
  return Number.isFinite(n) ? n : undefined;
}

interface BoxProps {
  id: string;
  text: string;
  describedBy: string | undefined;
  invalid: boolean;
  onText: (text: string) => void;
}

/** The number box. It always works, also where nobody can drag. */
function NumberBox(p: BoxProps): ReactNode {
  return <input id={p.id} type="text" inputMode="decimal" autoComplete="off" className="scale-box" value={p.text} aria-invalid={p.invalid ? true : undefined} aria-describedby={p.describedBy} onChange={(e) => p.onText(e.target.value)} />;
}

/** The button that takes the answer back, or the words that there is none yet. Both have one height, so nothing moves. */
function ClearOrEmpty(p: { answered: boolean; label: string; onClear: () => void }): ReactNode {
  return p.answered ? (
    <button type="button" className="clear-answer" aria-label={`Clear the answer to "${p.label}"`} onClick={p.onClear}>
      Clear
    </button>
  ) : (
    <p className="not-answered">Not answered yet</p>
  );
}

/**
 * A slider and a number box that start empty. Until it is moved or a number is typed the thumb is hollow, the page says "Not answered
 * yet" and nothing is sent, so "not answered" never looks like an answer (F-INP-08 R2).
 */
export function SliderField(p: Parts): ReactNode {
  const { question, store } = p;
  const text = typeof p.value === 'string' ? p.value : '';
  const reading = store.reading(question.id);
  const readText = (typed: string): string | undefined => {
    const r = store.readTyped(typed);
    return r?.kind === 'ok' ? r.text : undefined;
  };
  const at = text.trim() === '' ? undefined : positionOf(text, readText);
  const set = (next: string): void => store.set(question.id, next);
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <label htmlFor={p.id}>
        {question.label}
        {p.mark}
      </label>
      {p.help}
      {p.hint}
      <Track {...sliderBounds(question)} thumbs={[{ name: `${question.label} slider`, at, valueText: at === undefined ? 'Not answered' : text.trim() }]} describedBy={p.describedBy} onSlide={(_, next) => set(next)} />
      <div className="scale-row">
        <NumberBox id={p.id} text={text} describedBy={p.describedBy} invalid={p.error !== undefined} onText={set} />
        <ClearOrEmpty answered={text.trim() !== ''} label={question.label} onClear={() => set('')} />
      </div>
      {reading?.kind === 'ask' ? <WhichNumber reading={reading} typed={text} onChoose={(choice) => store.confirmNumber(question.id, choice)} /> : null}
      {p.mistake}
    </div>
  );
}

/** Two numbers on one line, the lower and the upper. Both start empty. A thumb never passes the other one. */
export function RangeSliderField(p: Parts): ReactNode {
  const { question, store } = p;
  const bounds = sliderBounds(question);
  const list = Array.isArray(p.value) ? p.value : [];
  const texts: [string, string] = [list[0] ?? '', list[1] ?? ''];
  const set = (which: 0 | 1, next: string): void => store.set(question.id, which === 0 ? [next, texts[1]] : [texts[0], next]);
  const readText = (typed: string): string | undefined => {
    const r = store.readTyped(typed);
    return r?.kind === 'ok' ? r.text : undefined;
  };
  const at = texts.map((t) => (t.trim() === '' ? undefined : positionOf(t, readText)));
  // Sliding stops at the other thumb. When the other one is not answered yet it takes the end where it stands, so one movement gives a
  // whole answer. Typing in a box is free, and the check says when the lower value is above the upper.
  const slid = (which: number, next: string): void => {
    const other = at[1 - which];
    const past = other !== undefined && (which === 0 ? Number(next) > other : Number(next) < other);
    const mine = past ? String(other) : next;
    const theirs = (texts[1 - which] ?? '').trim() === '' ? (which === 0 ? bounds.max : bounds.min) : (texts[1 - which] ?? '');
    store.set(question.id, which === 0 ? [mine, theirs] : [theirs, mine]);
  };
  const thumb = (i: 0 | 1, name: string): Thumb => ({ name, at: at[i], valueText: at[i] === undefined ? 'Not answered' : texts[i].trim() });
  const box = { describedBy: p.describedBy, invalid: p.error !== undefined };
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <fieldset aria-describedby={p.describedBy}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        {p.hint}
        <Track {...bounds} thumbs={[thumb(0, 'Lower value slider'), thumb(1, 'Upper value slider')]} describedBy={p.describedBy} onSlide={slid} />
        <div className="scale-pair">
          <div>
            <label htmlFor={`${p.id}-low`}>Lower value</label>
            <NumberBox {...box} id={`${p.id}-low`} text={texts[0]} onText={(t) => set(0, t)} />
          </div>
          <div>
            <label htmlFor={`${p.id}-high`}>Upper value</label>
            <NumberBox {...box} id={`${p.id}-high`} text={texts[1]} onText={(t) => set(1, t)} />
          </div>
        </div>
        <ClearOrEmpty answered={texts.some((v) => v.trim() !== '')} label={question.label} onClear={() => store.set(question.id, ['', ''])} />
      </fieldset>
      {p.mistake}
    </div>
  );
}
