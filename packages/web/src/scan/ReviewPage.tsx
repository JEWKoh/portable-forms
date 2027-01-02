import { useEffect, useRef, useState, type ReactNode } from 'react';
import { acceptField, acceptTable, addField, changeField, declarationIn, holdsOptions, INPUT_TYPES, mergeWithNext, newId, openChecks, problemOf, removeField, removeTable, reviewToForm, splitField, type Form, type InputType, type Review, type Reviewed, type ReviewPatch } from '@portable-forms/core';
import { Confirm } from '../components';
import { kindName } from '../editor/kinds';
import { Mistake } from '../editor/Mistake';
import { Paper, PaperPart, usePicture } from './Paper';

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

function summary(review: Review): string {
  const all = review.fields.length;
  const open = openChecks(review);
  const required = review.fields.filter((f) => f.required).length;
  return `${count(all, 'question', 'questions')}. ${open === 0 ? 'No check is open' : `${open} still ${open === 1 ? 'needs' : 'need'} a check`}. ${required} of ${all} ${required === 1 ? 'is' : 'are'} required.`;
}

/** One question with its part of the paper: text, kind, options, required, and what can be done with it. */
function Card(props: {
  field: Reviewed;
  number: number;
  of: number;
  picture: ImageBitmap | undefined;
  tried: boolean;
  last: boolean;
  onChange: (patch: ReviewPatch) => void;
  onLeave: () => void;
  onAccept: () => void;
  onRemove: () => void;
  onMerge: () => void;
  onSplit: () => void;
}): ReactNode {
  const { field, tried } = props;
  // Lines that are empty for a moment while somebody types are no options, so the typed text is kept here.
  const [lines, setLines] = useState((field.options ?? []).join('\n'));
  // The sentence comes when the field is left or the question is accepted, and goes as soon as it is right (D-63).
  const wrong = problemOf(field);
  const problem = tried ? wrong : undefined;
  const inOptions = wrong !== undefined && field.label.trim() !== '' && field.label.trim().length <= 200;
  return (
    <section className="scan-card" aria-labelledby="scan-question">
      <h2 id="scan-question" tabIndex={-1}>{`Question ${props.number} of ${props.of}`}</h2>
      <PaperPart picture={props.picture} box={field.box} name={`The paper at question ${props.number}`} />
      {field.checks.length > 0 && !field.checked ? (
        <div className="notice">
          <p>
            <strong>Please check</strong>
          </p>
          <ul>
            {field.checks.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          {field.nameWithNext && !props.last ? (
            <button type="button" onClick={props.onMerge}>
              Merge into one question: Name
            </button>
          ) : null}
        </div>
      ) : null}
      <label htmlFor="scan-label">Question</label>
      <input id="scan-label" value={field.label} aria-invalid={problem !== undefined && !inOptions} aria-describedby={problem !== undefined && !inOptions ? 'scan-label-problem' : undefined} onBlur={props.onLeave} onChange={(e) => props.onChange({ label: e.target.value })} />
      <Mistake keep id="scan-label-problem" message={inOptions ? undefined : wrong} shown={tried} />
      <label htmlFor="scan-kind">Kind of answer</label>
      <select id="scan-kind" value={field.type} onChange={(e) => props.onChange({ type: e.target.value as InputType })}>
        {INPUT_TYPES.map((t) => (
          <option key={t} value={t}>
            {kindName(t)}
          </option>
        ))}
      </select>
      {holdsOptions(field.type) ? (
        <>
          <label htmlFor="scan-options">Options, one on each line</label>
          <textarea
            id="scan-options"
            rows={Math.min(8, Math.max(3, lines.split('\n').length))}
            value={lines}
            aria-invalid={problem !== undefined && inOptions}
            aria-describedby={problem !== undefined && inOptions ? 'scan-options-problem' : undefined}
            onBlur={props.onLeave}
            onChange={(e) => {
              setLines(e.target.value);
              props.onChange({ options: e.target.value.split('\n').map((o) => o.trim()).filter((o) => o !== '') });
            }}
          />
          <Mistake keep id="scan-options-problem" message={inOptions ? wrong : undefined} shown={tried} />
        </>
      ) : null}
      <label className="choice">
        <input type="checkbox" checked={field.required} onChange={(e) => props.onChange({ required: e.target.checked })} />
        <span>Required</span>
      </label>
      <div className="actions">
        <button type="button" className="primary" onClick={props.onAccept}>
          {field.checked ? 'Next' : 'Looks right'}
        </button>
        <button type="button" onClick={props.onRemove}>
          Remove
        </button>
        {props.last ? null : (
          <button type="button" onClick={props.onMerge}>
            Merge with the next
          </button>
        )}
        <button type="button" onClick={props.onSplit}>
          Split in two
        </button>
      </div>
    </section>
  );
}

/** The person checks what was found, before there is a form (F-SCN-01 to F-SCN-05). */
export function ReviewPage(props: { review: Review; pictures: readonly Blob[]; onKeep: (form: Form) => Promise<string | undefined>; onAgain: () => void }): ReactNode {
  const [review, setReview] = useState(props.review);
  const [before, setBefore] = useState<{ review: Review; words: string }>();
  const [current, setCurrent] = useState<string | undefined>(() => (review.fields.find((f) => !f.checked) ?? review.fields[0])?.id);
  const [tried, setTried] = useState<string>();
  const [message, setMessage] = useState<string>();
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(1);
  // The words that look like a declaration are named, and nothing is changed by it (F-DCL-01, D-98).
  const declaration = declarationIn(props.review);
  const title = useRef<HTMLInputElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const shownFirst = useRef(current);

  useEffect(() => heading.current?.focus(), []);
  useEffect(() => {
    if (current === shownFirst.current) return;
    shownFirst.current = undefined;
    document.getElementById('scan-question')?.focus();
  }, [current]);

  const at = review.fields.findIndex((f) => f.id === current);
  const field = review.fields[at];
  const shown = field?.page ?? page;
  const picture = usePicture(props.pictures[shown - 1]);

  // Leaving by accident would lose the work of checking.
  useEffect(() => {
    if (busy) return;
    const ask = (event: BeforeUnloadEvent): void => event.preventDefault();
    window.addEventListener('beforeunload', ask);
    return () => window.removeEventListener('beforeunload', ask);
  }, [busy]);

  const open = (id: string): void => {
    setCurrent(id);
    setPage(review.fields.find((f) => f.id === id)?.page ?? page);
    setMessage(undefined);
  };
  /** The next question that waits for a person: behind this one, or from the top. */
  const goOn = (next: Review, from: number): void => {
    const waits = next.fields.findIndex((f, i) => i >= from && !f.checked);
    const target = next.fields[waits === -1 ? next.fields.findIndex((f) => !f.checked) : waits];
    if (target) setCurrent(target.id);
    else setCurrent(next.fields[Math.min(from, next.fields.length - 1)]?.id);
  };
  const change = (next: Review, words?: string): void => {
    setBefore(words === undefined ? undefined : { review, words });
    setReview(next);
    setMessage(undefined);
  };

  const accept = (): void => {
    if (!field) return;
    const next = acceptField(review, field.id);
    setTried(field.id);
    setReview(next);
    setMessage(undefined);
    if (next.fields[at]?.checked) goOn(next, at + 1);
  };
  const remove = (): void => {
    if (!field) return;
    const next = removeField(review, field.id);
    change(next, `"${field.label || 'The question'}" was removed.`);
    goOn(next, at);
  };
  const add = (place: { page: number; box: Reviewed['box'] }): void => {
    const id = newId();
    change(addField(review, id, place.page, place.box), 'A question was added.');
    setCurrent(id);
  };

  const keep = (): void => {
    const open = review.fields.find((f) => !f.checked);
    if (openChecks(review) > 0) {
      setMessage(`${count(openChecks(review), 'check is', 'checks are')} still open. Look at each one marked "Please check".`);
      if (open) setCurrent(open.id);
      return;
    }
    if (review.title.trim() === '') {
      setMessage('Give the form a title.');
      title.current?.focus();
      return;
    }
    const made = reviewToForm(review, review.title, newId);
    if (!made.ok) return setMessage(made.problems[0]?.message ?? 'The form could not be made.');
    setBusy(true);
    void props.onKeep(made.value).then((failed) => {
      if (failed === undefined) return;
      setMessage(failed);
      setBusy(false);
    });
  };

  const waiting = review.fields.flatMap((f, i) => (f.checked ? [] : [{ f, i }]));
  const done = review.fields.flatMap((f, i) => (f.checked ? [{ f, i }] : []));
  const tables = review.tables.flatMap((t, i) => {
    const n = review.fields.filter((f) => f.table === i).length;
    return t.checked || n === 0 ? [] : [{ t, i, n }];
  });
  const list = (items: { f: Reviewed; i: number }[]): ReactNode => (
    <ul className="scan-list">
      {items.map(({ f, i }) => (
        <li key={f.id}>
          <button type="button" aria-current={f.id === current ? 'true' : undefined} onClick={() => open(f.id)}>
            <span className="row-num">{i + 1}.</span>
            <span className="row-label">{f.label || 'No text'}</span>
            <span className="row-tag">{kindName(f.type)}</span>
            {f.required ? <span className="row-tag">Required</span> : null}
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <div className="scan-review">
      <h1 ref={heading} tabIndex={-1}>
        Check the questions
      </h1>
      <p role="status">{summary(review)}</p>
      <div className="scan-sides">
        <div>
          <label htmlFor="scan-title">Title of the form</label>
          <input id="scan-title" ref={title} value={review.title} maxLength={200} onChange={(e) => setReview({ ...review, title: e.target.value })} />
          {before ? (
            <p className="scan-undo" role="status">
              {before.words}{' '}
              <button
                type="button"
                onClick={() => {
                  setReview(before.review);
                  setBefore(undefined);
                }}
              >
                Undo
              </button>
            </p>
          ) : null}
          {field ? (
            <Card
              key={`${field.id}:${holdsOptions(field.type)}:${before?.words ?? ''}`}
              field={field}
              number={at + 1}
              of={review.fields.length}
              picture={picture}
              tried={tried === field.id}
              last={at === review.fields.length - 1}
              onChange={(patch) => setReview(changeField(review, field.id, patch))}
              onLeave={() => setTried(field.id)}
              onAccept={accept}
              onRemove={remove}
              onMerge={() => change(mergeWithNext(review, field.id), 'Two questions became one.')}
              onSplit={() => change(splitField(review, field.id, newId()), 'One question became two.')}
            />
          ) : (
            <p>No questions are left.</p>
          )}
          {waiting.length + tables.length > 0 ? <h2>{`Please check (${openChecks(review)})`}</h2> : null}
          {tables.map(({ t, i, n }) => (
            <div key={i} className="notice" role="group" aria-label={`Table ${t.title}`}>
              <p>
                {t.title ? <strong>{`${t.title}: `}</strong> : null}
                {`This table became ${count(n, 'question', 'questions')}. Each cell is its own question.`}
              </p>
              <div className="actions">
                <button type="button" onClick={() => setReview(acceptTable(review, i))}>
                  Looks right
                </button>
                <button type="button" onClick={() => change(removeTable(review, i), `${count(n, 'question', 'questions')} of a table ${n === 1 ? 'was' : 'were'} removed.`)}>
                  {`Remove ${n === 1 ? 'it' : `all ${n}`}`}
                </button>
              </div>
            </div>
          ))}
          {list(waiting)}
          {done.length > 0 ? (
            <>
              <h2>{`Ready (${done.length})`}</h2>
              {list(done)}
            </>
          ) : null}
          {review.unused.length > 0 ? (
            <details>
              <summary>{`Not used (${review.unused.length})`}</summary>
              <ul>
                {review.unused.map((u, i) => (
                  <li key={i}>
                    {u.text} <span className="muted">{`(${u.reason})`}</span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          {declaration !== undefined ? (
            <p className="note">{`These words look like a declaration: "${declaration}". Use a declaration Page for them once the form is open.`}</p>
          ) : null}
          <p className="note">
            <strong>Which question can go?</strong> A question that nobody needs is better removed than copied.
          </p>
          {message ? (
            <p className="problem" role="alert">
              {message}
            </p>
          ) : null}
          <div className="actions">
            <button type="button" className="primary" disabled={busy || review.fields.length === 0} onClick={keep}>
              Open in the editor
            </button>
            <button type="button" onClick={() => setLeaving(true)}>
              Start again
            </button>
          </div>
          {leaving ? <Confirm question="Throw away this scan and its questions?" yes="Yes, start again" onYes={props.onAgain} onCancel={() => setLeaving(false)} /> : null}
        </div>
        <section className="scan-paper" aria-labelledby="scan-paper">
          <h2 id="scan-paper">{`The paper, page ${shown} of ${props.pictures.length}`}</h2>
          <p className="muted">Press a box to open its question. Press an empty place to add a question that is missing.</p>
          <div className="actions">
            {props.pictures.length > 1
              ? props.pictures.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`Page ${i + 1}`}
                    aria-pressed={shown === i + 1}
                    onClick={() => {
                      setPage(i + 1);
                      const onPage = review.fields.filter((f) => f.page === i + 1);
                      setCurrent((onPage.find((f) => !f.checked) ?? onPage[0])?.id);
                    }}
                  >
                    {i + 1}
                  </button>
                ))
              : null}
            <button type="button" onClick={() => add({ page: shown, box: field ? { ...field.box, y: field.box.y + 1 } : { x: 0, y: 0, w: 300, h: 30 } })}>
              Add a question
            </button>
          </div>
          <Paper picture={picture} fields={review.fields} page={shown} current={current} onOpen={open} onAdd={(box) => add({ page: shown, box })} />
        </section>
      </div>
    </div>
  );
}
