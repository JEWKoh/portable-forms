import { getContainer, REVIEW_STEP_ID, type Form } from '@portable-forms/core';
import type { Progress } from '../formpage';

const PREFIX = 'pf-wizard';

export function progressKey(formId: string, version: number): string {
  return `${PREFIX}:${formId}:${version}`;
}

/** Reads the progress kept for this form and version. Every id is checked against the form, and what is not there is dropped (D-85). */
export function loadProgress(storage: Storage, formId: string, version: number, form: Form): Progress {
  const empty: Progress = { stages: [] };
  let parsed: unknown;
  try {
    const raw = storage.getItem(progressKey(formId, version));
    if (raw === null) return empty;
    parsed = JSON.parse(raw);
  } catch {
    return empty;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return empty;
  const { page, stages } = parsed as Record<string, unknown>;
  const levelOf = (id: unknown): string | undefined => (typeof id === 'string' ? getContainer(form, id)?.level : undefined);
  const kept = Array.isArray(stages) ? [...new Set(stages.filter((id): id is string => levelOf(id) === 'stage'))] : [];
  // The Page to check answers is no item of the form, so it is named by its own id, and only when the form has one (D-86).
  const known = typeof page === 'string' && (levelOf(page) === 'page' || (page === REVIEW_STEP_ID && form.review !== false));
  return typeof page === 'string' && known ? { page, stages: kept } : { stages: kept };
}

/** Keeps the progress. A full or blocked storage is not an error for the person: the Wizard still works. */
export function saveProgress(storage: Storage, formId: string, version: number, progress: Progress): void {
  try {
    storage.setItem(progressKey(formId, version), JSON.stringify(progress.page === undefined ? { stages: progress.stages } : { page: progress.page, stages: progress.stages }));
  } catch {
    // Storage is full or blocked. The person goes on, and the page has said that nothing is kept.
  }
}

export function clearProgress(storage: Storage, formId: string, version: number): void {
  try {
    storage.removeItem(progressKey(formId, version));
  } catch {
    // Nothing to do.
  }
}

/** Whether the storage takes a value, so the page can say truthfully whether the answers are kept. */
export function canKeep(storage: Storage): boolean {
  try {
    storage.setItem(`${PREFIX}-probe`, '1');
    storage.removeItem(`${PREFIX}-probe`);
    return true;
  } catch {
    return false;
  }
}

export const KEPT_HERE = 'Your answers are kept in this browser on this device. They stay until you send the form or clear your browser data.';
export const NOT_KEPT = 'Your answers are not kept if you close this page.';
