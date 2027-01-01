import type { ReactNode } from 'react';
import { editForm, type Form, type Result } from '@portable-forms/core';
import { dateWords, isoToLocalInput, localInputToIso } from './dates';
import { TextInput } from './TextInput';

export interface SettingsProps {
  form: Form;
  onEdit: (result: Result<Form>, key: string) => void;
  onProblem: (message: string) => void;
}

/** The closing date and the response limit in one place, with "Not set" as the empty state (F-CLS-03 R1). */
export function Settings(props: SettingsProps): ReactNode {
  const { form } = props;
  const passed = form.closesAt !== undefined && Date.parse(form.closesAt) <= Date.now();

  const setDate = (text: string): void => {
    if (text === '') return props.onEdit(editForm(form, { closesAt: null }), 'closesAt');
    const iso = localInputToIso(text);
    if (iso === undefined) return props.onProblem('Enter a date and a time.');
    props.onEdit(editForm(form, { closesAt: iso }), 'closesAt');
  };
  const setLimit = (text: string): void => {
    const clean = text.trim();
    // A text that is no whole number goes to the core as it is, and the core says why it is refused.
    props.onEdit(editForm(form, { maxAnswers: clean === '' ? null : /^\d+$/.test(clean) ? Number(clean) : Number.NaN }), 'maxAnswers');
  };

  return (
    <section className="settings" aria-label="Closing and limit">
      <h2>Closing and limit</h2>
      <p>Closing date: {form.closesAt ? dateWords(form.closesAt) : 'Not set'}</p>
      {passed ? <p className="notice">This date has passed, so the form takes no more responses.</p> : null}
      <label htmlFor="closes-at">Closing date and time</label>
      <div className="share-row">
        <TextInput id="closes-at" type="datetime-local" value={isoToLocalInput(form.closesAt)} onText={setDate} />
        <button type="button" disabled={form.closesAt === undefined} onClick={() => setDate('')}>
          Clear the closing date
        </button>
      </div>
      <p>Response limit: {form.maxAnswers === undefined ? 'Not set' : form.maxAnswers}</p>
      <label htmlFor="max-answers">Largest number of responses</label>
      <TextInput id="max-answers" value={form.maxAnswers === undefined ? '' : String(form.maxAnswers)} maxLength={6} onText={setLimit} />
    </section>
  );
}
