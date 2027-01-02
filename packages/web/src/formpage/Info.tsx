import { useSyncExternalStore, type ReactNode } from 'react';
import type { AnswerStore } from './store';

/** A text without a mark never changes, so it listens to nothing. */
const quiet = (): (() => void) => () => undefined;

/**
 * An information text (D-84). It is a paragraph of plain text. The answer of an earlier question inside it is a string that React
 * writes as text, so an answer with markup in it makes no element. It draws again only when its own words change.
 */
export function Info(props: { id: string; store: AnswerStore }): ReactNode {
  const { id, store } = props;
  const listens = store.infoHasMarks(id);
  const words = useSyncExternalStore(listens ? store.subscribeAny : quiet, () => store.infoText(id));
  if (words.trim() === '') return null;
  return <p className="info-text">{words}</p>;
}
