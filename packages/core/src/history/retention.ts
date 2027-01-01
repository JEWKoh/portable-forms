import { KEEP_OTHER, type HistoryEntry } from './types.js';

/**
 * The ids to delete from a list of entries, newest first (F-HIS-03): a publish entry is never deleted,
 * of all the others the newest 50 stay.
 */
export function entriesToDelete(entries: readonly HistoryEntry[]): string[] {
  const others = entries.filter((e) => e.kind !== 'publish');
  return others.slice(KEEP_OTHER).map((e) => e.id);
}
