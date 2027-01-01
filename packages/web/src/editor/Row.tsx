import { memo, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { Question } from '@portable-forms/core';
import { kindName } from './kinds';

export interface RowProps {
  question: Question;
  number: number;
  level: number;
  /** The line "If "..." is ...", or a warning when the condition cannot work. */
  tie: { text: string; broken: boolean } | undefined;
  open: boolean;
  /** What is not filled in: the sentence, and whether it shows yet (a field was left). The place is kept while it does not. */
  missing?: { message: string; shown: boolean } | undefined;
  /** No place before this one: Up is off. */
  first: boolean;
  /** No place after this one: Down is off. */
  last: boolean;
  /** The question is held, for a move. */
  picked?: boolean | undefined;
  onOpen: (id: string) => void;
  onMove: (id: string, by: -1 | 1) => void;
  onPick?: ((id: string) => void) | undefined;
  onDrag?: ((id: string, event: ReactPointerEvent) => void) | undefined;
}

/** One short row: number, label, tag, required mark, the tie to an earlier question, and the buttons that move it. */
export const Row = memo(function Row({ question, number, level, tie, open, missing, first, last, picked, onOpen, onMove, onPick, onDrag }: RowProps): ReactNode {
  const classes = ['row', open ? 'open' : '', picked ? 'picked' : ''].filter(Boolean).join(' ');
  return (
    <li className={classes} data-row={question.id} data-level={level} data-type={question.type}>
      <div className="row-line">
        {onDrag ? <span className="row-drag" aria-hidden="true" onPointerDown={(e) => onDrag(question.id, e)} /> : null}
        <button type="button" className="row-open" aria-expanded={open} aria-describedby={missing?.shown ? `missing-${question.id}` : undefined} onClick={() => onOpen(question.id)}>
          <span className="row-head">
            <span className="row-num">{number}.</span> <span className="row-label">{question.label}</span>
          </span>{' '}
          <span className="row-tag">{kindName(question.type)}</span>
          {question.required ? <span className="row-req"> Required</span> : null}
        </button>
        <span className="row-move">
          <button type="button" aria-label={`Move "${question.label}" up`} disabled={first} onClick={() => onMove(question.id, -1)}>
            Up
          </button>
          <button type="button" aria-label={`Move "${question.label}" down`} disabled={last} onClick={() => onMove(question.id, 1)}>
            Down
          </button>
          {onPick ? (
            <button type="button" data-pick={question.id} aria-label={`Move "${question.label}" to another place`} onClick={() => onPick(question.id)}>
              Move
            </button>
          ) : null}
        </span>
      </div>
      {missing ? (
        <div className="slot" data-ghost={missing.message}>
          {missing.shown ? <p className="error missing" id={`missing-${question.id}`}>{missing.message}</p> : null}
        </div>
      ) : null}
      {tie ? <p className={tie.broken ? 'tie broken' : 'tie'}>{tie.text}</p> : null}
    </li>
  );
});
