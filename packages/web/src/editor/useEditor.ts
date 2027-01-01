import { useCallback, useEffect, useRef, useState } from 'react';
import { History, type Form } from '@portable-forms/core';
import { useAutosave, type Autosave } from '../hooks/useAutosave';

/** A run of typing in one field is one step of Undo. The run ends after this pause or at another kind of change. */
const RUN_MS = 1000;

export interface EditorState {
  form: Form;
  autosave: Autosave;
  /** Makes `next` the form. `key` names a field, so typing in it forms one step of Undo. */
  commit: (next: Form, key?: string) => void;
  /** Takes a form from outside, for example the result of Publish, without a step of Undo. `resetHistory` drops the steps of Undo, because they hold names from before the form changed outside. */
  adopt: (next: Form, resetHistory?: boolean) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

/** The form being edited, its Undo history (from the core) and its autosave. */
export function useEditor(initial: Form, save: (form: Form, revision: number) => Promise<Form>): EditorState {
  const [form, setForm] = useState(initial);
  const formRef = useRef(initial);
  const history = useRef(new History());
  const [, bump] = useState(0);
  const run = useRef<{ key: string; before: Form } | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const autosave = useAutosave({ initialRevision: initial.revision, save });
  const { changed } = autosave;

  const endRun = useCallback((): void => {
    clearTimeout(timer.current);
    const current = run.current;
    run.current = undefined;
    if (current) history.current.record(current.before, formRef.current);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  const set = useCallback(
    (next: Form): void => {
      formRef.current = next;
      setForm(next);
      changed(next);
      bump((n) => n + 1);
    },
    [changed],
  );

  const commit = useCallback(
    (next: Form, key?: string): void => {
      const before = formRef.current;
      if (key === undefined) {
        endRun();
        history.current.record(before, next);
      } else {
        if (run.current?.key !== key) {
          endRun();
          run.current = { key, before };
        }
        clearTimeout(timer.current);
        timer.current = setTimeout(() => {
          endRun();
          bump((n) => n + 1);
        }, RUN_MS);
      }
      set(next);
    },
    [endRun, set],
  );

  const adopt = useCallback((next: Form, resetHistory = false): void => {
    if (resetHistory) {
      clearTimeout(timer.current);
      run.current = undefined;
      history.current = new History();
    }
    formRef.current = next;
    setForm(next);
  }, []);

  const undo = useCallback((): void => {
    endRun();
    const previous = history.current.undo(formRef.current);
    if (previous) set(previous);
  }, [endRun, set]);

  const redo = useCallback((): void => {
    endRun();
    const next = history.current.redo(formRef.current);
    if (next) set(next);
  }, [endRun, set]);

  return { form, autosave, commit, adopt, undo, redo, canUndo: history.current.canUndo || run.current !== undefined, canRedo: history.current.canRedo };
}
