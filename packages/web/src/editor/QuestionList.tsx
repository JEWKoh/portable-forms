import type { KeyboardEvent, ReactNode, RefObject } from 'react';
import { countLabel, MAX_QUESTIONS, MAX_SECTIONS, questionCount, sectionCount, type InputType } from '@portable-forms/core';
import { KINDS } from './kinds';
import { QuestionTree, type TreeProps } from './QuestionTree';
import { nameOf } from './useMove';

export interface QuestionListProps extends TreeProps {
  adding: boolean;
  addButton: RefObject<HTMLButtonElement | null>;
  /** The form after a move, while it is still the form on the screen: then "Moved" and Undo show. */
  moved: boolean;
  live: string;
  /** The list and its buttons cannot be reached, because an open question covers them. */
  inert: boolean;
  onToggleAdd: () => void;
  onAdd: (type: InputType) => void;
  onAddSection: () => void;
  onUndoMove: () => void;
  onCancelMove: () => void;
}

/** Arrow keys walk over the lit places, Enter and Space place, Escape leaves the mode (F-MOV-03 R2, R3). */
function keysOf(props: QuestionListProps) {
  return (event: KeyboardEvent): void => {
    if (!props.mode) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      props.onCancelMove();
      return;
    }
    const target = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-place]') : null;
    if (!target) return;
    const places = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-place]')];
    const at = places.indexOf(target);
    const go = (to: HTMLElement | undefined): void => {
      event.preventDefault();
      to?.focus();
    };
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') go(places[Math.min(at + 1, places.length - 1)]);
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') go(places[Math.max(at - 1, 0)]);
    else if (event.key === 'Home') go(places[0]);
    else if (event.key === 'End') go(places[places.length - 1]);
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      target.click();
    }
  };
}

/** The questions as short rows, the Add buttons, and the words and buttons of a move. */
export function QuestionList(props: QuestionListProps): ReactNode {
  const { form, order, mode } = props;
  const atLimit = questionCount(form) >= MAX_QUESTIONS;
  const countText = countLabel(form);
  return (
    <section className={mode ? 'list-side shrunk' : 'list-side'} aria-label="Questions" inert={props.inert} onKeyDown={keysOf(props)}>
      <div className="list-head">
        <h2>Questions</h2>
        {countText ? <p className="count">{countText}</p> : null}
      </div>
      <div id="move-status" className="sr-only" role="status">
        {props.live}
      </div>
      {mode ? (
        <div className="move-bar" role="group" aria-label="Moving">
          <p>{`Choose a place for "${nameOf(form, mode.id)}".`}</p>
          <button type="button" onClick={props.onCancelMove}>
            Cancel
          </button>
        </div>
      ) : null}
      {props.moved ? (
        <p className="moved">
          Moved{' '}
          <button type="button" aria-label="Undo the move" onClick={props.onUndoMove}>
            Undo
          </button>
        </p>
      ) : null}
      {order.length === 0 && sectionCount(form) === 0 ? <p>This form has no questions. Add the first one.</p> : null}
      <QuestionTree {...props} />
      <div className="add">
        <button type="button" className="primary" ref={props.addButton} disabled={atLimit} aria-expanded={props.adding} onClick={props.onToggleAdd}>
          Add question
        </button>{' '}
        <button type="button" disabled={sectionCount(form) >= MAX_SECTIONS} onClick={props.onAddSection}>
          Add section
        </button>
        {atLimit ? <p className="muted">A form has at most {MAX_QUESTIONS} questions.</p> : null}
        {props.adding && !atLimit ? (
          <div role="group" aria-label="Kinds of question" className="kinds">
            <ul>
              {KINDS.map((k) => (
                <li key={k.type}>
                  <button type="button" className="kind-row" aria-labelledby={`kind-name-${k.type}`} aria-describedby={`kind-help-${k.type}`} onClick={() => props.onAdd(k.type)}>
                    <k.Icon />
                    <span className="kind-text">
                      <span className="kind-name" id={`kind-name-${k.type}`}>
                        {k.name}
                      </span>
                      <span className="kind-help" id={`kind-help-${k.type}`}>
                        {k.help}
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </section>
  );
}
