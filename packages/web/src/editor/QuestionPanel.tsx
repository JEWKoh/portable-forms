import { useId, type ReactNode } from 'react';
import { MAX_QUESTIONS, questionCount, type Condition, type Form, type Question, type QuestionPatch } from '@portable-forms/core';
import { ConditionEditor } from './ConditionEditor';
import { kindName } from './kinds';
import { TextInput } from './TextInput';

export interface PanelProps {
  form: Form;
  question: Question;
  order: string[];
  onPatch: (patch: QuestionPatch, key?: string) => void;
  onCopy: () => void;
  onDelete: () => void;
  onBack: () => void;
  onProblem: (message: string | undefined) => void;
}

/** One question open: label, help, required, options and the condition. On a phone it covers the screen (F-LAY-01). */
export function QuestionPanel(props: PanelProps): ReactNode {
  const { form, question, order, onPatch } = props;
  const uid = useId();
  const options = question.options;
  const atLimit = questionCount(form) >= MAX_QUESTIONS;

  const setOptions = (next: { id?: string; label: string }[], key?: string): void => onPatch({ options: next }, key);

  return (
    <section className="panel" aria-label="Question details">
      <button type="button" className="back" onClick={props.onBack}>
        Back to the list
      </button>
      <h2>
        Question {order.indexOf(question.id) + 1} <span className="tag">{kindName(question.type)}</span>
      </h2>

      <label htmlFor="question-label">Question</label>
      <TextInput
        id="question-label"
        value={question.label}
        maxLength={200}
        onText={(text) => {
          if (text.trim() === '') return props.onProblem('Give the question a label.');
          props.onProblem(undefined);
          onPatch({ label: text }, `label:${question.id}`);
        }}
      />

      <label htmlFor={`${uid}-help`}>Help text (optional)</label>
      <TextInput id={`${uid}-help`} value={question.help ?? ''} maxLength={500} onText={(text) => onPatch({ help: text }, `help:${question.id}`)} />

      <label className="choice">
        <input type="checkbox" checked={question.required} onChange={(e) => onPatch({ required: e.target.checked })} />
        <span>Answer is required</span>
      </label>

      {options ? (
        <fieldset className="options">
          <legend>Options</legend>
          {options.map((option, i) => (
            <div className="option" key={option.id}>
              <label htmlFor={`${uid}-o-${option.id}`}>Option {i + 1}</label>
              <TextInput
                id={`${uid}-o-${option.id}`}
                value={option.label}
                maxLength={200}
                onText={(text) => {
                  if (text.trim() === '') return props.onProblem('Each option needs a label.');
                  props.onProblem(undefined);
                  setOptions(
                    options.map((o) => (o.id === option.id ? { id: o.id, label: text } : { id: o.id, label: o.label })),
                    `option:${option.id}`,
                  );
                }}
              />
              <button type="button" aria-label={`Remove option ${i + 1}`} disabled={options.length <= 1} onClick={() => setOptions(options.filter((o) => o.id !== option.id).map((o) => ({ id: o.id, label: o.label })))}>
                Remove
              </button>
            </div>
          ))}
          <button type="button" onClick={() => setOptions([...options.map((o) => ({ id: o.id, label: o.label })), { label: `Option ${options.length + 1}` }])}>
            Add option
          </button>
        </fieldset>
      ) : null}

      <ConditionEditor form={form} question={question} order={order} onChange={(condition: Condition | null) => onPatch({ condition })} />

      <div className="actions">
        <button type="button" onClick={props.onCopy} disabled={atLimit}>
          Copy question
        </button>
        <button type="button" className="danger" onClick={props.onDelete}>
          Delete question
        </button>
      </div>
    </section>
  );
}
