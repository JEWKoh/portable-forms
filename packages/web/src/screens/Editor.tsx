import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { exportForm, findProblems, orderedQuestionIds, unfinished, type Form } from '@portable-forms/core';
import { sentenceFor, type FormsBackend } from '../backend';
import { Confirm, LoadError, Skeleton } from '../components';
import { Header } from '../editor/Header';
import { Messages } from '../editor/Messages';
import { download, fileNameFor } from '../editor/files';
import { Preview } from '../editor/Preview';
import { Settings } from '../editor/Settings';
import { QuestionList } from '../editor/QuestionList';
import { QuestionPanel } from '../editor/QuestionPanel';
import { SharePanel } from '../editor/SharePanel';
import { Toolbar } from '../editor/Toolbar';
import { useCommands } from '../editor/useCommands';
import { useDrag } from '../editor/useDrag';
import { useEditor } from '../editor/useEditor';
import { useMove } from '../editor/useMove';
import { useNeighbours } from '../editor/useNeighbours';
import { usePhone } from '../editor/usePhone';
import { sentences, usePublish } from '../editor/usePublish';
import { useSections } from '../editor/useSections';
import { useLoader } from '../hooks/useLoader';
import { go } from '../route';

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

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [previewing, setPreviewing] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const sections = useSections();
  const commands = useCommands(editor, formRef, addButton, sections);
  const publishing = usePublish(backend, editor, formRef);
  const move = useMove(form, commands.placeAt, commands.setLive);
  const drag = useDrag({ start: (id) => move.start(id, 'drag'), drop: move.dropOn, cancel: move.cancel });
  const neighbours = useNeighbours(form);
  const phone = usePhone();
  const { open } = commands;
  const { busy } = publishing;

  const order = orderedQuestionIds(form);
  const problems = useMemo(() => findProblems(form), [form]);
  // A question that covers the list on a phone, or a held question that is being placed, leaves the rest out of reach (F-A11Y-01).
  const covered = phone && open !== undefined;
  const placing = move.mode !== undefined;
  // Publish was pressed while these were not filled in. Each is marked until it is.
  const [asked, setAsked] = useState<readonly string[]>([]);
  const missing = useMemo(() => new Map(unfinished(form).filter((p) => asked.includes(p.path)).reverse().map((p) => [p.path, p.message])), [asked, form]);

  // To the first field that needs a text, once the question and its marks are drawn.
  const [goTo, setGoTo] = useState(0);
  useEffect(() => {
    if (goTo > 0) document.querySelector<HTMLElement>('.panel [aria-invalid="true"], .panel #add-option')?.focus();
  }, [goTo]);

  const publish = (): void => {
    const open = unfinished(form);
    setAsked(open.map((p) => p.path));
    const first = open[0];
    if (!first) return void publishing.change('publish');
    if (commands.openId !== first.path) commands.openQuestion(first.path);
    setGoTo((n) => n + 1);
  };

  useEffect(() => {
    const outside = document.querySelectorAll<HTMLElement>('.skip, .site-head');
    outside.forEach((el) => (el.inert = covered || placing));
    return () => outside.forEach((el) => (el.inert = false));
  }, [covered, placing]);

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
      <h1 inert={covered}>Edit form</h1>
      <div className="behind" inert={covered || placing}>
        <Header form={form} autosave={autosave} busy={busy} onEdit={commands.run} onReload={onReload} />
        <Toolbar
          form={form}
          editor={editor}
          problems={problems}
          busy={busy}
          conflict={autosave.state.conflict}
          deleteButton={deleteButton}
          onPublish={publish}
          onClose={() => void publishing.change('close')}
          settingsOpen={settingsOpen}
          onSettings={() => setSettingsOpen((v) => !v)}
          onSave={() => download(fileNameFor(form.title, '.json'), exportForm(form), 'application/json;charset=utf-8')}
          onPreview={() => setPreviewing(true)}
          onDelete={() => setConfirmDelete(true)}
        />
        {confirmDelete ? (
          <Confirm
            question="Delete this form with its versions and responses?"
            yes="Yes, delete the form"
            onYes={removeForm}
            onCancel={() => {
              setConfirmDelete(false);
              deleteButton.current?.focus();
            }}
          />
        ) : null}
        <Messages form={form} problems={problems} notice={commands.notice} publishErrors={publishing.errors} problem={commands.problem} onGoTo={commands.openQuestion} />
        {settingsOpen ? <Settings form={form} onEdit={commands.run} onProblem={commands.setProblem} /> : null}
        {form.status !== 'draft' ? <SharePanel form={form} device={backend.mode === 'device'} /> : null}
      </div>

      {previewing ? <Preview form={form} onBack={() => setPreviewing(false)} /> : null}
      <div className="workspace" inert={busy} hidden={previewing}>
        <QuestionList
          form={form}
          order={order}
          openId={commands.openId}
          mode={move.mode}
          sections={sections}
          neighbours={neighbours}
          missing={missing}
          adding={commands.adding}
          addButton={addButton}
          moved={commands.moved === form}
          live={commands.live}
          inert={covered}
          onOpen={commands.openQuestion}
          onMove={commands.move}
          onPick={(id) => move.start(id, 'pick')}
          onDrag={drag}
          onPlace={move.place}
          onRename={commands.rename}
          onDelete={commands.removeSection}
          onToggleAdd={() => commands.setAdding((v) => !v)}
          onAdd={commands.add}
          onAddSection={commands.addNewSection}
          onUndoMove={editor.undo}
          onCancelMove={move.cancel}
        />
        {open ? (
          <QuestionPanel
            key={open.id}
            form={form}
            question={open}
            order={order}
            inert={placing}
            missing={missing.has(open.id)}
            onPatch={commands.patch(open.id)}
            onLimits={commands.limits(open.id)}
            onChangeType={editor.commit}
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
