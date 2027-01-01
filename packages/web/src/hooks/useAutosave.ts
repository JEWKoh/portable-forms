import { useCallback, useEffect, useRef, useState } from 'react';
import { AUTOSAVE_DELAY_MS, autosaveReducer, initialAutosave, retryDelayMs, shouldSave, statusText, type AutosaveEvent, type AutosaveState, type Form } from '@portable-forms/core';
import { BackendError } from '../backend/types';

export interface AutosaveOptions {
  initialRevision: number;
  /** Saves the form if the server still has `revision`. Gives the saved form. */
  save: (form: Form, revision: number) => Promise<Form>;
  delayMs?: number;
}

export interface Autosave {
  state: AutosaveState;
  /** "All changes saved", "Saving...", and the others of UIUX.md. */
  text: string;
  /** Call after every edit with the form as it now is. */
  changed: (form: Form) => void;
  /** Saves now. Gives true when everything is saved. */
  flush: () => Promise<boolean>;
  /** The form was loaded again: start from this revision with nothing unsaved. */
  reset: (revision: number) => void;
  /** The revision the server holds now, read at the moment of the call. */
  revision: () => number;
}

/**
 * Wires the autosave state machine of the core to timers and to the save call (F-QST-08).
 * After a change it waits `delayMs`, then saves. A failed save is retried after a growing wait.
 * A conflict stops saving until `reset`. A change made during a save is saved next.
 */
export function useAutosave({ initialRevision, save, delayMs = AUTOSAVE_DELAY_MS }: AutosaveOptions): Autosave {
  const stateRef = useRef<AutosaveState>(initialAutosave(initialRevision));
  const [state, setState] = useState<AutosaveState>(stateRef.current);
  const latest = useRef<Form | undefined>(undefined);
  const running = useRef<Promise<void> | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const saveRef = useRef(save);
  saveRef.current = save;
  const [tick, setTick] = useState(0);

  const dispatch = useCallback((event: AutosaveEvent): void => {
    stateRef.current = autosaveReducer(stateRef.current, event);
    setState(stateRef.current);
  }, []);

  const run = useCallback((): Promise<void> => {
    if (running.current) return running.current;
    const form = latest.current;
    if (!form || !shouldSave(stateRef.current)) return Promise.resolve();
    const revision = stateRef.current.revision;
    dispatch({ type: 'saveStart' });
    const job = saveRef.current(form, revision).then(
      (saved) => dispatch({ type: 'saved', revision: saved.revision }),
      (error: unknown) => dispatch(error instanceof BackendError && error.code === 'E_CONFLICT' ? { type: 'conflict' } : { type: 'failed' }),
    );
    const tracked = job.finally(() => {
      running.current = undefined;
    });
    running.current = tracked;
    return tracked;
  }, [dispatch]);

  // Timers: after a change, and after a failure.
  useEffect(() => {
    clearTimeout(timer.current);
    const { status, conflict } = stateRef.current;
    if (status === 'unsaved') timer.current = setTimeout(() => void run(), delayMs);
    else if (status === 'error' && !conflict) timer.current = setTimeout(() => void run(), retryDelayMs(stateRef.current));
    return () => clearTimeout(timer.current);
  }, [state.status, state.failures, state.conflict, tick, delayMs, run]);

  const changed = useCallback(
    (form: Form): void => {
      latest.current = form;
      dispatch({ type: 'edit' });
      setTick((n) => n + 1);
    },
    [dispatch],
  );

  const flush = useCallback(async (): Promise<boolean> => {
    for (;;) {
      clearTimeout(timer.current);
      if (stateRef.current.conflict) return false;
      if (running.current) {
        await running.current;
        continue;
      }
      if (shouldSave(stateRef.current)) {
        await run();
        if (stateRef.current.status === 'error') return false;
        continue;
      }
      return stateRef.current.status === 'saved';
    }
  }, [run]);

  const reset = useCallback(
    (revision: number): void => {
      clearTimeout(timer.current);
      dispatch({ type: 'reloaded', revision });
    },
    [dispatch],
  );

  const revision = useCallback((): number => stateRef.current.revision, []);

  return { state, text: statusText(state), changed, flush, reset, revision };
}
