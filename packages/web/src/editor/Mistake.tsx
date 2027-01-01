import type { ReactNode } from 'react';

/**
 * The place of a mistake under a field. While the field is a mistake, the block exists and keeps the height of the sentence
 * (a hidden copy in `data-ghost`), so the sentence that is placed over it when the field is left moves nothing (F-QST-09 R7).
 * The sentence comes from core. Without a mistake there is nothing.
 */
export function Mistake(props: {
  id: string;
  message: string | undefined;
  shown: boolean;
}): ReactNode {
  if (props.message === undefined) return null;
  return (
    <div className="slot" data-ghost={props.message}>
      {props.shown ? (
        <p role="alert" className="error missing" id={props.id}>
          {props.message}
        </p>
      ) : null}
    </div>
  );
}
