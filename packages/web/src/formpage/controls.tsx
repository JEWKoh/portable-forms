import type { ReactNode } from 'react';
import type { NumberReading } from '@portable-forms/core';

/**
 * The stars of a rating, each one a radio button. The stars up to the chosen one are filled and the others are outlines, so the
 * mark is a shape as well as a colour. The name of each star is its number, for a screen reader.
 */
export function Stars(props: { name: string; count: number; value: string | undefined; describedBy: string | undefined; onChoose: (value: string) => void }): ReactNode {
  const chosen = Number(props.value ?? 0);
  return (
    <div className="stars">
      {Array.from({ length: props.count }, (_, i) => {
        const n = i + 1;
        return (
          <label key={n} className={n <= chosen ? 'star on' : 'star'}>
            <input type="radio" name={props.name} checked={n === chosen} aria-describedby={props.describedBy} onChange={() => props.onChoose(String(n))} />
            <span aria-hidden="true" className="star-shape">
              ★
            </span>
            <span className="sr-only">{`${n} ${n === 1 ? 'star' : 'stars'}`}</span>
          </label>
        );
      })}
    </div>
  );
}

/** The two readings of a doubtful number such as 1,234, as buttons. The person says which one is meant (D-46). */
export function WhichNumber(props: { reading: Extract<NumberReading, { kind: 'ask' }>; typed: string; onChoose: (text: string) => void }): ReactNode {
  return (
    <div role="group" aria-label="Which number do you mean?" className="which-number">
      <p>{`Which number do you mean by ${props.typed.trim()}?`}</p>
      {props.reading.choices.map((c) => (
        <button key={c} type="button" onClick={() => props.onChoose(c)}>
          {c}
        </button>
      ))}
    </div>
  );
}
