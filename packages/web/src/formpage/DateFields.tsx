import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { isRealDay } from '@portable-forms/core';
import { Calendar } from './Calendar';
import { offsetAt } from './calendarDays';
import { fieldClass, type Parts } from './parts';

function CalendarIcon(): ReactNode {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
      <rect x="3.500" y="5" width="17" height="15" rx="2.500" />
      <path d="M3.500 10h17M8 3v4M16 3v4" />
    </svg>
  );
}

/**
 * A typed day beside a button that opens a calendar. The box always works. The calendar and the box are one answer: a picked day fills
 * the box and a typed day moves the calendar (F-INP-10 R2).
 */
function DayBox(props: {
  id: string;
  value: string;
  min: string | undefined;
  max: string | undefined;
  locale: string;
  /** The name of the button that opens the calendar. */
  button: string;
  describedBy: string | undefined;
  invalid: boolean;
  onText: (text: string) => void;
}): ReactNode {
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const calendarId = `${useId()}-calendar`;
  // The calendar lies over the page, so a press anywhere else closes it.
  useEffect(() => {
    if (!open) return;
    const away = (e: Event): void => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  // The calendar only limits what is real. A typed text that is no day leaves the calendar as it was.
  const close = (): void => {
    setOpen(false);
    toggle.current?.focus();
  };
  return (
    <div className="day-field" ref={box}>
      <div className="day-box">
        <input
          id={props.id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="YYYY-MM-DD"
          value={props.value}
          aria-invalid={props.invalid ? true : undefined}
          aria-describedby={props.describedBy}
          onChange={(e) => props.onText(e.target.value)}
        />
        <button type="button" ref={toggle} className="calendar-toggle" aria-label={props.button} aria-expanded={open} aria-controls={open ? calendarId : undefined} onClick={() => setOpen((v) => !v)}>
          <CalendarIcon />
        </button>
      </div>
      {open ? (
        <div id={calendarId}>
          <Calendar
            value={props.value.trim()}
            min={props.min}
            max={props.max}
            locale={props.locale}
            onPick={(day) => {
              props.onText(day);
              setOpen(false);
              document.getElementById(props.id)?.focus();
            }}
            onClose={close}
          />
        </div>
      ) : null}
    </div>
  );
}

const day = (v: string | undefined): string | undefined => (v !== undefined && isRealDay(v) ? v : undefined);

export function DateField(p: Parts): ReactNode {
  const { question, store } = p;
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <label htmlFor={p.id}>
        {question.label}
        {p.mark}
      </label>
      {p.help}
      {p.hint}
      <DayBox
        id={p.id}
        value={typeof p.value === 'string' ? p.value : ''}
        min={question.earliest}
        max={question.latest}
        locale={store.locale}
        button={`Open the calendar for "${question.label}"`}
        describedBy={p.describedBy}
        invalid={p.error !== undefined}
        onText={(text) => store.set(question.id, text)}
      />
      {p.mistake}
    </div>
  );
}

/** A first and a last day. The calendar of the end does not offer days before the start. */
export function DateRangeField(p: Parts): ReactNode {
  const { question, store } = p;
  const list = Array.isArray(p.value) ? p.value : [];
  const start = list[0] ?? '';
  const end = list[1] ?? '';
  const startDay = day(start.trim());
  const set = (which: 0 | 1, text: string): void => store.set(question.id, which === 0 ? [text, end] : [start, text]);
  const later = startDay !== undefined && (question.earliest === undefined || startDay > question.earliest) ? startDay : question.earliest;
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <fieldset aria-describedby={p.describedBy}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        {p.hint}
        <div className="day-pair">
          <div className="day-part">
            <label htmlFor={`${p.id}-start`}>Start</label>
            <DayBox id={`${p.id}-start`} value={start} min={question.earliest} max={question.latest} locale={store.locale} button={`Open the calendar for the start of "${question.label}"`} describedBy={p.describedBy} invalid={p.error !== undefined} onText={(t) => set(0, t)} />
          </div>
          <div className="day-part">
            <label htmlFor={`${p.id}-end`}>End</label>
            <DayBox id={`${p.id}-end`} value={end} min={later} max={question.latest} locale={store.locale} button={`Open the calendar for the end of "${question.label}"`} describedBy={p.describedBy} invalid={p.error !== undefined} onText={(t) => set(1, t)} />
          </div>
        </div>
      </fieldset>
      {p.mistake}
    </div>
  );
}

/** The time box of the browser. It keeps what was typed as HH:MM and knows 24 hours and 12 hours by language. */
export function TimeField(p: Parts): ReactNode {
  const { question, store } = p;
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <label htmlFor={p.id}>
        {question.label}
        {p.mark}
      </label>
      {p.help}
      {p.hint}
      <input
        id={p.id}
        type="time"
        className="time-box"
        value={typeof p.value === 'string' ? p.value : ''}
        {...(question.earliest === undefined ? {} : { min: question.earliest })}
        {...(question.latest === undefined ? {} : { max: question.latest })}
        aria-invalid={p.error ? true : undefined}
        aria-describedby={p.describedBy}
        onChange={(e) => store.set(question.id, e.target.value)}
      />
      {p.mistake}
    </div>
  );
}

function split(value: string | undefined): { day: string; time: string } {
  if (value === undefined) return { day: '', time: '' };
  const at = value.indexOf('T');
  if (at < 0) return { day: value, time: '' };
  return { day: value.slice(0, at), time: /^\d{2}:\d{2}/.test(value.slice(at + 1)) ? value.slice(at + 1, at + 6) : '' };
}

function zoneWords(zone: string): string {
  return zone === 'Z' ? 'UTC' : `UTC${zone}`;
}

/**
 * A day and a time, and the time zone of the browser beside them. The zone is stored with the answer (F-INP-13 R1).
 * The answer is the day, the time and the zone together, for example 2024-02-29T10:30+08:00.
 */
export function DateTimeField(p: Parts): ReactNode {
  const { question, store } = p;
  const value = typeof p.value === 'string' ? p.value : undefined;
  const [parts, setParts] = useState(() => split(value));
  const composed = (d: string, t: string): string => (d === '' && t === '' ? '' : `${d}T${t}${offsetAt(d, t)}`);
  // The page may replace the value from outside (the form was cleared). Then the boxes follow it.
  useEffect(() => {
    if ((value ?? '') !== composed(parts.day, parts.time)) setParts(split(value));
  }, [value]);
  const change = (next: { day: string; time: string }): void => {
    setParts(next);
    store.set(question.id, composed(next.day, next.time));
  };
  const zone = offsetAt(parts.day, parts.time);
  const invalid = p.error !== undefined;
  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <fieldset aria-describedby={p.describedBy}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        {p.hint}
        <div className="day-pair">
          <div className="day-part">
            <label htmlFor={`${p.id}-day`}>Day</label>
            <DayBox
              id={`${p.id}-day`}
              value={parts.day}
              min={undefined}
              max={undefined}
              locale={store.locale}
              button={`Open the calendar for the day of "${question.label}"`}
              describedBy={p.describedBy}
              invalid={invalid}
              onText={(text) => change({ ...parts, day: text })}
            />
          </div>
          <div className="day-part">
            <label htmlFor={`${p.id}-time`}>Time</label>
            <input id={`${p.id}-time`} type="time" className="time-box" value={parts.time} aria-invalid={invalid ? true : undefined} aria-describedby={p.describedBy} onChange={(e) => change({ ...parts, time: e.target.value })} />
          </div>
        </div>
        <p className="zone">{`Time zone: ${zoneWords(zone)}`}</p>
      </fieldset>
      {p.mistake}
    </div>
  );
}
