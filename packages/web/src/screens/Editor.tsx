import { useMemo, useRef, useState, type ReactNode } from 'react';
import { editForm, findProblems, orderedQuestionIds, type Form } from '@portable-forms/core';
import { sentenceFor, type FormsBackend } from '../backend';
import { Confirm, LoadError, Skeleton } from '../components';
import { Preview } from '../editor/Preview';
import { Messages } from '../editor/Messages';
import { QuestionList } from '../editor/QuestionList';
import { QuestionPanel } from '../editor/QuestionPanel';
import { SharePanel } from '../editor/SharePanel';
import { TextInput } from '../editor/TextInput';
import { Toolbar } from '../editor/Toolbar';
import { useCommands } from '../editor/useCommands';
import { useEditor } from '../editor/useEditor';
import { sentences, usePublish } from '../editor/usePublish';
import { useLoader } from '../hooks/useLoader';
import { go, hrefFor } from '../route';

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

function EditorOpen(props: { backend: FormsBackend; initial: Form; onReload: () => void }): ReactNode {
  const { backend, initial, onReload } = props;
  const editor = useEditor(initial, (form, revision) => backend.saveForm(form, revision));
  const { form, autosave } = editor;
  const formRef = useRef(form);
  formRef.current = form;

  const [titleError, setTitleError] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const commands = useCommands(editor, formRef, addButton);
  const publishing = usePublish(backend, editor, formRef);
  const { open, run } = commands;
  const { busy } = publishing;

  const order = orderedQuestionIds(form);
  const problems = useMemo(() => findProblems(form), [form]);
  const conflict = autosave.state.conflict;

  const removeForm = (): void => {
    backend
      .deleteForm(form.id)
      .then(() => go({ name: 'list' }))
      .catch((error: unknown) => {
        setConfirmDelete(false);
        publishing.setErrors(sentences(error));
      });
  };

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

      <Toolbar
        form={form}
        editor={editor}
        problems={problems}
        busy={busy}
        conflict={conflict}
        deleteButton={deleteButton}
        onPublish={() => void publishing.change('publish')}
        onClose={() => void publishing.change('close')}
        onPreview={() => setPreviewing(true)}
        onDelete={() => setConfirmDelete(true)}
      />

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

      <Messages form={form} problems={problems} notice={commands.notice} publishErrors={publishing.errors} problem={commands.problem} onGoTo={commands.openQuestion} />

      {form.status !== 'draft' ? <SharePanel form={form} device={backend.mode === 'device'} /> : null}

      {previewing ? <Preview form={form} onBack={() => setPreviewing(false)} /> : null}
      <div className="workspace" inert={busy} hidden={previewing}>
        <QuestionList
          form={form}
          order={order}
          openId={commands.openId}
          adding={commands.adding}
          addButton={addButton}
          onToggleAdd={() => commands.setAdding((v) => !v)}
          onAdd={commands.add}
          onOpen={commands.openQuestion}
          onMove={commands.move}
        />
        {open ? (
          <QuestionPanel
            key={open.id}
            form={form}
            question={open}
            order={order}
            onPatch={commands.patch(open.id)}
            onCopy={() => commands.copy(open.id)}
            onDelete={() => commands.remove(open.id)}
            onBack={() => {
              commands.focus.row.current = open.id;
              commands.setOpenId(undefined);
            }}
            onProblem={commands.setProblem}
          />
        ) : null}
      </div>
    </div>
  );
}
