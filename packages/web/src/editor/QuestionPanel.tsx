import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { MAX_QUESTIONS, possibleTypes, questionCount, UNNAMED_QUESTION, type Condition, type Form, type Question, type QuestionLimits, type QuestionPatch } from '@portable-forms/core';
import { ConditionEditor } from './ConditionEditor';
import { kindName } from './kinds';
import { Limits } from './Limits';
import { TextInput } from './TextInput';
import { TypeDialog } from './TypeChange';

export interface PanelProps {
  form: Form;
  question: Question;
  order: string[];
  /** The panel cannot be reached, because a held question is being placed. */
  inert: boolean;
  onPatch: (patch: QuestionPatch, key?: string) => void;
  /** Sets limits. Returns the sentence when core refuses them. */
  onLimits: (limits: QuestionLimits, key: string) => string | undefined;
  onChangeType: (next: Form) => void;
  onCopy: () => void;
  onDelete: () => void;
  onBack: () => void;
  onProblem: (message: string | undefined) => void;
}

/** An option nobody gave a text. Its name is shown as a placeholder, so that nobody has to delete it first. */
const isUnnamedOption = (label: string): boolean => /^Option \d+$/.test(label);

/** One question open: label, help, required, options and the condition. On a phone it covers the screen (F-LAY-01). */
export function QuestionPanel(props: PanelProps): ReactNode {
  const { form, question, order, onPatch } = props;
  const uid = useId();
  const options = question.options;
  const atLimit = questionCount(form) >= MAX_QUESTIONS;
  const [changing, setChanging] = useState(false);
  const canChange = possibleTypes(form, question.id).length > 0;

  const setOptions = (next: { id?: string; label: string }[], key?: string): void => onPatch({ options: next }, key);
  // When the dialog closes, focus goes back to the button that opened it.
  const asked = useRef(false);
  useEffect(() => {
    if (changing) asked.current = true;
    else if (asked.current) {
      asked.current = false;
      document.getElementById('change-type')?.focus();
    }
  }, [changing]);

  return (
    <section className="panel" aria-label="Question details" inert={props.inert}>
      <div inert={changing}>
        <button type="button" className="back" onClick={props.onBack}>
          Back to the list
        </button>
        <h2>
          Question {order.indexOf(question.id) + 1} <span className="tag">{kindName(question.type)}</span>
        </h2>

        <label htmlFor="question-label">Question</label>
        <TextInput
          id="question-label"
          value={question.label === UNNAMED_QUESTION ? '' : question.label}
          placeholder={UNNAMED_QUESTION}
          maxLength={200}
          onText={(text) => {
            onPatch({ label: text.trim() === '' ? UNNAMED_QUESTION : text }, `label:${question.id}`);
          }}
        />

        <label htmlFor={`${uid}-help`}>Help text (optional)</label>
        <TextInput id={`${uid}-help`} value={question.help ?? ''} maxLength={500} onText={(text) => onPatch({ help: text }, `help:${question.id}`)} />

        <label className="choice">
          <input type="checkbox" checked={question.required} onChange={(e) => onPatch({ required: e.target.checked })} />
          <span>Answer is required</span>
        </label>

        {canChange ? (
          <p>
            <button type="button" id="change-type" aria-haspopup="dialog" onClick={() => setChanging(true)}>
              Change type
            </button>
          </p>
        ) : null}

        {options ? (
          <fieldset className="options">
            <legend>Options</legend>
            {options.map((option, i) => (
              <div className="option" key={option.id}>
                <label htmlFor={`${uid}-o-${option.id}`}>Option {i + 1}</label>
                <TextInput
                  id={`${uid}-o-${option.id}`}
                  value={isUnnamedOption(option.label) ? '' : option.label}
                  placeholder={isUnnamedOption(option.label) ? option.label : `Option ${i + 1}`}
                  maxLength={200}
                  onText={(text) => {
                    setOptions(
                      options.map((o) => (o.id === option.id ? { id: o.id, label: text.trim() === '' ? `Option ${i + 1}` : text } : { id: o.id, label: o.label })),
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

        <Limits question={question} onLimits={props.onLimits} />

        <ConditionEditor form={form} question={question} order={order} onChange={(condition: Condition | null) => onPatch({ condition })} />

        <div className="actions">
          <button type="button" onClick={props.onCopy} disabled={atLimit}>
            Copy question
          </button>
          <button type="button" className="danger" onClick={props.onDelete}>
            Delete question
          </button>
        </div>
      </div>
      {changing ? (
        <TypeDialog
          form={form}
          question={question}
          onChange={props.onChangeType}
          onClose={() => setChanging(false)}
        />
      ) : null}
    </section>
  );
}
