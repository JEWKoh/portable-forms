import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { QuestionOverview } from '@portable-forms/core';
import { sentenceFor, type AnswerRecord, type FormsBackend } from '../backend';
import { Confirm, LoadError, Skeleton } from '../components';
import { hrefFor } from '../route';
import { loadOverview } from './allAnswers';
import { exportCsv } from './exportCsv';
import { Overview } from './Overview';

type Phase = { state: 'loading' } | { state: 'error' } | { state: 'ready' };

function when(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/** Answers of one form, newest first, with the labels of the questions and of the chosen options (F-ANS-01, F-ANS-02). */
export function AnswersPage(props: { backend: FormsBackend; formId: string; pageSize?: number }): ReactNode {
  const { backend, formId, pageSize = 25 } = props;
  const [phase, setPhase] = useState<Phase>({ state: 'loading' });
  const [title, setTitle] = useState('');
  const [items, setItems] = useState<AnswerRecord[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState<string>();
  const [confirming, setConfirming] = useState<string>();
  const [exporting, setExporting] = useState(false);
  const [overview, setOverview] = useState<QuestionOverview[]>([]);
  // Changes when a response is deleted, so the overview is made again.
  const [removed, setRemoved] = useState(0);

  const load = useCallback(() => {
    setPhase({ state: 'loading' });
    backend
      .getForm(formId)
      .then(async (form) => {
        const page = await backend.listAnswers(formId, undefined, pageSize);
        setTitle(form.title);
        setItems(page.items);
        setCursor(page.nextCursor);
        setPhase({ state: 'ready' });
      })
      .catch(() => setPhase({ state: 'error' }));
  }, [backend, formId, pageSize]);

  useEffect(load, [load]);

  // The overview counts every response, not only the page on the screen. If it cannot be made, the list is still there.
  const ready = phase.state === 'ready';
  useEffect(() => {
    if (!ready) return;
    let current = true;
    loadOverview(backend, formId)
      .then((lines) => current && setOverview(lines))
      .catch(() => current && setOverview([]));
    return () => {
      current = false;
    };
  }, [backend, formId, removed, ready]);

  const showMore = (): void => {
    if (cursor === null) return;
    setMore(true);
    backend
      .listAnswers(formId, cursor, pageSize)
      .then((page) => {
        setItems((old) => [...old, ...page.items]);
        setCursor(page.nextCursor);
        setFailed(undefined);
      })
      .catch((error: unknown) => setFailed(sentenceFor(error)))
      .finally(() => setMore(false));
  };

  const remove = (id: string): void => {
    backend
      .deleteAnswer(formId, id)
      .then(() => {
        setItems((old) => old.filter((a) => a.id !== id));
        setConfirming(undefined);
        setFailed(undefined);
        setRemoved((n) => n + 1);
      })
      .catch((error: unknown) => setFailed(sentenceFor(error)));
  };

  const exportAll = (): void => {
    setExporting(true);
    exportCsv(backend, formId, title)
      .then(() => setFailed(undefined))
      .catch(() => setFailed('The file could not be made.'))
      .finally(() => setExporting(false));
  };

  if (phase.state === 'loading') return <Skeleton />;
  if (phase.state === 'error') return <LoadError message="Responses could not be loaded." onRetry={load} />;

  return (
    <div className="page">
      <p>
        <a href={hrefFor({ name: 'editor', id: formId })}>Back to the form</a>
      </p>
      <h1>Responses</h1>
      <p className="muted">{title}</p>
      <p>
        <button type="button" disabled={exporting} onClick={exportAll}>
          Export CSV
        </button>
      </p>
      {failed ? (
        <p className="problem" role="alert">
          {failed}
        </p>
      ) : null}
      {items.length === 0 ? null : <Overview lines={overview} />}
      {items.length === 0 ? (
        <p>No responses yet.</p>
      ) : (
        <ol className="answers">
          {items.map((answer) => (
            <li key={answer.id}>
              <p className="muted">
                <time dateTime={answer.submittedAt}>{when(answer.submittedAt)}</time>
              </p>
              <dl>
                {Object.entries(answer.labels ?? {}).flatMap(([name, entry]) => [<dt key={`${name}-q`}>{entry.question}</dt>, <dd key={`${name}-a`} className="lines">{entry.answer}</dd>])}
              </dl>
              {confirming === answer.id ? (
                <Confirm question="Delete this response?" yes="Yes, delete the response" onYes={() => remove(answer.id)} onCancel={() => setConfirming(undefined)} />
              ) : (
                <button type="button" aria-label={`Delete the response from ${when(answer.submittedAt)}`} onClick={() => setConfirming(answer.id)}>
                  Delete
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
      {cursor !== null ? (
        <button type="button" disabled={more} onClick={showMore}>
          Show more
        </button>
      ) : null}
    </div>
  );
}
