import type { ReactNode, RefObject } from 'react';
import type { Form, Problem } from '@portable-forms/core';
import { hrefFor } from '../route';
import type { EditorState } from './useEditor';

export interface ToolbarProps {
  form: Form;
  editor: EditorState;
  problems: Problem[];
  busy: boolean;
  conflict: boolean;
  deleteButton: RefObject<HTMLButtonElement | null>;
  onPublish: () => void;
  onClose: () => void;
  settingsOpen: boolean;
  onSettings: () => void;
  onSave: () => void;
  onPreview: () => void;
  onDelete: () => void;
}

/** Undo, Redo, Publish, Close, Preview, the settings, Save as file, History, Responses once it was published, and Delete form. */
export function Toolbar(props: ToolbarProps): ReactNode {
  const { form, editor, problems, busy, conflict } = props;
  return (
    <div className="toolbar" role="group" aria-label="Form actions">
      <button type="button" onClick={editor.undo} disabled={!editor.canUndo || busy}>
        Undo
      </button>
      <button type="button" onClick={editor.redo} disabled={!editor.canRedo || busy}>
        Redo
      </button>
      <button type="button" className="primary" disabled={problems.length > 0 || busy || conflict} aria-describedby={problems.length > 0 ? 'problems' : undefined} onClick={props.onPublish}>
        {form.publishedVersion !== undefined ? 'Publish changes' : 'Publish'}
      </button>
      {form.status === 'published' ? (
        <button type="button" disabled={busy || conflict} onClick={props.onClose}>
          Close form
        </button>
      ) : null}
      <button type="button" onClick={props.onPreview}>
        Preview
      </button>
      <button type="button" aria-expanded={props.settingsOpen} onClick={props.onSettings}>
        Closing and limit
      </button>
      <button type="button" onClick={props.onSave}>
        Save as file
      </button>
      <a className="button" href={hrefFor({ name: 'history', id: form.id })}>
        History
      </a>
      {form.publishedVersion !== undefined ? (
        <a className="button" href={hrefFor({ name: 'answers', id: form.id })}>
          Responses
        </a>
      ) : null}
      <button type="button" className="danger" ref={props.deleteButton} onClick={props.onDelete}>
        Delete form
      </button>
    </div>
  );
}
