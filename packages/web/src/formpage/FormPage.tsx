import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { getContainer, getQuestion, jsonSchemaFor, orderedQuestionIds, type Answers, type Form, type Version } from '@portable-forms/core';
import { check } from './check';
import { Field } from './Field';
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
}

/** Goes to a field that needs attention, with its question and its message on the screen. */
const focusFirst = (id: string): void => {
  const field = document.querySelector<HTMLElement>(`[data-question="${id}"]`);
  (field?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? field?.querySelector<HTMLElement>('input, textarea'))?.focus({ preventScroll: true });
  field?.scrollIntoView?.({ block: 'center' });
};

/** The shown questions in reading order, each section with its title above the questions that are shown. A section with none shows nothing. */
function Body(props: { form: Form; shown: readonly string[]; store: AnswerStore; onRender: ((id: string) => void) | undefined; level: 'h2' | 'h3' }): ReactNode {
  const { form, store } = props;
  const shown = new Set(props.shown);
  const Heading = props.level;
  const field = (id: string): ReactNode => {
    const question = getQuestion(form, id);
    return question ? <Field key={id} question={question} store={store} onRender={props.onRender} /> : null;
  };
  return (
    <>
      {(getContainer(form, form.root)?.children ?? []).map((id) => {
        if (getQuestion(form, id)) return shown.has(id) ? field(id) : null;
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

  const send = (event: FormEvent): void => {
    event.preventDefault();
    if (readOnly || busy.current) return;
    attemptedRef.current = true;
    setAttempted(true);
    const checked = check(store, version);
    store.setErrors(checked.errors);
    setGeneral(checked.general);
    if (checked.errors.size > 0 || checked.general.length > 0) {
      setNotice(undefined);
      setFocusRound((n) => n + 1);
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
  return (
    <form className="page fill" onSubmit={send} noValidate>
      <Title>{form.title}</Title>
      {form.description ? <p className="lead">{form.description}</p> : null}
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
      <Body form={form} shown={shown} store={store} onRender={onFieldRender} level={Title === 'h1' ? 'h2' : 'h3'} />
      {notice ? (
        <p className="problem" role="alert">
          {notice}
        </p>
      ) : null}
      {readOnly ? (
        <p className="muted">{props.note ?? 'This is a preview. Nothing is sent.'}</p>
      ) : (
        <div className="actions">
          <button type="submit" className="primary" disabled={sending}>
            {sending ? 'Sending...' : 'Send'}
          </button>
        </div>
      )}
    </form>
  );
}
