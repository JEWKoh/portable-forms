import { useId, type ReactNode } from 'react';
import { allowedOps, getQuestion, optionsOf, type Condition, type Form, type Question } from '@portable-forms/core';

const RULES: Record<Condition['op'], string> = { oneOf: 'is one of', noneOf: 'is none of', given: 'is given' };

/** The condition a question gets when a source is chosen: the first rule that source allows, with its first choice. */
function conditionFor(source: Question): Condition {
  const op = allowedOps(source.type)[0] ?? 'given';
  const first = optionsOf(source)?.[0];
  return op !== 'given' && first ? { questionId: source.id, op, values: [first.id] } : { questionId: source.id, op: 'given' };
}

/** "Show this question": always, or only when an earlier answer fits (F-CND-01, UIUX J-3). */
export function ConditionEditor(props: { form: Form; question: Question; order: string[]; onChange: (condition: Condition | null) => void }): ReactNode {
  const { form, question, order, onChange } = props;
  const uid = useId();
  const earlier = order
    .slice(0, Math.max(0, order.indexOf(question.id)))
    .map((id) => getQuestion(form, id))
    .filter((q): q is Question => q !== undefined);
  const condition = question.condition;
  const source = condition ? getQuestion(form, condition.questionId) : undefined;
  const sourceIsEarlier = source !== undefined && earlier.some((q) => q.id === source.id);
  const choices = (source ? optionsOf(source) : undefined) ?? [];

  return (
    <fieldset className="condition">
      <legend>When to show</legend>
      <label htmlFor={`${uid}-mode`}>Show this question</label>
      <select
        id={`${uid}-mode`}
        value={condition ? 'when' : 'always'}
        onChange={(e) => {
          const first = earlier[0];
          onChange(e.target.value === 'when' && first ? conditionFor(first) : null);
        }}
      >
        <option value="always">Always</option>
        <option value="when" disabled={earlier.length === 0 && !condition}>
          Only when an earlier answer...
        </option>
      </select>
      {earlier.length === 0 && !condition ? <p className="muted">Add a question above this one to use its answer.</p> : null}
      {condition ? (
        <>
          <label htmlFor={`${uid}-source`}>Earlier question</label>
          <select
            id={`${uid}-source`}
            value={sourceIsEarlier ? condition.questionId : ''}
            onChange={(e) => {
              const next = earlier.find((q) => q.id === e.target.value);
              if (next) onChange(conditionFor(next));
            }}
          >
            {sourceIsEarlier ? null : <option value="">Choose a question</option>}
            {earlier.map((q) => (
              <option key={q.id} value={q.id}>
                {q.label}
              </option>
            ))}
          </select>
          {source && sourceIsEarlier ? (
            <>
              <label htmlFor={`${uid}-rule`}>Rule</label>
              <select
                id={`${uid}-rule`}
                value={condition.op}
                onChange={(e) => {
                  const op = e.target.value as Condition['op'];
                  const kept = (condition.values ?? []).length > 0 ? (condition.values ?? []) : choices[0] ? [choices[0].id] : [];
                  onChange(op === 'given' ? { questionId: condition.questionId, op } : { questionId: condition.questionId, op, values: kept });
                }}
              >
                {allowedOps(source.type).map((op) => (
                  <option key={op} value={op}>
                    {RULES[op]}
                  </option>
                ))}
              </select>
              {condition.op !== 'given' ? (
                <fieldset>
                  <legend>Choices</legend>
                  {choices.map((o) => (
                    <label className="choice" key={o.id}>
                      <input
                        type="checkbox"
                        checked={(condition.values ?? []).includes(o.id)}
                        onChange={() => {
                          const has = (condition.values ?? []).includes(o.id);
                          const values = choices.map((c) => c.id).filter((id) => (id === o.id ? !has : (condition.values ?? []).includes(id)));
                          onChange({ questionId: condition.questionId, op: condition.op, values });
                        }}
                      />
                      <span>{o.label}</span>
                    </label>
                  ))}
                </fieldset>
              ) : null}
            </>
          ) : (
            <p className="error">The question this one depended on is gone or is now below it. Choose a question.</p>
          )}
        </>
      ) : null}
    </fieldset>
  );
}
