import { useCallback, useMemo, useState } from 'react';

/**
 * Which sections are closed, and which title is being edited. This is a state of the screen only:
 * it is not in the form, so it changes no revision and no history entry (F-SEC-03 R2).
 */
export function useSections() {
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());
  const [editing, setEditing] = useState<string>();

  const toggle = useCallback((id: string): void => {
    setClosed((old) => {
      const next = new Set(old);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }, []);

  /** Opens a section that a question has to be shown in (F-SEC-03 R3). */
  const reveal = useCallback((id: string | undefined): void => {
    if (id === undefined) return;
    setClosed((old) => {
      if (!old.has(id)) return old;
      const next = new Set(old);
      next.delete(id);
      return next;
    });
  }, []);

  return useMemo(() => ({ closed, toggle, reveal, editing, setEditing }), [closed, toggle, reveal, editing]);
}

export type Sections = ReturnType<typeof useSections>;
