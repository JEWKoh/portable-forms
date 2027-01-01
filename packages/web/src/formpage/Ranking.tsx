import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Option } from '@portable-forms/core';
import { fieldClass, type Parts } from './parts';

/** The list with `from` taken out and put at the place `to` had. */
function moved(list: readonly string[], from: number, to: number): string[] {
  const out = [...list];
  const [item] = out.splice(from, 1);
  if (item !== undefined) out.splice(to, 0, item);
  return out;
}

/**
 * The options in the order the person wants them. Every option has a button up and a button down, and can also be dragged, so the
 * order can be set by keyboard, by finger and by mouse alike. Until something is moved or "Keep this order" is pressed the list is
 * marked as not ranked, so the order it starts in does not look like an answer (F-INP-14).
 */
export function RankingField(p: Parts): ReactNode {
  const { question, store } = p;
  const options: readonly Option[] = question.options ?? [];
  const listed = options.map((o) => o.value);
  const ranked = Array.isArray(p.value) && p.value.length === listed.length;
  const order: string[] = ranked ? (p.value as string[]) : listed;
  const byValue = (value: string): Option | undefined => options.find((o) => o.value === value);
  const [said, setSaid] = useState('');
  const [dragging, setDragging] = useState<string>();
  // The logic reads the ref, because the events of one drag can come before the page has drawn again. The state only draws the mark.
  const source = useRef<string | undefined>(undefined);
  // After a move the focus goes back to the same button of the option, or to its other button when this one is at the end.
  const refocus = useRef<{ value: string; way: 'up' | 'down' } | undefined>(undefined);
  const buttons = useRef(new Map<string, HTMLButtonElement>());

  useEffect(() => {
    const target = refocus.current;
    if (!target) return;
    refocus.current = undefined;
    const wanted = buttons.current.get(`${target.value}:${target.way}`);
    const other = buttons.current.get(`${target.value}:${target.way === 'up' ? 'down' : 'up'}`);
    (wanted && !wanted.disabled ? wanted : other)?.focus();
  });

  const put = (next: string[], value: string, way: 'up' | 'down' | undefined): void => {
    store.set(question.id, next);
    if (way) refocus.current = { value, way };
    setSaid(`${byValue(value)?.label ?? value} is now number ${next.indexOf(value) + 1} of ${next.length}.`);
  };
  const step = (value: string, by: -1 | 1): void => {
    const at = order.indexOf(value);
    const to = at + by;
    if (to < 0 || to >= order.length) return;
    put(moved(order, at, to), value, by < 0 ? 'up' : 'down');
  };
  const drop = (target: string): void => {
    const from = source.current;
    if (from === undefined || from === target) return;
    put(moved(order, order.indexOf(from), order.indexOf(target)), from, undefined);
  };

  return (
    <div className={fieldClass(p.error)} data-question={question.id}>
      <fieldset aria-describedby={p.describedBy}>
        <legend>
          {question.label}
          {p.mark}
        </legend>
        {p.help}
        {ranked ? null : (
          <p className="muted rank-note">
            Not ranked yet. Move an option, or{' '}
            <button type="button" className="link" onClick={() => store.set(question.id, listed)}>
              Keep this order
            </button>
            .
          </p>
        )}
        <ol className={ranked ? 'ranking' : 'ranking unranked'}>
          {order.map((value, i) => {
            const label = byValue(value)?.label ?? value;
            return (
              <li
                key={value}
                draggable
                className={dragging === value ? 'dragging' : undefined}
                onDragStart={(e) => {
                  source.current = value;
                  setDragging(value);
                  (e as { dataTransfer?: DataTransfer }).dataTransfer?.setData('text/plain', value);
                }}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  drop(value);
                }}
                onDragEnd={() => {
                  source.current = undefined;
                  setDragging(undefined);
                }}
              >
                <span className="rank-number" aria-hidden="true">
                  {i + 1}
                </span>
                <span className="rank-text">{label}</span>
                <span className="rank-buttons">
                  <button type="button" aria-label={`Move "${label}" up`} disabled={i === 0} ref={(el) => void (el ? buttons.current.set(`${value}:up`, el) : buttons.current.delete(`${value}:up`))} onClick={() => step(value, -1)}>
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button type="button" aria-label={`Move "${label}" down`} disabled={i === order.length - 1} ref={(el) => void (el ? buttons.current.set(`${value}:down`, el) : buttons.current.delete(`${value}:down`))} onClick={() => step(value, 1)}>
                    <span aria-hidden="true">↓</span>
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
        <p className="rank-live sr-only" aria-live="polite">
          {said}
        </p>
      </fieldset>
      {p.mistake}
    </div>
  );
}
