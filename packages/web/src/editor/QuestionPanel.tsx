import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { isUnnamedOption, MAX_QUESTIONS, MIN_OPTIONS, possibleTypes, questionCount, suggestControl, UNNAMED_QUESTION, type Condition, type Form, type InputType, type Question, type QuestionLimits, type QuestionPatch } from '@portable-forms/core';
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
  /** Publish was pressed and something here is not filled in. */
  missing: boolean;
  onPatch: (patch: QuestionPatch, key?: string) => void;
  /** Sets limits. Returns the sentence when core refuses them. */
  onLimits: (limits: QuestionLimits, key: string) => string | undefined;
  onChangeType: (next: Form) => void;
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
  const noText = props.missing && question.label === UNNAMED_QUESTION;
  const noOption = (label: string): boolean => props.missing && isUnnamedOption(label);
  // "Untitled question" and "Option 1" are shown as placeholders, but not while somebody types exactly that text.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const shown = (id: string, label: string, unnamed: boolean): string => (unnamed && typed[id]?.trim() !== label ? '' : label);
  const atLimit = questionCount(form) >= MAX_QUESTIONS;
  const [changing, setChanging] = useState(false);
  const [target, setTarget] = useState<InputType>();
  const suggested = suggestControl(form, question.id);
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
          value={shown(question.id, question.label, question.label === UNNAMED_QUESTION)}
          placeholder={UNNAMED_QUESTION}
          invalid={noText}
          describedBy={noText ? 'question-missing' : undefined}
          maxLength={200}
          onText={(text) => {
            setTyped((before) => ({ ...before, [question.id]: text }));
            onPatch({ label: text.trim() === '' ? UNNAMED_QUESTION : text }, `label:${question.id}`);
          }}
        />

        {noText ? (
          <p className="error missing" id="question-missing">
            Give this question a text before you publish.
          </p>
        ) : null}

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

        {question.type === 'yesNo' ? <p className="muted">The answers are Yes and No.</p> : null}

        {options ? (
          <fieldset className="options">
            <legend>Options</legend>
            <p className="hint">An option named only &quot;Option&quot; and a number, such as Option 3, counts as empty.</p>
            {options.map((option, i) => (
              <div className="option" key={option.id}>
                <label htmlFor={`${uid}-o-${option.id}`}>Option {i + 1}</label>
                <TextInput
                  id={`${uid}-o-${option.id}`}
                  value={shown(option.id, option.label, isUnnamedOption(option.label))}
                  placeholder={isUnnamedOption(option.label) ? option.label : `Option ${i + 1}`}
                  maxLength={200}
                  invalid={noOption(option.label)}
                  describedBy={noOption(option.label) ? `${uid}-m-${option.id}` : undefined}
                  onText={(text) => {
                    setTyped((before) => ({ ...before, [option.id]: text }));
                    setOptions(
                      options.map((o) => (o.id === option.id ? { id: o.id, label: text.trim() === '' ? `Option ${i + 1}` : text } : { id: o.id, label: o.label })),
                      `option:${option.id}`,
                    );
                  }}
                />
                <button type="button" aria-label={`Remove option ${i + 1}`} disabled={options.length <= MIN_OPTIONS} onClick={() => setOptions(options.filter((o) => o.id !== option.id).map((o) => ({ id: o.id, label: o.label })))}>
                  Remove
                </button>
                {noOption(option.label) ? (
                  <p className="error missing" id={`${uid}-m-${option.id}`}>
                    {options.length > MIN_OPTIONS ? 'Fill in this option or remove it.' : `Fill in this option. At least ${MIN_OPTIONS} are needed.`}
                  </p>
                ) : null}
              </div>
            ))}
            {props.missing && options.length < MIN_OPTIONS ? (
              <p className="error missing" id={`${uid}-few`}>
                {`Add at least ${MIN_OPTIONS} options.`}
              </p>
            ) : null}
            <button type="button" id="add-option" aria-describedby={props.missing && options.length < MIN_OPTIONS ? `${uid}-few` : undefined} onClick={() => setOptions([...options.map((o) => ({ id: o.id, label: o.label })), { label: `Option ${options.length + 1}` }])}>
              Add option
            </button>
          </fieldset>
        ) : null}

        {suggested !== undefined ? (
          <p className="suggestion">
            {`${kindName(suggested)} fits ${options?.length ?? 0} options better. `}
            <button
              type="button"
              onClick={() => {
                setTarget(suggested);
                setChanging(true);
              }}
            >
              {`Change to ${kindName(suggested)}`}
            </button>
          </p>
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
          initial={target}
          onChange={props.onChangeType}
          onClose={() => {
            setChanging(false);
            setTarget(undefined);
          }}
        />
      ) : null}
    </section>
  );
}
