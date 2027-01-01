import { useEffect, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import type { Container } from '@portable-forms/core';
import { TextInput } from './TextInput';

export interface SectionBlockProps {
  section: Container;
  count: number;
  open: boolean;
  editing: boolean;
  picked: boolean;
  first: boolean;
  last: boolean;
  onToggle: (id: string) => void;
  onEdit: (id: string | undefined) => void;
  onRename: (id: string, title: string) => void;
  onDelete: (id: string, withQuestions: boolean) => void;
  onMove: (id: string, by: -1 | 1) => void;
  onPick: (id: string) => void;
  onDrag: (id: string, event: ReactPointerEvent) => void;
  children: ReactNode;
}

const questions = (n: number): string => `${n} ${n === 1 ? 'question' : 'questions'}`;

/** A section in the list: its title and count (a tap opens or closes it), its tools, and its questions when it is open. */
export function SectionBlock(props: SectionBlockProps): ReactNode {
  const { section, count, open, editing } = props;
  const title = section.title ?? 'Untitled section';
  const [asking, setAsking] = useState(false);
  const inputId = `section-title-${section.id}`;

  useEffect(() => {
    if (editing) document.getElementById(inputId)?.focus();
  }, [editing, inputId]);

  return (
    <li className={props.picked ? 'section picked' : 'section'} data-section={section.id}>
      <div className="section-head">
        <span className="row-drag" aria-hidden="true" onPointerDown={(e) => props.onDrag(section.id, e)} />
        <button type="button" className="section-toggle" aria-expanded={open} onClick={() => props.onToggle(section.id)}>
          <span className="section-title">{title}</span> <span className="section-count">{questions(count)}</span>
        </button>
        <span className="row-move">
          <button type="button" aria-label={`Move section "${title}" up`} disabled={props.first} onClick={() => props.onMove(section.id, -1)}>
            Up
          </button>
          <button type="button" aria-label={`Move section "${title}" down`} disabled={props.last} onClick={() => props.onMove(section.id, 1)}>
            Down
          </button>
          <button type="button" data-pick={section.id} aria-label={`Move section "${title}" to another place`} onClick={() => props.onPick(section.id)}>
            Move
          </button>
          <button type="button" aria-label={`Edit section "${title}"`} aria-expanded={editing} onClick={() => props.onEdit(editing ? undefined : section.id)}>
            Edit
          </button>
        </span>
      </div>
      {editing ? (
        <div className="section-edit">
          <label htmlFor={inputId}>Section title</label>
          <TextInput id={inputId} value={section.title ?? ''} maxLength={200} onText={(text) => props.onRename(section.id, text)} />
          {asking ? (
            <div className="confirm" role="group" aria-label="Please confirm">
              <p>This deletes the section and its {questions(count)}.</p>
              <div className="actions">
                <button type="button" className="danger" onClick={() => props.onDelete(section.id, true)}>
                  Yes, delete them
                </button>
                <button type="button" onClick={() => setAsking(false)}>
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="actions">
              <button type="button" onClick={() => props.onDelete(section.id, false)}>
                Delete section
              </button>
              <button type="button" className="danger" disabled={count === 0} onClick={() => setAsking(true)}>
                Delete section and its questions
              </button>
            </div>
          )}
        </div>
      ) : null}
      {open ? props.children : null}
    </li>
  );
}
