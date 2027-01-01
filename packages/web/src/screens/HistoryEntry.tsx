import { useState, type ReactNode } from 'react';
import { diffForms, getQuestion, restoreForm, type Form, type HistoryEntry, type RenamedQuestion } from '@portable-forms/core';
import { BackendError, sentenceFor, type FormsBackend } from '../backend';
import { LoadError, Skeleton } from '../components';
import { FormPage } from '../formpage';
import { useLoader } from '../hooks/useLoader';
import { hrefFor } from '../route';
import { Compare } from './Compare';
import { when } from './History';

const WARNING = 'This replaces the draft, including its closing date and response limit. Published versions and responses stay. You can go back from the history.';

/** Loads the entry and the form as it is now, and keeps them together. */
export function HistoryEntryPage(props: { backend: FormsBackend; formId: string; entryId: string }): ReactNode {
  const { backend, formId, entryId } = props;
  const { loaded, reload } = useLoader(async () => ({ entry: await backend.getHistoryEntry(formId, entryId), current: await backend.getForm(formId) }), [backend, formId, entryId]);
  if (loaded.state === 'loading') return <Skeleton />;
  if (loaded.state === 'error') {
    const newer = loaded.error instanceof BackendError && loaded.error.code === 'E_FORMAT_TOO_NEW';
    return <LoadError message={newer ? 'This state was saved by a newer version of Portable Forms.' : 'This state could not be opened.'} detail={newer ? undefined : sentenceFor(loaded.error)} onRetry={reload} />;
  }
  return <Entry key={`${entryId}:${loaded.value.current.revision}`} {...props} entry={loaded.value.entry} current={loaded.value.current} onReload={reload} />;
}

function renamedWords(form: Form, renamed: readonly RenamedQuestion[]): string[] {
  return renamed.map((r) => `The question "${getQuestion(form, r.questionId)?.label ?? ''}" keeps the data name "${r.to}" instead of "${r.from}".`);
}

function Entry(props: { backend: FormsBackend; formId: string; entry: HistoryEntry; current: Form; onReload: () => void }): ReactNode {
  const { backend, formId, entry } = props;
  const [current, setCurrent] = useState(props.current);
  const [comparing, setComparing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const [conflict, setConflict] = useState(false);
  const [done, setDone] = useState<string[]>();

  const restore = (): void => {
    const plan = restoreForm(current, entry.form);
    setBusy(true);
    setMessage(undefined);
    backend
      .restoreHistoryEntry(formId, entry.id, current.revision)
      .then((form) => {
        setCurrent(form);
        setAsking(false);
        setDone(renamedWords(plan.form, plan.renamed));
      })
      .catch((error: unknown) => {
        setAsking(false);
        if (error instanceof BackendError && error.code === 'E_CONFLICT') setConflict(true);
        else setMessage(sentenceFor(error));
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="page">
      <p>
        <a href={hrefFor({ name: 'history', id: formId })}>Back to the history</a>
      </p>
      <h1>An earlier state</h1>
      <p>
        This is how the form looked at <time dateTime={entry.at}>{when(entry.at)}</time>.
      </p>
      <div className="actions">
        <button type="button" aria-expanded={comparing} onClick={() => setComparing((v) => !v)}>
          Compare with the current form
        </button>
        <button type="button" disabled={busy || conflict} onClick={() => setAsking(true)}>
          Restore
        </button>
      </div>
      {asking ? (
        <div className="confirm" role="group" aria-label="Please confirm">
          <p>{WARNING}</p>
          <div className="actions">
            <button type="button" className="primary" disabled={busy} onClick={restore}>
              Restore this state
            </button>
            <button type="button" onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </div>
      ) : null}
      {conflict ? (
        <div className="problem" role="alert">
          <p>This form changed elsewhere. Reload to see it.</p>
          <button type="button" onClick={props.onReload}>
            Reload
          </button>
        </div>
      ) : null}
      {message ? (
        <p className="problem" role="alert">
          {message}
        </p>
      ) : null}
      {done ? (
        <div className="notice" role="status">
          <p>Restored. The draft now has this state.</p>
          {done.map((line) => (
            <p key={line}>{line}</p>
          ))}
          <p>
            <a href={hrefFor({ name: 'editor', id: formId })}>Open the form</a>
          </p>
        </div>
      ) : null}
      {comparing ? <Compare diff={diffForms(entry.form, current)} /> : null}
      <FormPage form={entry.form} readOnly titleAs="h2" />
    </div>
  );
}
