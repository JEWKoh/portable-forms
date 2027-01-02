import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { isUnnamedOption, MAX_QUESTIONS, MIN_OPTIONS, possibleTypes, purposeOf, questionCount, suggestControl, UNNAMED_QUESTION, unfinishedFields, type Condition, type Form, type InputType, type Question, type Purpose, type QuestionLimits, type QuestionPatch } from '@portable-forms/core';
import { ConditionEditor } from './ConditionEditor';
import { kindName } from './kinds';
import { Limits, startsOpen } from './Limits';
import { Mistake } from './Mistake';
import { TextInput } from './TextInput';
import { TypeDialog } from './TypeChange';

/** What the browser fills in, in the words of the editor. */
const PURPOSE_WORDS: Record<Purpose, string> = {
  name: 'name',
  'given-name': 'given name',
  'family-name': 'family name',
  organization: 'company',
  'organization-title': 'job title',
  'postal-code': 'postal code',
  'address-line1': 'address',
  email: 'email',
  tel: 'phone number',
  bday: 'date of birth',
};

export interface PanelProps {
  form: Form;
  question: Question;
  order: string[];
  /** The panel cannot be reached, because a held question is being placed. */
  inert: boolean;
  /** The fields of this question that were left, or that Publish or Back asked for, by the names of core (`label`, `option:<id>`, `options`). */
  visited: ReadonlySet<string>;
  /** A field was left. */
  onLeave: (field: string) => void;
  /** Back was pressed while something is not filled in or a limit is refused. */
  onBlocked: () => void;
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
  // What is missing comes from core. A field shows its mistake when it was left (or asked for), not while it is typed into.
  const mistakes = new Map(unfinishedFields(question).map((f) => [f.field, f.message]));
  const shownAt = (field: string): boolean => mistakes.has(field) && props.visited.has(field);
  const noText = shownAt('label');
  const few = shownAt('options');
  const panel = useRef<HTMLElement>(null);
  const [limitsOpen, setLimitsOpen] = useState<boolean>();
  // "Untitled question" and "Option 1" are shown as placeholders, but not while somebody types exactly that text.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const shown = (id: string, label: string, unnamed: boolean): string => (unnamed && typed[id]?.trim() !== label ? '' : label);
  const atLimit = questionCount(form) >= MAX_QUESTIONS;
  const [changing, setChanging] = useState(false);
  const [target, setTarget] = useState<InputType>();
  // Offered when the label asks about the person, and kept in sight while it is on (F-SUG-02).
  const purpose = question.type === 'shortText' ? (question.purpose ?? purposeOf(question.label)) : undefined;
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
    <section className="panel" aria-label="Question details" inert={props.inert} ref={panel}>
      <div inert={changing}>
        <button
          type="button"
          className="back"
          onClick={() => {
            // A refused limit keeps its field with aria-invalid. The draft may be unfinished, but the person is not let out of it unseen.
            const refused = panel.current?.querySelector('.limit [aria-invalid="true"]') != null;
            if (mistakes.size === 0 && !refused) return props.onBack();
            if (refused) setLimitsOpen(true);
            props.onBlocked();
          }}
        >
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
          onBlur={() => props.onLeave('label')}
          onText={(text) => {
            setTyped((before) => ({ ...before, [question.id]: text }));
            onPatch({ label: text.trim() === '' ? UNNAMED_QUESTION : text }, `label:${question.id}`);
          }}
        />

        <Mistake keep id="question-missing" message={mistakes.get('label')} shown={noText} />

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
                  invalid={shownAt(`option:${option.id}`)}
                  describedBy={shownAt(`option:${option.id}`) ? `${uid}-m-${option.id}` : undefined}
                  onBlur={() => props.onLeave(`option:${option.id}`)}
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
                <Mistake keep id={`${uid}-m-${option.id}`} message={mistakes.get(`option:${option.id}`)} shown={shownAt(`option:${option.id}`)} />
              </div>
            ))}
            <Mistake id={`${uid}-few`} message={mistakes.get('options')} shown={few} />
            <button type="button" id="add-option" aria-describedby={few ? `${uid}-few` : undefined} onClick={() => setOptions([...options.map((o) => ({ id: o.id, label: o.label })), { label: `Option ${options.length + 1}` }])}>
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

        {purpose !== undefined ? (
          <label className="choice">
            <input type="checkbox" checked={question.purpose !== undefined} onChange={(e) => props.onLimits({ purpose: e.target.checked ? purpose : null }, `purpose:${question.id}`)} />
            <span>{`Let the browser fill this in (${PURPOSE_WORDS[purpose]})`}</span>
          </label>
        ) : null}

        <Limits question={question} onLimits={props.onLimits} open={limitsOpen ?? startsOpen(question)} onOpenChange={setLimitsOpen} />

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
