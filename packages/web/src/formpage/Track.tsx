import { useId, useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { shortNumber } from './shortNumber';

/** Half of a thumb in px. The line starts and ends that far from the edges, so a thumb at the end lies inside (styles.css). */
export const HALF = 14;
/** More steps than this show no dots. */
const MOST_DOTS = 12;
/** A finger that moved less than this is a tap. */
const TAP = 5;

export interface Thumb {
  /** The name for a screen reader. */
  name: string;
  /** Where it stands. Nothing while it is not answered: then it waits at its end of the line, hollow. */
  at: number | undefined;
  valueText: string;
}

interface Props {
  min: string;
  max: string;
  step: string;
  /** One thumb, or the lower and the upper one. */
  thumbs: Thumb[];
  describedBy: string | undefined;
  locale: string;
  onSlide: (which: number, text: string) => void;
}

/** The press that is going on. `which` is the thumb it moves, `live` says that it sets values. */
interface Held {
  id: number;
  x: number;
  y: number;
  live: boolean;
  which?: number | undefined;
}

const BACK = ['Home', 'ArrowLeft', 'ArrowDown', 'PageDown'];
const ON = ['End', 'ArrowRight', 'ArrowUp', 'PageUp'];

/** An end of the scale in few signs. Under 10,000 it stays as the designer wrote it. */
function endText(text: string, locale: string): string {
  return Math.abs(Number(text)) < 10_000 ? text : shortNumber(Number(text), locale);
}

/** The nearest allowed number, as text. The browser's own slider does the rounding, so steps such as 0.1 stay exact. */
function onStep(p: Props, n: number): string {
  const probe = document.createElement('input');
  probe.type = 'range';
  probe.min = p.min;
  probe.max = p.max;
  probe.step = p.step;
  probe.value = String(n);
  return probe.value;
}

/**
 * One line with one or two thumbs (F-INP-08, F-INP-09). The sliders of the browser lie on the line for the keyboard and the screen
 * reader. Mouse and finger are read here: two sliders of the browser cannot share one line, and Safari on a phone moves a slider only
 * when the finger starts exactly on its thumb. A finger that scrolls the page sets nothing: it counts when it moves sideways or taps.
 */
export function Track(p: Props): ReactNode {
  const line = useRef<HTMLDivElement>(null);
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const held = useRef<Held | undefined>(undefined);
  const min = Number(p.min);
  const span = Number(p.max) - min;
  const place = (i: number): number => Math.min(Math.max(p.thumbs[i]?.at ?? (i === 0 ? min : min + span), min), min + span);
  const share = (n: number): number => (span === 0 ? 0 : ((n - min) / span) * 100);

  const numberAt = (x: number): number => {
    const box = line.current?.getBoundingClientRect();
    if (!box || box.width <= 2 * HALF) return min;
    return min + Math.min(Math.max((x - box.left - HALF) / (box.width - 2 * HALF), 0), 1) * span;
  };
  // The thumb that is nearer to where the press began. When both stand on one number, the direction decides, and until there is one
  // nothing is chosen: otherwise the chosen thumb could be stuck behind the other.
  const choose = (began: number, now: number): number | undefined => {
    if (p.thumbs.length < 2) return 0;
    const low = place(0);
    const high = place(1);
    if (low === high) return now > high ? 1 : now < low ? 0 : undefined;
    return Math.abs(began - low) <= Math.abs(began - high) ? 0 : 1;
  };
  const slide = (h: Held, x: number): void => {
    const to = onStep(p, numberAt(x));
    h.which ??= choose(numberAt(h.x), Number(to));
    if (h.which === undefined) return;
    inputs.current[h.which]?.focus({ preventScroll: true });
    p.onSlide(h.which, to);
  };
  const down = (e: PointerEvent<HTMLDivElement>): void => {
    if (held.current || e.button !== 0) return;
    const h: Held = { id: e.pointerId, x: e.clientX, y: e.clientY, live: e.pointerType !== 'touch' };
    held.current = h;
    if (!h.live) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    slide(h, e.clientX);
  };
  const move = (e: PointerEvent<HTMLDivElement>): void => {
    const h = held.current;
    if (h?.id !== e.pointerId) return;
    const dx = Math.abs(e.clientX - h.x);
    h.live ||= dx >= TAP && dx >= Math.abs(e.clientY - h.y);
    if (h.live) slide(h, e.clientX);
  };
  const up = (e: PointerEvent<HTMLDivElement>): void => {
    const h = held.current;
    if (h?.id !== e.pointerId) return;
    if (!h.live && Math.hypot(e.clientX - h.x, e.clientY - h.y) < TAP) slide(h, e.clientX);
    held.current = undefined;
  };
  // A slider of the browser says nothing when a key leaves it where it stands. Without an answer that place is an answer too, such as 0.
  const key = (i: number, e: KeyboardEvent): void => {
    if (p.thumbs[i]?.at !== undefined) return;
    const here = place(i);
    if (e.key !== ' ' && !(BACK.includes(e.key) && here === min) && !(ON.includes(e.key) && here === min + span)) return;
    e.preventDefault();
    p.onSlide(i, onStep(p, here));
  };
  const from = p.thumbs.length < 2 ? 0 : share(place(0));
  const to = share(place(p.thumbs.length - 1));
  const answered = p.thumbs.every((t) => t.at !== undefined);
  // A dot for each step while there are few of them.
  const steps = Math.round(span / Number(p.step));
  const dots = steps >= 2 && steps <= MOST_DOTS ? Array.from({ length: steps + 1 }, (_, i) => (i / steps) * 100) : [];

  const tipId = useId();
  const ends = [endText(p.min, p.locale), endText(p.max, p.locale)];
  const waiting = p.thumbs.filter((t) => t.at === undefined).length;
  const tip = p.thumbs.length < 2 ? `Tap the circle for ${ends[0]}` : waiting < 2 ? 'Tap the other circle' : `Tap a circle for ${ends.join(' to ')}`;

  return (
    <>
      <div
        className="track"
        ref={line}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => (held.current = undefined)}
        // Without this the press takes the focus away from the slider again.
        onMouseDown={(e) => e.preventDefault()}
      >
        <svg className={answered ? 'track-line' : 'track-line empty'} aria-hidden="true" focusable="false">
          <rect className="track-all" x="0" y="0" width="100%" height="6" rx="3" />
          {answered ? <rect className="track-part" x={`${from}%`} y="0" width={`${Math.max(to - from, 0)}%`} height="6" rx="3" /> : null}
          {dots.map((d) => (
            <circle key={d} className={answered && d >= from && d <= to ? 'track-dot in' : 'track-dot'} cx={`${d}%`} cy="3" r="1.5" />
          ))}
        </svg>
        {p.thumbs.map((t, i) => (
          <input
            key={t.name}
            ref={(el) => {
              inputs.current[i] = el;
            }}
            type="range"
            className="scale-range"
            min={p.min}
            max={p.max}
            step={p.step}
            value={place(i)}
            data-empty={t.at === undefined ? 'true' : undefined}
            aria-valuetext={t.valueText}
            aria-label={t.name}
            aria-describedby={[p.describedBy, answered ? '' : tipId].filter(Boolean).join(' ') || undefined}
            onKeyDown={(e) => key(i, e)}
            onChange={(e) => p.onSlide(i, e.target.value)}
          />
        ))}
      </div>
      <div className="scale-ends">
        <span className="scale-end" aria-hidden="true">
          {ends[0]}
        </span>
        {answered ? null : (
          <span className="scale-tip" id={tipId}>
            {tip}
            <span className="sr-only">, or press Space</span>
          </span>
        )}
        <span className="scale-end" aria-hidden="true">
          {ends[1]}
        </span>
      </div>
    </>
  );
}
