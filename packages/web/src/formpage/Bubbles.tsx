import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { HALF } from './Track';

/** The space between two numbers that stand side by side. */
const GAP = 6;

export interface Bubble {
  id: string;
  /** The name of the field where the question is not its label. */
  name?: string;
  /** What was typed or slid. Empty is not answered. */
  text: string;
  /** The number of the text, when it is one. */
  value: number | undefined;
  /** The end of the scale that an unanswered thumb waits at. */
  waitsAt: number;
  onText: (text: string) => void;
}

/** A number in few signs, such as 10K or 1.5M, from 10,000 on. A number that would lose something stays as it is while it fits. */
export function shortNumber(n: number, locale: string): string {
  if (Math.abs(n) < 10_000) return String(n);
  const short = new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 2 }).format(n);
  const unit = Math.abs(n) >= 1e9 ? 1e9 : Math.abs(n) >= 1e6 ? 1e6 : 1e3;
  const exact = Math.abs(Math.round((n / unit) * 100) * (unit / 100) - n) < 1e-9;
  return exact || String(n).length > 6 ? short : String(n);
}

interface Props {
  min: string;
  max: string;
  bubbles: Bubble[];
  locale: string;
  describedBy: string | undefined;
  invalid: boolean;
}

/**
 * The numbers above the thumbs. They travel with them, and each one is a field: a tap opens it for typing with all its digits. Two that
 * would meet move apart, and none leaves the line. The places are set by script, because the page allows no styles in its HTML.
 */
export function Bubbles(p: Props): ReactNode {
  const row = useRef<HTMLDivElement>(null);
  const min = Number(p.min);
  const max = Number(p.max);
  const shares = p.bubbles.map((b) => (max === min ? 0 : (Math.min(Math.max(b.value ?? b.waitsAt, min), max) - min) / (max - min)));
  const place = (): void => {
    const box = row.current;
    if (!box) return;
    const width = box.clientWidth;
    const items = [...box.children] as HTMLElement[];
    const half = items.map((el) => el.offsetWidth / 2);
    const at = shares.map((s, i) => Math.min(Math.max(HALF + (width - 2 * HALF) * s, half[i] ?? 0), width - (half[i] ?? 0)));
    const [a, b] = at;
    const [ha = 0, hb = 0] = half;
    if (a !== undefined && b !== undefined && b - a < ha + hb + GAP) {
      const left = Math.min(Math.max((a + b) / 2 - ha - GAP / 2 - (hb - ha) / 2, ha), width - ha - 2 * hb - GAP);
      at[0] = left;
      at[1] = left + ha + GAP + hb;
    }
    items.forEach((el, i) => {
      el.style.transform = `translateX(${Math.round((at[i] ?? 0) - (half[i] ?? 0))}px)`;
    });
  };
  const latest = useRef(place);
  latest.current = place;
  useLayoutEffect(() => latest.current());
  useLayoutEffect(() => {
    if (!row.current || typeof ResizeObserver === 'undefined') return;
    const seen = new ResizeObserver(() => latest.current());
    seen.observe(row.current);
    return () => seen.disconnect();
  }, []);
  return (
    <div className="bubbles" ref={row}>
      {p.bubbles.map((b) => {
        const shown = b.text.trim() === '' ? shortNumber(b.waitsAt, p.locale) : b.value === undefined ? b.text : Math.abs(b.value) < 10_000 ? b.text.trim() : shortNumber(b.value, p.locale);
        return (
          <div key={b.id} className={b.text.trim() === '' ? 'bubble empty' : 'bubble'} onFocus={() => latest.current()} onBlur={() => latest.current()}>
            <span className="bubble-short" aria-hidden="true">
              {shown}
            </span>
            <span className="bubble-full" aria-hidden="true">
              {b.text === '' ? shown : b.text}
            </span>
            <input id={b.id} type="text" inputMode="decimal" autoComplete="off" value={b.text} aria-label={b.name} aria-invalid={p.invalid ? true : undefined} aria-describedby={p.describedBy} onChange={(e) => b.onText(e.target.value)} />
          </div>
        );
      })}
    </div>
  );
}
