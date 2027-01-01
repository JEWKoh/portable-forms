import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { getQuestion, newId, orderedQuestionIds, type Version } from '@portable-forms/core';
import { BackendError, sentenceFor, type FormsBackend, type PublicForm } from '../backend';
import { Skeleton } from '../components';
import { check } from '../fill/check';
import { clearDraft, loadDraft, loadPending, savePending, saveDraft, type PendingSend } from '../fill/draft';
import { Field } from '../fill/Field';
import { AnswerStore } from '../fill/store';
import { useLoader } from '../hooks/useLoader';

const DRAFT_DELAY_MS = 300;

export interface FillProps {
  backend: FormsBackend;
  formId: string;
  /** Where the typed values are kept between visits. The browser's localStorage. */
  storage?: Storage;
  onFieldRender?: (id: string) => void;
}

function unavailable(error: unknown): ReactNode {
  const code = error instanceof BackendError ? error.code : undefined;
  const reason =
    code === 'E_FORM_NOT_PUBLISHED'
      ? 'This form is not published yet.'
      : code === 'E_NOT_FOUND'
        ? 'The link may be wrong, or the form was deleted.'
        : sentenceFor(error);
  return (
    <div className="page">
      <h1>This form is not available.</h1>
      <p>{reason}</p>
    </div>
  );
}

function Closed(): ReactNode {
  return (
    <div className="page">
      <h1>This form takes no more answers.</h1>
      <p>The person who made it has closed it.</p>
    </div>
  );
}

/** The page a respondent opens from the link (F-FIL-01). */
export function FillPage(props: FillProps): ReactNode {
  const { backend, formId } = props;
  const { loaded } = useLoader(() => backend.getPublicForm(formId), [backend, formId]);
  if (loaded.state === 'loading') return <Skeleton />;
  if (loaded.state === 'error') return unavailable(loaded.error);
  if (loaded.value.status === 'closed') return <Closed />;
  return <FillForm key={`${loaded.value.formId}:${loaded.value.version}`} {...props} published={loaded.value} />;
}

function FillForm(props: FillProps & { published: PublicForm }): ReactNode {
  const { backend, published, onFieldRender } = props;
  const storage = props.storage ?? window.localStorage;
  const { form, version, formId } = published;
  const store = useMemo(() => {
    const ids = new Set(orderedQuestionIds(form));
    return new AnswerStore(form, loadDraft(storage, formId, version, ids));
  }, [form, storage, formId, version]);
  const shown = useSyncExternalStore(store.subscribeShown, store.getShown);
  // The page draws again when a mistake appears or goes, so the summary follows.
  useSyncExternalStore(store.subscribeErrors, store.getErrorCount);
  const [phase, setPhase] = useState<'editing' | 'sending' | 'done'>('editing');
  const [notice, setNotice] = useState<string>();
  const [closed, setClosed] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [general, setGeneral] = useState<string[]>([]);
  const [focusRound, setFocusRound] = useState(0);
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const attemptedRef = useRef(false);
  const sentId = useRef<PendingSend | undefined>(loadPending(storage, formId, version));
  const busy = useRef(false);
  const versionDoc: Pick<Version, 'form' | 'answerSchema'> = useMemo(() => ({ form, answerSchema: published.answerSchema }), [form, published.answerSchema]);

  // Kept values: saved a little after the last change, and cleared after sending.
  useEffect(() => {
    store.onChange = (id) => {
      clearTimeout(pending.current);
      pending.current = setTimeout(() => saveDraft(storage, formId, version, store.snapshot()), DRAFT_DELAY_MS);
      if (attemptedRef.current) {
        // A mistake of the changed question goes when its value is valid. Others stay. Hidden ones go.
        const now = check(store, versionDoc);
        const next = new Map(store.errorList());
        const visible = new Set(store.getShown());
        for (const key of [...next.keys()]) if (!visible.has(key)) next.delete(key);
        const mine = now.errors.get(id);
        if (mine === undefined) next.delete(id);
        else next.set(id, mine);
        store.setErrors(next);
      }
    };
    return () => {
      store.onChange = () => undefined;
      clearTimeout(pending.current);
    };
  }, [store, storage, formId, version, versionDoc]);

  useEffect(() => {
    if (focusRound === 0) return;
    const first = store.errorList().map(([id]) => id);
    const order = orderedQuestionIds(form).filter((id) => first.includes(id));
    const id = order[0];
    if (id !== undefined) document.querySelector<HTMLElement>(`[data-question="${id}"] input, [data-question="${id}"] textarea`)?.focus();
  }, [focusRound, store, form]);

  const send = (event: FormEvent): void => {
    event.preventDefault();
    if (busy.current) return;
    attemptedRef.current = true;
    setAttempted(true);
    const checked = check(store, versionDoc);
    store.setErrors(checked.errors);
    setGeneral(checked.general);
    if (checked.errors.size > 0 || checked.general.length > 0) {
      setNotice(undefined);
      setFocusRound((n) => n + 1);
      return;
    }
    const values = store.answersToSend();
    const key = JSON.stringify(values);
    // The same values keep the same answer id, so a repeat after a lost connection stores one answer (F-FIL-04).
    if (sentId.current?.key !== key) sentId.current = { id: newId(), key };
    // Kept with the draft, so a reload after a send that was not acknowledged does not store a second answer.
    savePending(storage, formId, version, sentId.current);
    busy.current = true;
    setPhase('sending');
    setNotice(undefined);
    backend
      .sendAnswer(formId, { id: sentId.current.id, version, values })
      .then(() => {
        clearTimeout(pending.current);
        clearDraft(storage, formId, version);
        setPhase('done');
      })
      .catch((error: unknown) => {
        setPhase('editing');
        if (error instanceof BackendError && error.code === 'E_FORM_CLOSED') setClosed(true);
        else if (error instanceof BackendError && (error.code === 'E_NETWORK' || error.code === 'E_INTERNAL' || error.code === 'E_RATE_LIMITED')) {
          setNotice(`Your answer was not sent. ${sentenceFor(error)} What you typed is kept. Press Send to try again.`);
        } else setNotice(`Your answer was not sent. ${sentenceFor(error)} What you typed is kept.`);
      })
      .finally(() => {
        busy.current = false;
      });
  };

  const again = (): void => {
    store.clear();
    sentId.current = undefined;
    attemptedRef.current = false;
    setAttempted(false);
    setGeneral([]);
    setPhase('editing');
  };

  if (closed) return <Closed />;
  if (phase === 'done') {
    return (
      <div className="page">
        <h1>Thank you</h1>
        <p>Your answer was sent.</p>
        <button type="button" onClick={again}>
          Send another answer
        </button>
      </div>
    );
  }

  const mistakes = store.errorList();
  const labelOf = (id: string): string => getQuestion(form, id)?.label ?? '';

  return (
    <form className="page fill" onSubmit={send} noValidate>
      <h1>{form.title}</h1>
      {form.description ? <p className="lead">{form.description}</p> : null}
      {attempted && (mistakes.length > 0 || general.length > 0) ? (
        <div className="summary problem" role="alert">
          <p>{`Please check ${mistakes.length + general.length} ${mistakes.length + general.length === 1 ? 'answer' : 'answers'} before sending.`}</p>
          <ul>
            {mistakes.map(([id]) => (
              <li key={id}>
                <button
                  type="button"
                  className="link"
                  onClick={() => document.querySelector<HTMLElement>(`[data-question="${id}"] input, [data-question="${id}"] textarea`)?.focus()}
                >
                  {labelOf(id)}
                </button>
              </li>
            ))}
            {general.map((g) => (
              <li key={g}>{g}</li>
            ))}
          </ul>
        </div>
      ) : null}
      {orderedQuestionIds(form).length === 0 ? <p>This form has no questions.</p> : null}
      {shown.map((id) => {
        const question = getQuestion(form, id);
        return question ? <Field key={id} question={question} store={store} onRender={onFieldRender} /> : null;
      })}
      {notice ? (
        <p className="problem" role="alert">
          {notice}
        </p>
      ) : null}
      <div className="actions">
        <button type="submit" className="primary" disabled={phase === 'sending'}>
          {phase === 'sending' ? 'Sending...' : 'Send'}
        </button>
      </div>
    </form>
  );
}
