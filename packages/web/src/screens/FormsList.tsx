import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { copyForm } from '@portable-forms/core';
import { BackendError, sentenceFor, type FormSummary, type FormsBackend } from '../backend';
import { Confirm, LoadError, Skeleton } from '../components';
import { createBlankForm } from '../forms';
import { go, hrefFor } from '../route';

const NEWER = 'This form was made by a newer version of Portable Forms.';

const STATUS = { draft: 'Draft', published: 'Published', closed: 'Closed' } as const;

function answers(n: number): string {
  return `${n} ${n === 1 ? 'response' : 'responses'}`;
}

/** The list of forms: create, open, delete (F-FRM-01, F-FRM-02, F-FRM-06). */
export function FormsList(props: { backend: FormsBackend; pageSize?: number; /** Whether this build holds the scan page. */ scan?: boolean }): ReactNode {
  const { backend, pageSize = 25 } = props;
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>('loading');
  const [items, setItems] = useState<FormSummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [message, setMessage] = useState<string>();
  const [creating, setCreating] = useState(false);
  const [title, setTitle] = useState('');
  const [titleError, setTitleError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState<string>();
  const titleField = useRef<HTMLInputElement>(null);
  const newButton = useRef<HTMLButtonElement>(null);

  const load = useCallback(() => {
    setPhase('loading');
    backend.listForms(undefined, pageSize).then(
      (page) => {
        setItems(page.items);
        setCursor(page.nextCursor);
        setPhase('ready');
      },
      () => setPhase('error'),
    );
  }, [backend, pageSize]);

  useEffect(load, [load]);
  useEffect(() => {
    if (creating) titleField.current?.focus();
  }, [creating]);

  const showMore = (): void => {
    if (cursor === null) return;
    setMore(true);
    backend
      .listForms(cursor, pageSize)
      .then((page) => {
        setItems((old) => [...old, ...page.items]);
        setCursor(page.nextCursor);
        setMessage(undefined);
      })
      .catch((error: unknown) => setMessage(sentenceFor(error)))
      .finally(() => setMore(false));
  };

  const create = (event: FormEvent): void => {
    event.preventDefault();
    const clean = title.trim();
    if (clean === '') {
      setTitleError(true);
      titleField.current?.focus();
      return;
    }
    setBusy(true);
    const form = createBlankForm(clean);
    backend
      .createForm(form)
      .then((made) => go({ name: 'editor', id: made.id }))
      .catch((error: unknown) => {
        setMessage(sentenceFor(error));
        setBusy(false);
      });
  };

  /** A new draft "Copy of ..." with the same sections and questions, opened for editing (F-CPY-01). */
  const copy = (id: string): void => {
    setMessage(undefined);
    backend
      .getForm(id)
      .then((form) => {
        const copied = copyForm(form);
        if (!copied.ok) throw new BackendError(copied.code, copied.problems[0]?.message ?? '');
        return backend.createForm(copied.value, { kind: 'copy', from: id });
      })
      .then((made) => go({ name: 'editor', id: made.id }))
      .catch((error: unknown) => setMessage(error instanceof BackendError && error.code === 'E_FORMAT_TOO_NEW' ? NEWER : sentenceFor(error)));
  };

  const remove = (id: string): void => {
    backend
      .deleteForm(id)
      .then(() => {
        setItems((old) => old.filter((f) => f.id !== id));
        setConfirming(undefined);
        setMessage(undefined);
        newButton.current?.focus();
      })
      .catch((error: unknown) => setMessage(sentenceFor(error)));
  };

  return (
    <div className="page">
      <h1>Your forms</h1>
      {backend.mode === 'device' ? (
        <p className="note">Forms and responses are kept in this browser on this device. Clearing site data removes them.</p>
      ) : null}
      {message ? (
        <p className="problem" role="alert">
          {message}
        </p>
      ) : null}
      {creating ? (
        <form className="create" onSubmit={create} noValidate>
          <label htmlFor="new-title">Title of the new form</label>
          <input
            id="new-title"
            ref={titleField}
            value={title}
            maxLength={200}
            aria-invalid={titleError}
            aria-describedby={titleError ? 'new-title-error' : undefined}
            onChange={(e) => {
              setTitle(e.target.value);
              if (e.target.value.trim() !== '') setTitleError(false);
            }}
          />
          {titleError ? (
            <p className="error" id="new-title-error">
              Give the form a title.
            </p>
          ) : null}
          <div className="actions">
            <button type="submit" className="primary" disabled={busy}>
              Create form
            </button>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setTitleError(false);
                newButton.current?.focus();
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : (
        <p>
          <button type="button" className="primary" ref={newButton} onClick={() => setCreating(true)}>
            New form
          </button>{' '}
          <a className="button" href={hrefFor({ name: 'import' })}>
            Open file
          </a>{' '}
          {props.scan ? (
            <a className="button" href="scan.html">
              From a scan
            </a>
          ) : null}
        </p>
      )}
      {phase === 'loading' ? <Skeleton /> : null}
      {phase === 'error' ? <LoadError message="The list could not be loaded." onRetry={load} /> : null}
      {phase === 'ready' && items.length === 0 ? <p>No forms yet. Create your first one.</p> : null}
      {phase === 'ready' && items.length > 0 ? (
        <ul className="forms">
          {items.map((form) => (
            <li key={form.id}>
              <div className="form-main">
                <a className="form-title" href={hrefFor({ name: 'editor', id: form.id })}>
                  {form.title}
                </a>
                <span className={`badge ${form.status}`}>{STATUS[form.status]}</span>
                <span className="muted">{answers(form.answerCount)}</span>
              </div>
              <button type="button" aria-label={`Copy "${form.title}"`} onClick={() => copy(form.id)}>
                Copy
              </button>
              {confirming === form.id ? (
                <Confirm question={`Delete "${form.title}" with its versions and responses?`} yes="Yes, delete the form" onYes={() => remove(form.id)} onCancel={() => setConfirming(undefined)} />
              ) : (
                <button type="button" aria-label={`Delete "${form.title}"`} onClick={() => setConfirming(form.id)}>
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      {phase === 'ready' && cursor !== null ? (
        <button type="button" disabled={more} onClick={showMore}>
          Show more
        </button>
      ) : null}
    </div>
  );
}
