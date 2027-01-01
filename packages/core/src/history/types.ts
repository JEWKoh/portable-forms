import type { Form } from '../format/types.js';

export type HistoryKind = 'edit' | 'publish' | 'restore' | 'create' | 'copy' | 'import';

/** Changes this close together are one entry (F-HIS-02). */
export const COALESCE_MS = 600000;
/** Other entries kept besides every publish entry (F-HIS-03). */
export const KEEP_OTHER = 50;

/** One kept state of a form (D-25). Stored in the collection `history`, record id = entry id. */
export interface HistoryEntry {
  id: string;
  formId: string;
  kind: HistoryKind;
  /** ISO time text of the first change of the entry. */
  startedAt: string;
  /** ISO time text of the last change of the entry. */
  at: string;
  /** Words, already made: ["2 questions added", "1 moved"]. */
  summary: string[];
  /** Publish entries. */
  version?: number;
  /** Restore entries: the id of the entry that was restored. */
  restoredFrom?: string;
  /** True for every kind but an edit that still takes changes. */
  closed: boolean;
  /** The form as saved, without publishedVersion and frozenNames. */
  form: Form;
}
