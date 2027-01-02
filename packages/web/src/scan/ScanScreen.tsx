import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { newId, startReview, type Form, type Review } from '@portable-forms/core';
import { sentenceFor, type FormsBackend } from '../backend';
import { ReviewPage } from './ReviewPage';
import { scanFiles, stoppedAt } from './scan';

type State = { step: 'choose'; problem?: string } | { step: 'reading'; words: string } | { step: 'poor'; reasons: string[]; answer: (goOn: boolean) => void } | { step: 'nothing' } | { step: 'review'; review: Review; pictures: Blob[] };

const HOME = './';

/** A new form from a photo or a PDF of a paper form (Part 4). It is a page of its own, because only it may run WebAssembly (D-74). */
export function ScanScreen(props: { createBackend: () => Promise<FormsBackend>; open: (address: string) => void; read?: typeof scanFiles }): ReactNode {
  const { read = scanFiles } = props;
  const [state, setState] = useState<State>({ step: 'choose' });
  const [stopped, setStopped] = useState<string>();
  const [round, setRound] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const step = stoppedAt();
    if (step !== undefined) setStopped(step);
  }, []);
  useEffect(() => {
    if (state.step === 'poor' || state.step === 'nothing') heading.current?.focus();
  }, [state.step]);

  const start = (event: ChangeEvent<HTMLInputElement>): void => {
    const files = [...(event.target.files ?? [])];
    setRound((r) => r + 1);
    setStopped(undefined);
    if (files.length === 0) return;
    setState({ step: 'reading', words: 'opening the file' });
    read(files, {
      onStep: (words) => setState({ step: 'reading', words }),
      onPoor: (reasons) => new Promise((answer) => setState({ step: 'poor', reasons, answer })),
    }).then(
      (result) => setState(result === undefined ? { step: 'choose' } : result.scan.fields.length === 0 ? { step: 'nothing' } : { step: 'review', review: startReview(result.scan, newId), pictures: result.pictures }),
      (error: unknown) => setState({ step: 'choose', problem: error instanceof Error ? error.message : 'The file could not be read' }),
    );
  };

  const keep = async (form: Form): Promise<string | undefined> => {
    try {
      const backend = await props.createBackend();
      const made = await backend.createForm(form, { kind: 'import' });
      props.open(`${HOME}#/forms/${made.id}`);
      return undefined;
    } catch (error) {
      return sentenceFor(error);
    }
  };

  const again = (): void => setState({ step: 'choose' });

  return (
    <>
      <header className="site-head">
        <a className="brand" href={HOME}>
          Portable Forms
        </a>
      </header>
      <main id="main" tabIndex={-1}>
        {state.step === 'review' ? (
          <ReviewPage review={state.review} pictures={state.pictures} onKeep={keep} onAgain={again} />
        ) : (
          <div className="page">
            <p>
              <a href={HOME}>All forms</a>
            </p>
            <h1 ref={heading} tabIndex={-1}>
              {state.step === 'poor' ? 'This picture is hard to read' : state.step === 'nothing' ? 'No questions were found' : 'New form from a scan'}
            </h1>
            {stopped !== undefined ? (
              <div className="problem" role="alert">
                <p>{`Reading stopped last time at ${stopped}.`}</p>
                <p>This device probably had too little memory. Use a computer, or start with an empty form.</p>
              </div>
            ) : null}
            {state.step === 'choose' ? (
              <>
                <p>Photograph an empty paper form, or choose pictures or a PDF. You check every question before the form is made.</p>
                <p className="note">Nothing is uploaded. The pictures stay on this device and are deleted when the form opens.</p>
                {state.problem === undefined ? null : (
                  <p className="problem" role="alert">
                    {state.problem}.
                  </p>
                )}
                <label htmlFor="scan-files">Photos or PDF</label>
                <input key={round} id="scan-files" type="file" accept="image/*,application/pdf" multiple aria-describedby="scan-tips" onChange={start} />
                <p id="scan-tips" className="muted">
                  At most 10 pages and 20 MB for each file. Lay the paper flat in good light and keep all four corners in the picture.
                </p>
              </>
            ) : null}
            {state.step === 'reading' ? <p role="status">{`Reading ${state.words}...`}</p> : null}
            {state.step === 'poor' ? (
              <>
                <ul>
                  {state.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <div className="actions">
                  <button type="button" className="primary" onClick={() => state.answer(false)}>
                    Take another picture
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setState({ step: 'reading', words: 'the picture' });
                      state.answer(true);
                    }}
                  >
                    Use it anyway
                  </button>
                </div>
              </>
            ) : null}
            {state.step === 'nothing' ? (
              <>
                <p>Try a sharper picture of the whole page, or start with an empty form.</p>
                <div className="actions">
                  <button type="button" className="primary" onClick={again}>
                    Try another picture
                  </button>
                  <a className="button" href={HOME}>
                    Start empty
                  </a>
                </div>
              </>
            ) : null}
          </div>
        )}
      </main>
    </>
  );
}
