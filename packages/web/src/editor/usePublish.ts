import { useState, type MutableRefObject } from 'react';
import type { Form, Problem } from '@portable-forms/core';
import { BackendError, sentenceFor, type FormsBackend } from '../backend';
import type { EditorState } from './useEditor';

/** The sentences of a failed call: the problems the server named, or one sentence for the failure. */
export function sentences(error: unknown): string[] {
  if (error instanceof BackendError && error.problems.length > 0) return error.problems.map((p: Problem) => p.message);
  return [sentenceFor(error)];
}

export interface Publishing {
  busy: boolean;
  errors: string[];
  setErrors: (errors: string[]) => void;
  change: (what: 'publish' | 'close') => Promise<void>;
}

/**
 * Publish and Close need everything saved first, so the server works on what is on the screen.
 * While busy the form is inert, so the form sent and the form on screen stay the same until the response is adopted.
 */
export function usePublish(backend: FormsBackend, editor: EditorState, formRef: MutableRefObject<Form>): Publishing {
  const { autosave } = editor;
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const change = async (what: 'publish' | 'close'): Promise<void> => {
    setBusy(true);
    setErrors([]);
    try {
      if (!(await autosave.flush())) {
        setErrors(['The changes are not saved yet. Try again when the text says "All changes saved".']);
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
      setErrors(sentences(error));
    } finally {
      setBusy(false);
    }
  };

  return { busy, errors, setErrors, change };
}
