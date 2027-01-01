import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  addQuestion,
  copyQuestion,
  countLabel,
  deleteQuestion,
  dependantsOf,
  describeCondition,
  editForm,
  editQuestion,
  findProblems,
  getQuestion,
  MAX_QUESTIONS,
  moveQuestion,
  orderedQuestionIds,
  questionCount,
  type Form,
  type InputType,
  type Problem,
  type QuestionPatch,
  type Result,
} from '@portable-forms/core';
import { BackendError, sentenceFor, type FormsBackend } from '../backend';
import { Confirm, LoadError, Skeleton } from '../components';
import { KINDS } from '../editor/kinds';
import { QuestionPanel } from '../editor/QuestionPanel';
import { Row } from '../editor/Row';
import { TextInput } from '../editor/TextInput';
import { useEditor } from '../editor/useEditor';
import { useLoader } from '../hooks/useLoader';
import { fillLink, go, hrefFor } from '../route';

/** Loads the form, then hands it to the editor. Reload (after a conflict) loads it again. */
export function Editor(props: { backend: FormsBackend; formId: string }): ReactNode {
  const { backend, formId } = props;
  const { loaded, reload } = useLoader(() => backend.getForm(formId), [backend, formId]);
  if (loaded.state === 'loading') return <Skeleton />;
  if (loaded.state === 'error') {
    return <LoadError message="This form could not be opened." detail={sentenceFor(loaded.error)} onRetry={reload} />;
  }
  return <EditorOpen key={`${loaded.value.id}:${loaded.value.revision}`} backend={backend} initial={loaded.value} onReload={reload} />;
}

function plural(n: number): string {
  return `${n} ${n === 1 ? 'question depends' : 'questions depend'}`;
}

function impact(count: number, label: string): string {
  return `${plural(count)} on "${label}". Choose a new condition for them or make them always visible.`;
}

/** The level of indent: how many questions lead up to this one through conditions. */
function levelOf(form: Form, id: string): number {
  let level = 0;
  const seen = new Set<string>([id]);
  let next = getQuestion(form, id)?.condition?.questionId;
  while (next !== undefined && !seen.has(next) && getQuestion(form, next)) {
    level++;
    seen.add(next);
    next = getQuestion(form, next)?.condition?.questionId;
  }
  return level;
}

function EditorOpen(props: { backend: FormsBackend; initial: Form; onReload: () => void }): ReactNode {
  const { backend, initial, onReload } = props;
  const editor = useEditor(initial, (form, revision) => backend.saveForm(form, revision));
  const { form, autosave, commit } = editor;
  const formRef = useRef(form);
  formRef.current = form;

  const [openId, setOpenId] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const [titleError, setTitleError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [publishErrors, setPublishErrors] = useState<string[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copied, setCopied] = useState<'yes' | 'failed'>();
  const focusPanel = useRef(false);
  const focusRow = useRef<string | undefined>(undefined);
  const focusMove = useRef<{ id: string; by: -1 | 1 } | undefined>(undefined);
  const addButton = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const linkField = useRef<HTMLInputElement>(null);

  const order = orderedQuestionIds(form);
  const problems = useMemo(() => findProblems(form), [form]);
  const open = openId !== undefined ? getQuestion(form, openId) : undefined;
  const count = questionCount(form);
  const atLimit = count >= MAX_QUESTIONS;
  const conflict = autosave.state.conflict;

  // Focus: into the panel when a question opens, back to its row after Back, and to the moved row after a move.
  useEffect(() => {
    if (open && focusPanel.current) {
      focusPanel.current = false;
      document.getElementById('question-label')?.focus();
    }
  }, [open]);
  useEffect(() => {
    if (!open && focusRow.current) {
      const id = focusRow.current;
      focusRow.current = undefined;
      document.querySelector<HTMLElement>(`[data-row="${id}"] button.row-open`)?.focus();
    }
  }, [open]);
  useEffect(() => {
    const moved = focusMove.current;
    if (!moved) return;
    focusMove.current = undefined;
    const buttons = [...document.querySelectorAll<HTMLButtonElement>(`[data-row="${moved.id}"] .row-move button`)];
    const wanted = buttons[moved.by === -1 ? 0 : 1];
    const target = wanted && !wanted.disabled ? wanted : buttons.find((b) => !b.disabled);
    target?.focus();
  });

  /** Runs a command of the core. A refusal shows as a sentence, and the form stays as it was. */
  const run = useCallback(
    (result: Result<Form>, key?: string): Form | undefined => {
      if (!result.ok) {
        setProblem(result.problems[0]?.message ?? 'That change is not possible.');
        return undefined;
      }
      setProblem(undefined);
      commit(result.value, key);
      return result.value;
    },
    [commit],
  );

  const openQuestion = useCallback((id: string): void => {
    focusPanel.current = true;
    setOpenId(id);
  }, []);

  const move = useCallback(
    (id: string, by: -1 | 1): void => {
      const current = formRef.current;
      const at = orderedQuestionIds(current).indexOf(id);
      const moved = run(moveQuestion(current, id, at + by));
      if (!moved) return;
      focusMove.current = { id, by };
      const newOrder = orderedQuestionIds(moved);
      const broken = dependantsOf(moved, id).filter((d) => newOrder.indexOf(d) < newOrder.indexOf(id));
      const label = getQuestion(moved, id)?.label ?? '';
      setNotice(broken.length > 0 ? impact(broken.length, label) : undefined);
    },
    [run],
  );

  const add = (type: InputType): void => {
    const added = addQuestion(form, { type });
    if (!added.ok) {
      setProblem(added.problems[0]?.message);
      return;
    }
    setProblem(undefined);
    setNotice(undefined);
    commit(added.value.form);
    setAdding(false);
    openQuestion(added.value.id);
  };

  const patch = (id: string) => (changes: QuestionPatch, key?: string) => void run(editQuestion(form, id, changes), key);

  const remove = (id: string): void => {
    const q = getQuestion(form, id);
    const dependants = dependantsOf(form, id).length;
    if (!run(deleteQuestion(form, id)) || !q) return;
    setNotice(dependants > 0 ? impact(dependants, q.label) : undefined);
    setOpenId(undefined);
    addButton.current?.focus();
  };

  const copy = (id: string): void => {
    const copied = copyQuestion(form, id);
    if (!copied.ok) {
      setProblem(copied.problems[0]?.message);
      return;
    }
    setProblem(undefined);
    commit(copied.value.form);
    openQuestion(copied.value.id);
  };

  const sentences = (error: unknown): string[] => {
    if (error instanceof BackendError && error.problems.length > 0) return error.problems.map((p: Problem) => p.message);
    return [sentenceFor(error)];
  };

  /**
   * Publish and Close need everything saved first, so the server works on what is on the screen.
   * While busy the form is inert, so the form sent and the form on screen stay the same until the response is adopted.
   */
  const change = async (what: 'publish' | 'close'): Promise<void> => {
    setBusy(true);
    setPublishErrors([]);
    try {
      if (!(await autosave.flush())) {
        setPublishErrors(['The changes are not saved yet. Try again when the text says "All changes saved".']);
        return;
      }
      const sent = formRef.current;
      const done = what === 'publish' ? await backend.publishForm(sent.id, autosave.revision()) : await backend.closeForm(sent.id, autosave.revision());
      const local = formRef.current;
      const next: Form = { ...local, status: done.status };
      if (done.publishedVersion !== undefined) next.publishedVersion = done.publishedVersion;
      // The store owns frozenNames. The commands need them here, and Undo must not bring back a name from before Publish.
      if (done.frozenNames !== undefined) next.frozenNames = done.frozenNames;
      editor.adopt(next, what === 'publish');
      autosave.reset(done.revision);
      if (local !== sent) autosave.changed(local);
    } catch (error) {
      setPublishErrors(sentences(error));
    } finally {
      setBusy(false);
    }
  };

  const copyLink = (): void => {
    const link = fillLink(form.id);
    navigator.clipboard.writeText(link).then(
      () => setCopied('yes'),
      () => {
        linkField.current?.select();
        setCopied('failed');
      },
    );
  };

  const removeForm = (): void => {
    backend
      .deleteForm(form.id)
      .then(() => go({ name: 'list' }))
      .catch((error: unknown) => {
        setConfirmDelete(false);
        setPublishErrors(sentences(error));
      });
  };

  const shared = form.status !== 'draft';
  const countText = countLabel(form);

  return (
    <div className="editor">
      <header className="editor-head">
        <h1>Edit form</h1>
        <p>
          <a href={hrefFor({ name: 'list' })}>All forms</a>
        </p>
        <div className="title-row" inert={busy}>
          <label htmlFor="form-title">Form title</label>
          <TextInput
            id="form-title"
            value={form.title}
            maxLength={200}
            invalid={titleError}
            describedBy={titleError ? 'title-error' : undefined}
            onText={(text) => {
              if (text.trim() === '') return setTitleError(true);
              setTitleError(false);
              run(editForm(form, { title: text }), 'title');
            }}
          />
        </div>
        {titleError ? (
          <p className="error" id="title-error">
            Give the form a title.
          </p>
        ) : null}
        <p role="status" className={`save-state ${autosave.state.status}`}>
          {autosave.text}
        </p>
        {conflict ? (
          <p>
            <button type="button" onClick={onReload}>
              Reload the saved form
            </button>{' '}
            <span className="muted">Your changes on this screen are kept until you reload.</span>
          </p>
        ) : null}
      </header>

      <div className="toolbar" role="group" aria-label="Form actions">
        <button type="button" onClick={editor.undo} disabled={!editor.canUndo || busy}>
          Undo
        </button>
        <button type="button" onClick={editor.redo} disabled={!editor.canRedo || busy}>
          Redo
        </button>
        <button type="button" className="primary" disabled={problems.length > 0 || busy || conflict} aria-describedby={problems.length > 0 ? 'problems' : undefined} onClick={() => void change('publish')}>
          {form.publishedVersion !== undefined ? 'Publish changes' : 'Publish'}
        </button>
        {form.status === 'published' ? (
          <button type="button" disabled={busy || conflict} onClick={() => void change('close')}>
            Close form
          </button>
        ) : null}
        <a className="button" href={hrefFor({ name: 'answers', id: form.id })}>
          Answers
        </a>
        <button type="button" className="danger" ref={deleteButton} onClick={() => setConfirmDelete(true)}>
          Delete form
        </button>
      </div>

      {confirmDelete ? (
        <Confirm
          question="Delete this form with its versions and answers?"
          yes="Yes, delete the form"
          onYes={removeForm}
          onCancel={() => {
            setConfirmDelete(false);
            deleteButton.current?.focus();
          }}
        />
      ) : null}

      {problems.length > 0 ? (
        <section id="problems" className="problem" aria-label="Problems to fix">
          <p>Publish waits until these are fixed:</p>
          <ul>
            {problems.map((p) => (
              <li key={`${p.path}:${p.rule}`}>
                {p.message}{' '}
                <button type="button" aria-label={`Go to question "${getQuestion(form, p.path)?.label ?? ''}"`} onClick={() => openQuestion(p.path)}>
                  Go to question
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {notice ? (
        <p className="notice" role="status">
          {notice}
        </p>
      ) : null}
      {publishErrors.length > 0 ? (
        <div className="problem" role="alert">
          {publishErrors.map((m) => (
            <p key={m}>{m}</p>
          ))}
        </div>
      ) : null}
      {problem ? (
        <p className="error" role="alert">
          {problem}
        </p>
      ) : null}

      {shared ? (
        <section className="share" aria-label="Share">
          {form.status === 'closed' ? (
            <p>This form takes no more answers.</p>
          ) : (
            <p>This form is published. Changes reach the link after you press Publish changes.</p>
          )}
          <label htmlFor="share-link">Link to fill this form</label>
          <div className="share-row">
            <input id="share-link" ref={linkField} readOnly value={fillLink(form.id)} onFocus={(e) => e.currentTarget.select()} />
            <button type="button" onClick={copyLink}>
              Copy link
            </button>
          </div>
          {copied === 'yes' ? <p role="status">Link copied</p> : null}
          {copied === 'failed' ? <p role="status">The link is selected. Copy it with your keyboard.</p> : null}
          {backend.mode === 'device' ? <p className="muted">The link works in this browser only, because the answers stay on this device.</p> : null}
        </section>
      ) : null}

      <div className="workspace" inert={busy}>
        <section className="list-side" aria-label="Questions">
          <div className="list-head">
            <h2>Questions</h2>
            {countText ? <p className="count">{countText}</p> : null}
          </div>
          {order.length === 0 ? <p>This form has no questions. Add the first one.</p> : null}
          <ol className="questions">
            {order.map((id, index) => {
              const q = getQuestion(form, id);
              if (!q) return null;
              const line = q.condition ? describeCondition(form, q) : undefined;
              const tie = q.condition ? (line ? { text: line, broken: false } : { text: 'The condition of this question needs a new setting.', broken: true }) : undefined;
              return <Row key={id} question={q} number={index + 1} level={levelOf(form, id)} tie={tie} open={openId === id} first={index === 0} last={index === order.length - 1} onOpen={openQuestion} onMove={move} />;
            })}
          </ol>
          <div className="add">
            <button type="button" className="primary" ref={addButton} disabled={atLimit} aria-expanded={adding} onClick={() => setAdding((v) => !v)}>
              Add question
            </button>
            {atLimit ? <p className="muted">A form has at most {MAX_QUESTIONS} questions.</p> : null}
            {adding && !atLimit ? (
              <div role="group" aria-label="Kinds of question" className="kinds">
                {KINDS.map((k) => (
                  <button type="button" key={k.type} onClick={() => add(k.type)}>
                    {k.name}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </section>
        {open ? (
          <QuestionPanel
            key={open.id}
            form={form}
            question={open}
            order={order}
            onPatch={patch(open.id)}
            onCopy={() => copy(open.id)}
            onDelete={() => remove(open.id)}
            onBack={() => {
              focusRow.current = open.id;
              setOpenId(undefined);
            }}
            onProblem={setProblem}
          />
        ) : null}
      </div>
    </div>
  );
}
