import { describe, expect, it } from 'vitest';
import { AUTOSAVE_DELAY_MS, autosaveReducer, initialAutosave, retryDelayMs, shouldSave, statusText, type AutosaveState } from './autosave.js';

function run(events: Parameters<typeof autosaveReducer>[1][], from: AutosaveState = initialAutosave(1)): AutosaveState {
  return events.reduce(autosaveReducer, from);
}

describe('autosave state machine (F-QST-08)', () => {
  it('goes saved, unsaved, saving, saved with the texts of the scenarios', () => {
    let s = initialAutosave(1);
    expect(s.status).toBe('saved');
    expect(statusText(s)).toBe('All changes saved');
    s = run([{ type: 'edit' }], s);
    expect(s.status).toBe('unsaved');
    expect(statusText(s)).toBe('Unsaved changes');
    expect(shouldSave(s)).toBe(true);
    s = run([{ type: 'saveStart' }], s);
    expect(s.status).toBe('saving');
    expect(statusText(s)).toBe('Saving...');
    expect(shouldSave(s)).toBe(false);
    s = run([{ type: 'saved', revision: 2 }], s);
    expect(s).toMatchObject({ status: 'saved', revision: 2 });
  });

  it('an edit while saving means another save follows', () => {
    const s = run([{ type: 'edit' }, { type: 'saveStart' }, { type: 'edit' }, { type: 'saved', revision: 2 }]);
    expect(s.status).toBe('unsaved');
    expect(s.revision).toBe(2);
  });

  it('a failure shows the retry text and can be retried with a growing delay', () => {
    let s = run([{ type: 'edit' }, { type: 'saveStart' }, { type: 'failed' }]);
    expect(s.status).toBe('error');
    expect(statusText(s)).toBe('Not saved. Trying again.');
    expect(shouldSave(s)).toBe(true);
    const first = retryDelayMs(s);
    s = run([{ type: 'saveStart' }, { type: 'failed' }], s);
    expect(retryDelayMs(s)).toBeGreaterThan(first);
    s = run([{ type: 'saveStart' }, { type: 'saved', revision: 5 }], s);
    expect(s).toMatchObject({ status: 'saved', failures: 0, revision: 5 });
  });

  it('the retry delay has an upper limit and the edit delay is 800 ms', () => {
    const s = { ...initialAutosave(1), status: 'error' as const, failures: 50 };
    expect(retryDelayMs(s)).toBeLessThanOrEqual(30000);
    expect(AUTOSAVE_DELAY_MS).toBe(800);
  });

  it('a revision conflict stops saving and keeps the local copy until a reload', () => {
    let s = run([{ type: 'edit' }, { type: 'saveStart' }, { type: 'conflict' }]);
    expect(s).toMatchObject({ status: 'error', conflict: true });
    expect(statusText(s)).toBe('This form changed elsewhere. Reload to see it.');
    expect(shouldSave(s)).toBe(false);
    s = run([{ type: 'edit' }, { type: 'saveStart' }], s);
    expect(s.conflict).toBe(true);
    expect(s.status).toBe('error');
    s = run([{ type: 'reloaded', revision: 9 }], s);
    expect(s).toEqual(initialAutosave(9));
  });

  it('events that do not fit the state change nothing', () => {
    const s = initialAutosave(1);
    expect(run([{ type: 'saveStart' }], s)).toBe(s);
    expect(run([{ type: 'failed' }], s)).toBe(s);
    expect(statusText(s)).toBe('All changes saved');
  });

  it('edits during an error keep the error until a save works', () => {
    const s = run([{ type: 'edit' }, { type: 'saveStart' }, { type: 'failed' }, { type: 'edit' }]);
    expect(s.status).toBe('error');
    expect(s.failures).toBe(1);
  });
});
