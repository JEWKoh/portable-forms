import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { sentenceFor, type FormsBackend, type HistorySummary } from '../backend';
import { LoadError, Skeleton } from '../components';
import { hrefFor } from '../route';

const KEPT = 'All published versions and the last 50 other entries are kept.';

/** A time in the time of the browser. */
export function when(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : date.toLocaleString();
}

/** The words of an entry as the core wrote them, in one line that starts with a capital letter. */
function wordsOf(entry: HistorySummary): string {
  const words = entry.summary.length > 0 ? entry.summary.join(', ') : 'No changes';
  return `${words.charAt(0).toUpperCase()}${words.slice(1)}`;
}

/** The kept states of a form, newest first, with the words of each (F-HIS-04). */
export function HistoryPage(props: { backend: FormsBackend; formId: string; pageSize?: number }): ReactNode {
  const { backend, formId, pageSize = 25 } = props;
  const [phase, setPhase] = useState<'loading' | 'error' | 'ready'>('loading');
  const [items, setItems] = useState<HistorySummary[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [failed, setFailed] = useState<string>();

  const load = useCallback(() => {
    setPhase('loading');
    backend.listHistory(formId, undefined, pageSize).then(
      (page) => {
        setItems(page.items);
        setCursor(page.nextCursor);
        setPhase('ready');
      },
      () => setPhase('error'),
    );
  }, [backend, formId, pageSize]);

  useEffect(load, [load]);

  const showMore = (): void => {
    if (cursor === null) return;
    setMore(true);
    backend
      .listHistory(formId, cursor, pageSize)
      .then((page) => {
        setItems((old) => [...old, ...page.items]);
        setCursor(page.nextCursor);
        setFailed(undefined);
      })
      .catch((error: unknown) => setFailed(sentenceFor(error)))
      .finally(() => setMore(false));
  };

  if (phase === 'loading') return <Skeleton />;
  if (phase === 'error') return <LoadError message="The history could not be loaded." onRetry={load} />;

  return (
    <div className="page">
      <p>
        <a href={hrefFor({ name: 'editor', id: formId })}>Back to the form</a>
      </p>
      <h1>History</h1>
      <p className="muted">{KEPT}</p>
      {failed ? (
        <p className="problem" role="alert">
          {failed}
        </p>
      ) : null}
      {items.length === 0 ? (
        <p>No changes are kept yet.</p>
      ) : (
        <ol className="history">
          {items.map((entry) => (
            <li key={entry.id}>
              <p className="muted">
                <time dateTime={entry.at}>{when(entry.at)}</time>
                {entry.kind === 'publish' && entry.version !== undefined ? <span className="badge published">Version {entry.version}</span> : null}
              </p>
              <p>{wordsOf(entry)}</p>
              <a className="button" href={hrefFor({ name: 'historyEntry', id: formId, entryId: entry.id })} aria-label={`Open the state of ${when(entry.at)}`}>
                Open
              </a>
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
