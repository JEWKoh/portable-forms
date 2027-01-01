import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { isRealDay } from '@portable-forms/core';
import { addDays, addMonths, clampDay, daysInMonth, makeDay, parseDay, today, weekdayOf } from './calendarDays';

interface CalendarProps {
  /** The typed day. A day that is not real is ignored. */
  value: string;
  min: string | undefined;
  max: string | undefined;
  locale: string;
  onPick: (day: string) => void;
  onClose: () => void;
}

function names(locale: string): { month: (day: string) => string; weekdays: { short: string; long: string }[] } {
  const safe = (fn: () => Intl.DateTimeFormat): Intl.DateTimeFormat => {
    try {
      return fn();
    } catch {
      return new Intl.DateTimeFormat('en', { timeZone: 'UTC', month: 'long', year: 'numeric' });
    }
  };
  const month = safe(() => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', month: 'long', year: 'numeric' }));
  const short = safe(() => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'short' }));
  const long = safe(() => new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' }));
  // 2024-01-01 is a Monday.
  const days = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)));
  return { month: (day) => month.format(new Date(Date.UTC(parseDay(day).y, parseDay(day).m - 1, 1))), weekdays: days.map((d) => ({ short: short.format(d), long: long.format(d) })) };
}

/**
 * A month grid built here, without a package (D-49). The day of the typed box is marked and the arrow keys move by a day and a week,
 * Page Up and Page Down by a month, Home and End to the start and the end of the week, Escape closes it. One day can be tabbed to.
 * A day outside the earliest and the latest cannot be picked.
 */
export function Calendar(props: CalendarProps): ReactNode {
  const { value, min, max } = props;
  const words = useMemo(() => names(props.locale), [props.locale]);
  const chosen = isRealDay(value) ? value : undefined;
  const [focus, setFocus] = useState(() => clampDay(chosen ?? today(), min, max));
  // The calendar takes the focus when it opens and when a key moved it, and not when the person types in the box.
  const takeFocus = useRef(true);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (chosen !== undefined) setFocus(clampDay(chosen, min, max));
  }, [chosen, min, max]);

  useEffect(() => {
    if (!takeFocus.current) return;
    takeFocus.current = false;
    root.current?.querySelector<HTMLButtonElement>(`button[data-day="${focus}"]`)?.focus();
  }, [focus]);

  const go = (day: string): void => {
    const next = clampDay(day, min, max);
    if (next === focus) return;
    takeFocus.current = true;
    setFocus(next);
  };

  const { y, m } = parseDay(focus);
  const first = makeDay(y, m, 1);
  const lead = weekdayOf(first);
  const count = daysInMonth(y, m);
  const cells: (number | undefined)[] = [...Array.from({ length: lead }, () => undefined), ...Array.from({ length: count }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(undefined);
  const weeks = Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const now = today();
  const monthName = words.month(focus);

  const keys = (event: KeyboardEvent): void => {
    const move: Record<string, string> = {
      ArrowLeft: addDays(focus, -1),
      ArrowRight: addDays(focus, 1),
      ArrowUp: addDays(focus, -7),
      ArrowDown: addDays(focus, 7),
      Home: addDays(focus, -weekdayOf(focus)),
      End: addDays(focus, 6 - weekdayOf(focus)),
      PageUp: addMonths(focus, event.shiftKey ? -12 : -1),
      PageDown: addMonths(focus, event.shiftKey ? 12 : 1),
    };
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      props.onClose();
    } else if (Object.hasOwn(move, event.key) && (event.target as HTMLElement).closest('table')) {
      event.preventDefault();
      go(move[event.key] as string);
    }
  };

  return (
    <div className="calendar" role="group" aria-label="Calendar" ref={root} onKeyDown={keys}>
      <div className="calendar-head">
        <button type="button" aria-label="Previous month" onClick={() => setFocus(clampDay(addMonths(focus, -1), min, max))}>
          <span aria-hidden="true">‹</span>
        </button>
        <p className="calendar-title" aria-live="polite">
          {monthName}
        </p>
        <button type="button" aria-label="Next month" onClick={() => setFocus(clampDay(addMonths(focus, 1), min, max))}>
          <span aria-hidden="true">›</span>
        </button>
      </div>
      <table className="calendar-grid">
        <thead>
          <tr>
            {words.weekdays.map((w) => (
              <th key={w.long} scope="col" abbr={w.long}>
                {w.short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week, i) => (
            <tr key={i}>
              {week.map((n, j) => {
                if (n === undefined) return <td key={j} />;
                const day = makeDay(y, m, n);
                const off = (min !== undefined && day < min) || (max !== undefined && day > max);
                const label = `${n} ${monthName}`;
                return (
                  <td key={j}>
                    <button
                      type="button"
                      data-day={day}
                      className={day === chosen ? 'day on' : 'day'}
                      aria-label={label}
                      aria-pressed={day === chosen}
                      aria-current={day === now ? 'date' : undefined}
                      disabled={off}
                      tabIndex={day === focus ? 0 : -1}
                      onClick={() => props.onPick(day)}
                    >
                      {n}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
