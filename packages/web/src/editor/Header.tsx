import { useState, type ReactNode } from 'react';
import { editForm, type Form, type Result } from '@portable-forms/core';
import { hrefFor } from '../route';
import { TextInput } from './TextInput';
import type { Autosave } from '../hooks/useAutosave';

export interface HeaderProps {
  form: Form;
  autosave: Autosave;
  busy: boolean;
  onEdit: (result: Result<Form>, key: string) => void;
  onReload: () => void;
}

/** The title, the save state and, after a conflict, the way to reload. */
export function Header(props: HeaderProps): ReactNode {
  const { form, autosave, busy } = props;
  const [titleError, setTitleError] = useState(false);
  return (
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
            props.onEdit(editForm(form, { title: text }), 'title');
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
      {autosave.state.conflict ? (
        <p>
          <button type="button" onClick={props.onReload}>
            Reload the saved form
          </button>{' '}
          <span className="muted">Your changes on this screen are kept until you reload.</span>
        </p>
      ) : null}
    </header>
  );
}
