import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { layoutOf, newId, orderedQuestionIds, type Answers } from '@portable-forms/core';
import { BackendError, sentenceFor, type FormsBackend, type PublicForm } from '../backend';
import { Skeleton } from '../components';
import { clearDraft, loadDraft, loadPending, savePending, saveDraft, type PendingSend } from '../fill/draft';
import { canKeep, KEPT_HERE, loadProgress, NOT_KEPT, saveProgress } from '../fill/progress';
import { FormPage, idsToNames, namesToIds, type Progress, type SubmitResult } from '../formpage';
import { useLoader } from '../hooks/useLoader';

const DRAFT_DELAY_MS = 300;

/** What the closing Page says when the designer wrote no words (D-84). */
const CLOSING = 'Your answer was sent.';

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

/** A day in words, in the time of the browser: "3 March 2028". */
function dayOf(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

type Gate = { reason: 'closed' | 'date' | 'limit'; closesAt?: string | undefined };

/** Why a form takes no answer: the person closed it, the date passed or the limit was reached (F-CLS-03). The number of answers is never shown. */
function Closed(props: Gate): ReactNode {
  const day = props.reason === 'date' && props.closesAt ? dayOf(props.closesAt) : '';
  if (props.reason === 'limit') {
    return (
      <div className="page">
        <h1>This form has all the answers it takes.</h1>
      </div>
    );
  }
  if (props.reason === 'date') {
    return (
      <div className="page">
        <h1>{day ? `This form closed on ${day}.` : 'This form has closed.'}</h1>
      </div>
    );
  }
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
  const { value } = loaded;
  if (value.status === 'closed') return <Closed reason={value.closedReason ?? 'closed'} closesAt={value.closesAt} />;
  return <FillForm key={`${value.formId}:${value.version}`} {...props} published={value} />;
}

/** Keeps the typed values between visits, sends the answer with an id that survives a lost connection, and says what happened. */
function FillForm(props: FillProps & { published: PublicForm }): ReactNode {
  const { backend, published, onFieldRender } = props;
  const storage = props.storage ?? window.localStorage;
  const { form, version, formId } = published;
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(false);
  const [gate, setGate] = useState<Gate>();
  const pending = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sentId = useRef<PendingSend | undefined>(loadPending(storage, formId, version));
  // What was kept is read when the page opens and again after "Send another answer".
  const initial = useMemo(() => idsToNames(form, loadDraft(storage, formId, version, new Set(orderedQuestionIds(form)))), [form, storage, formId, version, round]);

  // A Wizard keeps the open Page and the completed Stages in the same place as the typed values (D-85).
  const wizard = layoutOf(form) === 'wizard';
  const progress = useMemo(() => (wizard ? loadProgress(storage, formId, version, form) : undefined), [wizard, form, storage, formId, version, round]);
  const keepNote = useMemo(() => (wizard ? (canKeep(storage) ? KEPT_HERE : NOT_KEPT) : undefined), [wizard, storage, round]);
  const keepProgress = (next: Progress): void => saveProgress(storage, formId, version, next);

  useEffect(() => () => clearTimeout(pending.current), []);

  const keep = (values: Answers): void => {
    clearTimeout(pending.current);
    pending.current = setTimeout(() => saveDraft(storage, formId, version, namesToIds(form, values)), DRAFT_DELAY_MS);
  };

  const send = async (values: Answers): Promise<SubmitResult> => {
    const key = JSON.stringify(values);
    // The same values keep the same answer id, so a repeat after a lost connection stores one answer (F-FIL-04).
    if (sentId.current?.key !== key) sentId.current = { id: newId(), key };
    // Kept with the draft, so a reload after a send that was not acknowledged does not store a second answer.
    savePending(storage, formId, version, sentId.current);
    try {
      await backend.sendAnswer(formId, { id: sentId.current.id, version, values });
      clearTimeout(pending.current);
      clearDraft(storage, formId, version);
      setDone(true);
      return { ok: true };
    } catch (error) {
      if (error instanceof BackendError && error.code === 'E_LIMIT') setGate({ reason: 'limit' });
      else if (error instanceof BackendError && error.code === 'E_FORM_CLOSED') {
        const now = await backend.getPublicForm(formId).catch(() => undefined);
        setGate({ reason: now?.closedReason ?? 'closed', closesAt: now?.closesAt });
      } else if (error instanceof BackendError && (error.code === 'E_NETWORK' || error.code === 'E_INTERNAL' || error.code === 'E_RATE_LIMITED')) {
        return { ok: false, message: `Your answer was not sent. ${sentenceFor(error)} What you typed is kept. Press Send to try again.` };
      }
      return { ok: false, message: `Your answer was not sent. ${sentenceFor(error)} What you typed is kept.` };
    }
  };

  if (gate) return <Closed {...gate} />;
  if (done) {
    return (
      <div className="page">
        <h1>Thank you</h1>
        <p className="closing">{form.closing ?? CLOSING}</p>
        <button
          type="button"
          onClick={() => {
            sentId.current = undefined;
            setDone(false);
            setRound((n) => n + 1);
          }}
        >
          Send another answer
        </button>
      </div>
    );
  }
  return (
    <>
      {published.closesAt ? <p className="note fill-note">{`This form closes on ${dayOf(published.closesAt)}.`}</p> : null}
      <FormPage key={round} form={form} answerSchema={published.answerSchema} initialValues={initial} initialProgress={progress} onProgressChange={wizard ? keepProgress : undefined} keepNote={keepNote} onSubmit={send} onValuesChange={keep} onFieldRender={onFieldRender} />
    </>
  );
}
