import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { getContainer, getQuestion, jsonSchemaFor, orderedQuestionIds, type Answers, type Form, type Version } from '@portable-forms/core';
import { check } from './check';
import { Field } from './Field';
import { Info } from './Info';
import { MistakeLine } from './MistakeLine';
import { ReviewPage } from './ReviewPage';
import { StageList } from './Stages';
import { useWizard, type Progress } from './useWizard';
import { AnswerStore, questionOf } from './store';
import { idsToNames, namesToIds } from './values';

export type SubmitResult = { ok: true } | { ok: false; message: string };

export interface FormPageProps {
  /** The JSON of a form, or the copy inside a version. */
  form: Form;
  /** The schema of the version. Made from the form when it is not given. */
  answerSchema?: Version['answerSchema'];
  /** First values by data name. */
  initialValues?: Answers;
  /** Nothing can be sent. The questions still work, so a person can try the conditions. */
  readOnly?: boolean;
  /** The sentence of a read-only page. */
  note?: string;
  /** The language of the browser, for the comma or the dot of a typed number. The default is the language of the browser. */
  locale?: string;
  /** The title is the first heading of a page, and a second level heading inside a screen that has its own. */
  titleAs?: 'h1' | 'h2';
  /** Receives the checked answers by data name. */
  onSubmit?: (answers: Answers) => Promise<SubmitResult> | SubmitResult;
  /** Every value by data name after each change, hidden questions included. */
  onValuesChange?: (values: Answers) => void;
  /** Called on each draw of a field. The render counter test uses it. */
  onFieldRender?: ((id: string) => void) | undefined;
  /** A Wizard only. The open Page and the completed Stages at the start. Read once (D-85). */
  initialProgress?: Progress | undefined;
  /** A Wizard only. Called when the person moves to another Page, with the Page and the completed Stages. It holds no answers. */
  onProgressChange?: ((progress: Progress) => void) | undefined;
  /** A Wizard only. The words on the first Page that say where the answers are kept. */
  keepNote?: string | undefined;
}

/** Goes to a field that needs attention, with its question and its message on the screen. */
const focusFirst = (id: string): void => {
  const field = document.querySelector<HTMLElement>(`[data-question="${id}"]`);
  (field?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? field?.querySelector<HTMLElement>('input, textarea'))?.focus({ preventScroll: true });
  field?.scrollIntoView?.({ block: 'center' });
};

/** The shown questions of the container in reading order, each section with its title above the questions that are shown. A section with none shows nothing. */
function Body(props: { form: Form; containerId: string; shown: readonly string[]; store: AnswerStore; onRender: ((id: string) => void) | undefined; level: 'h2' | 'h3' | 'h4' }): ReactNode {
  const { form, store } = props;
  const shown = new Set(props.shown);
  const Heading = props.level;
  const field = (id: string): ReactNode => {
    const question = getQuestion(form, id);
    if (question) return <Field key={id} question={question} store={store} onRender={props.onRender} />;
    return form.items[id]?.kind === 'info' ? <Info key={id} id={id} store={store} /> : null;
  };
  return (
    <>
      {(getContainer(form, props.containerId)?.children ?? []).map((id) => {
        if (getQuestion(form, id) || form.items[id]?.kind === 'info') return shown.has(id) ? field(id) : null;
        const section = getContainer(form, id);
        const inside = (section?.children ?? []).filter((c) => shown.has(c));
        if (!section || inside.length === 0) return null;
        if (section.title === undefined) return inside.map(field);
        return (
          <section key={id} className="fill-section" aria-label={section.title}>
            <Heading>{section.title}</Heading>
            {inside.map(field)}
          </section>
        );
      })}
    </>
  );
}

/**
 * The form as a respondent sees it (D-28). It knows the JSON of the form and nothing else: no server, no editor, no storage.
 * Each field reads its own value from the answer store, so a key press draws one field (D-17, NF-PERF-01).
 */
export function FormPage(props: FormPageProps): ReactNode {
  const { form, readOnly = false, titleAs: Title = 'h1', onSubmit, onValuesChange, onFieldRender } = props;
  // First values are read once, when the store is made. A new object of the same values must not empty the page.
  const first = useRef(props.initialValues);
  const locale = props.locale ?? (typeof navigator === 'undefined' ? 'en' : navigator.language);
  const store = useMemo(() => new AnswerStore(form, namesToIds(form, first.current ?? {}), locale), [form, locale]);
  const shown = useSyncExternalStore(store.subscribeShown, store.getShown);
  // The page draws again when a mistake appears or goes, so the spoken number follows.
  useSyncExternalStore(store.subscribeErrors, store.getErrorCount);
  const wizard = useWizard(form, shown, { initial: props.initialProgress, onChange: props.onProgressChange, readOnly });
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [attempted, setAttempted] = useState(false);
  const [general, setGeneral] = useState<string[]>([]);
  const [focusRound, setFocusRound] = useState(0);
  const attemptedRef = useRef(false);
  const busy = useRef(false);
  const changeRef = useRef(onValuesChange);
  changeRef.current = onValuesChange;
  const version: Pick<Version, 'form' | 'answerSchema'> = useMemo(() => ({ form, answerSchema: props.answerSchema ?? jsonSchemaFor(form) }), [form, props.answerSchema]);

  useEffect(() => {
    store.onChange = (id) => {
      changeRef.current?.(idsToNames(form, store.snapshot()));
      if (!attemptedRef.current) return;
      // A mistake of the changed question goes when its value is valid. Others stay. Hidden ones go.
      const now = check(store, version);
      const next = new Map(store.errorList());
      const visible = new Set(store.getShown());
      for (const key of [...next.keys()]) if (!visible.has(questionOf(key))) next.delete(key);
      // The mistakes of an address are one for each part, so all the keys of the question are taken again.
      for (const key of [...next.keys()]) if (questionOf(key) === id) next.delete(key);
      for (const [key, mine] of now.errors) if (questionOf(key) === id) next.set(key, mine);
      store.setErrors(next);
    };
    return () => {
      store.onChange = () => undefined;
    };
  }, [store, form, version]);

  useEffect(() => {
    if (focusRound === 0) return;
    const failing = store.errorList().map(([key]) => questionOf(key));
    const id = orderedQuestionIds(form).find((q) => failing.includes(q));
    if (id !== undefined) focusFirst(id);
  }, [focusRound, store, form]);

  const markAttempted = (value: boolean): void => {
    attemptedRef.current = value;
    setAttempted(value);
  };

  /** Goes to the first mistake. A Wizard opens the Page of it first, and the focus then goes to the field (F-MSG-01). */
  const goToFirst = (): void => {
    const failing = new Set(store.errorList().map(([key]) => questionOf(key)));
    const id = orderedQuestionIds(form).find((q) => failing.has(q));
    const there = id === undefined ? undefined : wizard.pages.find((p) => p.questionIds.includes(id));
    // From the Page to check answers the person goes to the Page with the mistake, and Next then comes back (D-76).
    if (wizard.active && there && there.id !== wizard.current?.id) wizard.move(there.id, { focus: false, returning: wizard.current?.review === true });
    setFocusRound((n) => n + 1);
  };

  /** Next checks the open Page only, and shows its mistakes (F-WIZ-01). It goes on when there is none. */
  const goNext = (): void => {
    const { current, next } = wizard;
    if (!current || !next) return;
    markAttempted(true);
    const checked = check(store, version);
    const here = new Set(current.questionIds);
    const errors = new Map([...checked.errors].filter(([key]) => here.has(questionOf(key))));
    store.setErrors(errors);
    setGeneral([]);
    setNotice(undefined);
    if (errors.size > 0) {
      setFocusRound((n) => n + 1);
      return;
    }
    markAttempted(false);
    // After a Change the person goes back to the Page to check answers, and skips the Pages between (D-76).
    const target = wizard.returning && wizard.review ? wizard.review : next;
    const completed = wizard.completes(target);
    wizard.move(target.id, completed === undefined ? {} : { completed });
  };

  /** Back checks nothing and keeps every answer (F-WIZ-01). The mistakes of the Page it leaves are not shown again until Next. */
  const goBack = (): void => {
    const { previous } = wizard;
    if (!previous) return;
    markAttempted(false);
    store.setErrors(new Map());
    setGeneral([]);
    setNotice(undefined);
    wizard.move(previous.id);
  };

  const send = (event: FormEvent): void => {
    event.preventDefault();
    if (busy.current) return;
    if (wizard.active && wizard.next) {
      goNext();
      return;
    }
    if (readOnly) return;
    markAttempted(true);
    const checked = check(store, version);
    store.setErrors(checked.errors);
    setGeneral(checked.general);
    if (checked.errors.size > 0 || checked.general.length > 0) {
      setNotice(undefined);
      goToFirst();
      return;
    }
    busy.current = true;
    setSending(true);
    setNotice(undefined);
    void Promise.resolve(onSubmit?.(checked.values) ?? { ok: true as const })
      .then((result) => {
        if (!result.ok) setNotice(result.message);
      })
      .finally(() => {
        busy.current = false;
        setSending(false);
      });
  };

  // A question with mistakes in several parts is one answer to check.
  const mistakes = new Set(store.errorList().map(([key]) => questionOf(key)));
  const total = mistakes.size + general.length;
  const wizardMode = wizard.active;
  const Heading = Title === 'h1' ? 'h2' : 'h3';
  const declaration = wizardMode && wizard.current !== undefined && getContainer(form, wizard.current.id)?.declaration === true;
  const body = <Body form={form} containerId={wizardMode && wizard.current ? wizard.current.id : form.root} shown={shown} store={store} onRender={onFieldRender} level={wizardMode ? (Title === 'h1' ? 'h3' : 'h4') : Title === 'h1' ? 'h2' : 'h3'} />;
  return (
    <form className={`page fill${wizardMode ? ' wizard' : ''}${attempted ? ' attempted' : ''}`} onSubmit={send} noValidate>
      <Title>{form.title}</Title>
      {form.description && (!wizardMode || wizard.index === 0) ? <p className="lead">{form.description}</p> : null}
      {wizardMode ? <StageList stages={wizard.stages} currentId={wizard.current?.stageId} done={wizard.done} onOpen={wizard.openStage} /> : null}
      {wizardMode ? (
        <>
          <p className="wizard-step">{wizard.step}</p>
          <Heading className="page-title" tabIndex={-1} ref={wizard.titleRef}>
            {wizard.current?.title}
          </Heading>
          {wizard.index === 0 && props.keepNote ? <p className="note keep-note">{props.keepNote}</p> : null}
        </>
      ) : null}
      {/* Each mistake stands under its own field. A screen reader hears how many there are, because it cannot see them all at once. */}
      {attempted && total > 0 ? (
        <p className="sr-only" role="alert">
          {`Please check ${total} ${total === 1 ? 'answer' : 'answers'} before sending.`}
        </p>
      ) : null}
      {general.length > 0 ? (
        <div className="problem">
          {general.map((g) => (
            <p key={g}>{g}</p>
          ))}
        </div>
      ) : null}
      {orderedQuestionIds(form).length === 0 ? <p>This form has no questions.</p> : null}
      {wizardMode && wizard.current?.review ? (
        <ReviewPage pages={wizard.pages} store={store} level={Title === 'h1' ? 'h3' : 'h4'} onChange={(id) => wizard.move(id, { returning: true })} />
      ) : declaration ? (
        <div className="declaration">{body}</div>
      ) : (
        body
      )}
      {notice ? (
        <p className="problem" role="alert">
          {notice}
        </p>
      ) : null}
      <MistakeLine count={attempted ? total : 0} onFirst={goToFirst} />
      {readOnly && !wizardMode ? (
        <p className="muted">{props.note ?? 'This is a preview. Nothing is sent.'}</p>
      ) : (
        <>
          {readOnly && !wizard.next ? <p className="muted">{props.note ?? 'This is a preview. Nothing is sent.'}</p> : null}
          <div className="actions">
            {wizardMode && wizard.previous ? (
              <button type="button" onClick={goBack}>
                Back
              </button>
            ) : null}
            {wizardMode && wizard.next ? (
              <button type="submit" className="primary">
                Next
              </button>
            ) : readOnly ? null : (
              <button type="submit" className="primary" disabled={sending}>
                {sending ? 'Sending...' : 'Send'}
              </button>
            )}
          </div>
        </>
      )}
    </form>
  );
}
