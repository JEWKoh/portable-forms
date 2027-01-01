import type { ReactNode } from 'react';

/**
 * The place of a mistake under a field (F-QST-09 R7). With `keep` it is always one line high, with or without a mistake, so neither
 * the sentence nor the first letter typed moves anything below. When the sentence needs more lines, a hidden copy (`data-ghost`)
 * keeps that height while the field is a mistake. The sentence comes from core.
 */
export function Mistake(props: { id: string; message: string | undefined; shown: boolean; keep?: boolean }): ReactNode {
  if (props.message === undefined && !props.keep) return null;
  return (
    <div className={props.keep ? 'slot keep' : 'slot'} data-ghost={props.message ?? '\u00a0'}>
      {props.shown && props.message !== undefined ? (
        <p role="alert" className="error missing" id={props.id}>
          {props.message}
        </p>
      ) : null}
    </div>
  );
}
