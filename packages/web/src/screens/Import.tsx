import { useState, type ChangeEvent, type ReactNode } from 'react';
import { MAX_IMPORT_BYTES, newId, parseImport, type Form, type ImportProblem } from '@portable-forms/core';
import { sentenceFor, type FormsBackend } from '../backend';
import { FormPage } from '../formpage';
import { go, hrefFor } from '../route';

type State = { step: 'choose'; round: number } | { step: 'reading'; round: number } | { step: 'problems'; round: number; problems: ImportProblem[] } | { step: 'preview'; round: number; form: Form };

const NEWER = 'This file was made by a newer version of Portable Forms.';

/** "The whole file: The file is not valid JSON." The place comes from the names in the file, the reason is a fixed sentence. */
const lineOf = (p: ImportProblem): string => `${p.path === '' ? 'The whole file' : p.path}: ${p.reason}`;

/** Open a JSON file as a new draft: read it, check it, show it, and store it only when the person accepts (F-IMP-02). */
export function ImportPage(props: { backend: FormsBackend }): ReactNode {
  const { backend } = props;
  const [state, setState] = useState<State>({ step: 'choose', round: 0 });
  const [failed, setFailed] = useState<string>();
  const [saving, setSaving] = useState(false);

  const refuse = (problems: ImportProblem[]): void => setState((s) => ({ step: 'problems', round: s.round, problems }));

  const pick = (event: ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    if (!file) return;
    // A file over the limit is refused by its size, before any of it is read.
    if (file.size > MAX_IMPORT_BYTES) return refuse([{ path: '', reason: `The file is larger than ${MAX_IMPORT_BYTES / 1024} KiB.` }]);
    setState((s) => ({ step: 'reading', round: s.round }));
    file.text().then(
      (text) => {
        const result = parseImport(text, { ids: newId });
        if (result.ok) setState((s) => ({ step: 'preview', round: s.round, form: result.form }));
        else refuse(result.code === 'E_FORMAT_TOO_NEW' ? [{ path: '', reason: NEWER }] : result.problems);
      },
      () => refuse([{ path: '', reason: 'The file could not be read.' }]),
    );
  };

  const use = (form: Form): void => {
    setSaving(true);
    backend
      .createForm(form, { kind: 'import' })
      .then((made) => go({ name: 'editor', id: made.id }))
      .catch((error: unknown) => {
        setFailed(sentenceFor(error));
        setSaving(false);
      });
  };

  const again = (): void => setState((s) => ({ step: 'choose', round: s.round + 1 }));

  return (
    <div className="page">
      <p>
        <a href={hrefFor({ name: 'list' })}>All forms</a>
      </p>
      <h1>Open a file</h1>
      {state.step === 'choose' || state.step === 'problems' || state.step === 'reading' ? (
        <div>
          {state.step === 'choose' ? <p>Choose a file.</p> : null}
          <label htmlFor="import-file">Choose a file</label>
          <input key={state.round} id="import-file" type="file" accept=".json,application/json" onChange={pick} />
        </div>
      ) : null}
      {state.step === 'reading' ? <p role="status">Reading the file...</p> : null}
      {state.step === 'problems' ? (
        <div className="problem" role="alert">
          <p>{state.problems.length === 1 && state.problems[0]?.reason === NEWER ? NEWER : 'This file cannot be used. Nothing was stored.'}</p>
          {state.problems.length === 1 && state.problems[0]?.reason === NEWER ? null : (
            <ul className="file-problems">
              {state.problems.map((p, i) => (
                <li key={`${p.path}-${i}`}>{lineOf(p)}</li>
              ))}
            </ul>
          )}
        </div>
      ) : null}
      {state.step === 'preview' ? (
        <>
          <div className="actions">
            <button type="button" className="primary" disabled={saving} onClick={() => use(state.form)}>
              Use this form
            </button>
            <button type="button" onClick={again}>
              Choose another file
            </button>
          </div>
          {failed ? (
            <p className="problem" role="alert">
              {failed}
            </p>
          ) : null}
          <FormPage form={state.form} readOnly titleAs="h2" note="This is a preview. Nothing is stored yet." />
        </>
      ) : null}
    </div>
  );
}
