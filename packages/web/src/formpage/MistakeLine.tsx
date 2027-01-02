import type { ReactNode } from 'react';

/**
 * The line above Send and Next (F-MSG-01): "3 answers need checking" and a button to the first one. It has its place from the start,
 * so it is also the live region that a screen reader follows, and it moves no button when it comes or goes (F-TST-04, D-91).
 */
export function MistakeLine(props: { count: number; onFirst: () => void }): ReactNode {
  const { count } = props;
  return (
    <div className="mistake-line" aria-live="polite">
      {count > 0 ? (
        <>
          <p>{`${count} ${count === 1 ? 'answer needs' : 'answers need'} checking`}</p>
          <button type="button" onClick={props.onFirst}>
            Go to the first one
          </button>
        </>
      ) : null}
    </div>
  );
}
