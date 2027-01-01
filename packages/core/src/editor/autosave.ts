/** The state machine behind "All changes saved" (F-QST-08). Pure: the caller sets timers and does the saving. */

export type AutosaveStatus = 'saved' | 'saving' | 'unsaved' | 'error';

export interface AutosaveState {
  status: AutosaveStatus;
  /** The revision the server holds, sent as If-Match. */
  revision: number;
  /** A change was made while a save was running. */
  dirty: boolean;
  /** Another save came first. Saving stops until the form is reloaded. */
  conflict: boolean;
  failures: number;
}

export type AutosaveEvent =
  | { type: 'edit' }
  | { type: 'saveStart' }
  | { type: 'saved'; revision: number }
  | { type: 'failed' }
  | { type: 'conflict' }
  | { type: 'reloaded'; revision: number };

/** Wait this long after the last change before saving. */
export const AUTOSAVE_DELAY_MS = 800;
const MAX_RETRY_MS = 30000;

export function initialAutosave(revision: number): AutosaveState {
  return { status: 'saved', revision, dirty: false, conflict: false, failures: 0 };
}

export function autosaveReducer(state: AutosaveState, event: AutosaveEvent): AutosaveState {
  switch (event.type) {
    case 'edit':
      if (state.status === 'saved') return { ...state, status: 'unsaved' };
      if (state.status === 'saving') return state.dirty ? state : { ...state, dirty: true };
      return state;
    case 'saveStart':
      return shouldSave(state) ? { ...state, status: 'saving', dirty: false } : state;
    case 'saved':
      if (state.status !== 'saving') return state;
      return { ...state, status: state.dirty ? 'unsaved' : 'saved', dirty: false, revision: event.revision, failures: 0 };
    case 'failed':
      if (state.status !== 'saving') return state;
      return { ...state, status: 'error', dirty: false, failures: state.failures + 1 };
    case 'conflict':
      return { ...state, status: 'error', conflict: true };
    case 'reloaded':
      return initialAutosave(event.revision);
  }
}

/** True when a save should be started now (after the delay, or after the retry delay). */
export function shouldSave(state: AutosaveState): boolean {
  return state.status === 'unsaved' || (state.status === 'error' && !state.conflict);
}

export function retryDelayMs(state: AutosaveState): number {
  return Math.min(MAX_RETRY_MS, 1000 * 2 ** Math.max(0, state.failures - 1));
}

export function statusText(state: AutosaveState): string {
  if (state.conflict) return 'This form changed elsewhere. Reload to see it.';
  switch (state.status) {
    case 'saved':
      return 'All changes saved';
    case 'saving':
      return 'Saving...';
    case 'unsaved':
      return 'Unsaved changes';
    case 'error':
      return 'Not saved. Trying again.';
  }
}
