import { memo, type ReactNode } from 'react';
import type { Question } from '@portable-forms/core';
import { kindName } from './kinds';

export interface RowProps {
  question: Question;
  number: number;
  level: number;
  /** The line "If "..." is ...", or a warning when the condition cannot work. */
  tie: { text: string; broken: boolean } | undefined;
  open: boolean;
  first: boolean;
  last: boolean;
  onOpen: (id: string) => void;
  onMove: (id: string, by: -1 | 1) => void;
}

/** One short row: number, label, tag, required mark, the tie to an earlier question, and the up and down buttons. */
export const Row = memo(function Row({ question, number, level, tie, open, first, last, onOpen, onMove }: RowProps): ReactNode {
  return (
    <li className={open ? 'row open' : 'row'} data-row={question.id} data-level={level} data-type={question.type}>
      <div className="row-line">
        <button type="button" className="row-open" aria-expanded={open} onClick={() => onOpen(question.id)}>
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
        </span>
      </div>
      {tie ? <p className={tie.broken ? 'tie broken' : 'tie'}>{tie.text}</p> : null}
    </li>
  );
});
