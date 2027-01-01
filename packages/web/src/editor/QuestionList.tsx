import type { ReactNode, RefObject } from 'react';
import { countLabel, describeCondition, getQuestion, MAX_QUESTIONS, questionCount, type Form } from '@portable-forms/core';
import { KINDS } from './kinds';
import { Row } from './Row';
import { levelOf } from './words';
import type { InputType } from '@portable-forms/core';

export interface QuestionListProps {
  form: Form;
  order: string[];
  openId: string | undefined;
  adding: boolean;
  addButton: RefObject<HTMLButtonElement | null>;
  onToggleAdd: () => void;
  onAdd: (type: InputType) => void;
  onOpen: (id: string) => void;
  onMove: (id: string, by: -1 | 1) => void;
}

/** The questions as short rows, and the Add question button with the kinds of question. */
export function QuestionList(props: QuestionListProps): ReactNode {
  const { form, order, openId } = props;
  const atLimit = questionCount(form) >= MAX_QUESTIONS;
  const countText = countLabel(form);
  return (
    <section className="list-side" aria-label="Questions">
      <div className="list-head">
        <h2>Questions</h2>
        {countText ? <p className="count">{countText}</p> : null}
      </div>
      {order.length === 0 ? <p>This form has no questions. Add the first one.</p> : null}
      <ol className="questions">
        {order.map((id, index) => {
          const q = getQuestion(form, id);
          if (!q) return null;
          const line = q.condition ? describeCondition(form, q) : undefined;
          const tie = q.condition ? (line ? { text: line, broken: false } : { text: 'The condition of this question needs a new setting.', broken: true }) : undefined;
          return <Row key={id} question={q} number={index + 1} level={levelOf(form, id)} tie={tie} open={openId === id} first={index === 0} last={index === order.length - 1} onOpen={props.onOpen} onMove={props.onMove} />;
        })}
      </ol>
      <div className="add">
        <button type="button" className="primary" ref={props.addButton} disabled={atLimit} aria-expanded={props.adding} onClick={props.onToggleAdd}>
          Add question
        </button>
        {atLimit ? <p className="muted">A form has at most {MAX_QUESTIONS} questions.</p> : null}
        {props.adding && !atLimit ? (
          <div role="group" aria-label="Kinds of question" className="kinds">
            {KINDS.map((k) => (
              <button type="button" key={k.type} onClick={() => props.onAdd(k.type)}>
                {k.name}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}
