import { useEffect, useRef, type MutableRefObject } from 'react';
import type { Question } from '@portable-forms/core';

export interface FocusPlan {
  /** Set before a question opens: focus goes into its panel. */
  panel: MutableRefObject<boolean>;
  /** Set before Back: focus goes to the row that was opened. */
  row: MutableRefObject<string | undefined>;
  /** Set after an up or down move: focus goes to the button that is still on, on the moved row. */
  move: MutableRefObject<{ id: string; by: -1 | 1 } | undefined>;
  /** Set after a question was placed: focus goes to its row (or the title of a section). */
  landed: MutableRefObject<string | undefined>;
}

/** Focus: into the panel when a question opens, back to its row after Back, and to the moved row after a move. */
export function useFocus(open: Question | undefined): FocusPlan {
  const panel = useRef(false);
  const row = useRef<string | undefined>(undefined);
  const move = useRef<{ id: string; by: -1 | 1 } | undefined>(undefined);
  const landed = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (open && panel.current) {
      panel.current = false;
      document.getElementById('question-label')?.focus();
    }
  }, [open]);
  useEffect(() => {
    if (!open && row.current) {
      const id = row.current;
      row.current = undefined;
      document.querySelector<HTMLElement>(`[data-row="${id}"] button.row-open`)?.focus();
    }
  }, [open]);
  useEffect(() => {
    const moved = move.current;
    if (!moved) return;
    move.current = undefined;
    const buttons = [...document.querySelectorAll<HTMLButtonElement>(`[data-row="${moved.id}"] .row-move button`)];
    const wanted = buttons[moved.by === -1 ? 0 : 1];
    const target = wanted && !wanted.disabled ? wanted : buttons.find((b) => !b.disabled);
    target?.focus();
  });
  useEffect(() => {
    const id = landed.current;
    if (!id) return;
    landed.current = undefined;
    document.querySelector<HTMLElement>(`[data-row="${id}"] button.row-open, [data-section="${id}"] button.section-toggle`)?.focus();
  });

  return { panel, row, move, landed };
}
