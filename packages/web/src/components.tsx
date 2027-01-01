import { useEffect, useRef, type ReactNode } from 'react';

/** The one step that cannot be undone asks first, and says so (J-7). Focus starts on Cancel. */
export function Confirm(props: { question: string; yes: string; onYes: () => void; onCancel: () => void }): ReactNode {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);
  return (
    <div className="confirm" role="group" aria-label="Please confirm">
      <p>
        {props.question} <strong>This cannot be undone.</strong>
      </p>
      <div className="actions">
        <button type="button" className="danger" onClick={props.onYes}>
          {props.yes}
        </button>
        <button type="button" ref={cancel} onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function Skeleton(): ReactNode {
  return (
    <div aria-busy="true">
      <p role="status" className="muted">
        Loading...
      </p>
      <ul className="skeleton" aria-hidden="true">
        <li />
        <li />
        <li />
      </ul>
    </div>
  );
}

export function LoadError(props: { message: string; detail?: string | undefined; onRetry: () => void }): ReactNode {
  return (
    <div className="problem" role="alert">
      <p>{props.message}</p>
      {props.detail ? <p className="muted">{props.detail}</p> : null}
      <button type="button" onClick={props.onRetry}>
        Try again
      </button>
    </div>
  );
}
