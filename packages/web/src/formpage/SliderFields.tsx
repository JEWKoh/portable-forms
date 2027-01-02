import type { ReactNode } from 'react';
import { sliderBounds } from '@portable-forms/core';
import { WhichNumber } from './controls';
import { fieldClass, type Parts } from './parts';
import { Bubbles } from './Bubbles';
import { Track, type Thumb } from './Track';

/** The number a slider shows for a typed text, or nothing when the text is not a number of this language. */
function positionOf(text: string, readText: (typed: string) => string | undefined): number | undefined {
  const dotted = readText(text);
  const n = dotted === undefined ? Number.NaN : Number(dotted);
  return Number.isFinite(n) ? n : undefined;
}

/** The cross beside the question that takes the answer back. It lies over the corner, so nothing moves when it comes or goes. */
function Clear(p: { answered: boolean; label: string; onClear: () => void }): ReactNode {
  if (!p.answered) return null;
  return (
    <button type="button" className="clear-answer icon" aria-label={`Clear the answer to "${p.label}"`} title="Clear" onClick={p.onClear}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" focusable="false">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

/**
 * A slider and a number field that start empty. Until it is moved or a number is typed a dash stands for the number, the thumb is hollow,
 * and nothing is sent, so "not answered" never looks like an answer (F-INP-08 R2).
 */
export function SliderField(p: Parts): ReactNode {
  const { question, store } = p;
  const bounds = sliderBounds(question);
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
      <div className="sr-only">{p.hint}</div>
      <Bubbles {...bounds} locale={store.locale} describedBy={p.describedBy} invalid={p.error !== undefined} bubbles={[{ id: p.id, text, value: at, waitsAt: Number(bounds.min), onText: set }]} />
      <Track {...bounds} locale={store.locale} thumbs={[{ name: `${question.label} slider`, at, valueText: at === undefined ? 'Not answered' : text.trim() }]} describedBy={p.describedBy} onSlide={(_, next) => set(next)} />
      <Clear answered={text.trim() !== ''} label={question.label} onClear={() => set('')} />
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
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <fieldset className="scale-group" aria-describedby={p.describedBy}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        <div className="sr-only">{p.hint}</div>
        <Bubbles
          {...bounds}
          locale={store.locale}
          describedBy={p.describedBy}
          invalid={p.error !== undefined}
          bubbles={[
            { id: `${p.id}-low`, name: 'From', text: texts[0], value: at[0], waitsAt: Number(bounds.min), onText: (t) => set(0, t) },
            { id: `${p.id}-high`, name: 'To', text: texts[1], value: at[1], waitsAt: Number(bounds.max), onText: (t) => set(1, t) },
          ]}
        />
        <Track {...bounds} locale={store.locale} thumbs={[thumb(0, 'Lower value slider'), thumb(1, 'Upper value slider')]} describedBy={p.describedBy} onSlide={slid} />
        <Clear answered={texts.some((v) => v.trim() !== '')} label={question.label} onClear={() => store.set(question.id, ['', ''])} />
      </fieldset>
      {p.mistake}
    </div>
  );
}
