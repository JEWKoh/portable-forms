import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { changeType, possibleTypes, typeChangeLosses, type Form, type InputType, type Question } from '@portable-forms/core';
import { kindName } from './kinds';
import { lossWords } from './typeWords';

/** What the change to `to` would lose, in words. Empty when nothing is lost or the pair is not allowed. */
function noticeFor(form: Form, question: Question, to: InputType): string[] {
  const losses = typeChangeLosses(form, question.id, to);
  return losses.ok ? losses.value.map((loss) => lossWords(question, to, loss)) : [];
}

/** The question: "Going from ... to ... removes ...", and Change type or Cancel (F-TYP-02 R2). Nothing changes before the person confirms. */
export function TypeDialog(props: { form: Form; question: Question; /** The type to choose first, for example the one the editor suggested. */ initial?: InputType | undefined; onChange: (next: Form) => void; onClose: () => void }): ReactNode {
  const { form, question } = props;
  const types = possibleTypes(form, question.id);
  const [to, setTo] = useState<InputType | undefined>(props.initial !== undefined && types.includes(props.initial) ? props.initial : types[0]);
  const select = useRef<HTMLSelectElement>(null);
  useEffect(() => select.current?.focus(), []);
  if (to === undefined) return null;
  const notice = noticeFor(form, question, to);

  const confirm = (): void => {
    const changed = changeType(form, question.id, to, { confirmed: true });
    if (changed.ok) props.onChange(changed.value.form);
    props.onClose();
  };
  const keys = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    props.onClose();
  };

  return (
    <div className="type-dialog" role="dialog" aria-label="Change type" onKeyDown={keys}>
      <label htmlFor="new-type">New type</label>
      <select id="new-type" ref={select} value={to} onChange={(e) => setTo(types.find((t) => t === e.target.value))}>
        {types.map((t) => (
          <option key={t} value={t}>
            {kindName(t)}
          </option>
        ))}
      </select>
      {notice.length > 0 ? notice.map((line) => <p key={line}>{line}</p>) : <p>Nothing is lost.</p>}
      <div className="actions">
        <button type="button" className="primary" onClick={confirm}>
          Change type
        </button>
        <button type="button" onClick={props.onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
