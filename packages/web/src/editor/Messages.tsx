import type { ReactNode } from 'react';
import { getQuestion, type Form, type Problem } from '@portable-forms/core';

export interface MessagesProps {
  form: Form;
  problems: Problem[];
  notice: string | undefined;
  publishErrors: string[];
  problem: string | undefined;
  onGoTo: (id: string) => void;
}

/** What stops Publish, the impact notice, the errors of Publish and Close, and the last refusal of a command. */
export function Messages(props: MessagesProps): ReactNode {
  const { form, problems } = props;
  return (
    <>
      {problems.length > 0 ? (
        <section id="problems" className="problem" aria-label="Problems to fix">
          <p>Publish waits until these are fixed:</p>
          <ul>
            {problems.map((p) => (
              <li key={`${p.path}:${p.rule}`}>
                {p.message}{' '}
                <button type="button" aria-label={`Go to question "${getQuestion(form, p.path)?.label ?? ''}"`} onClick={() => props.onGoTo(p.path)}>
                  Go to question
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {props.notice ? (
        <p className="notice" role="status">
          {props.notice}
        </p>
      ) : null}
      {props.publishErrors.length > 0 ? (
        <div className="problem" role="alert">
          {props.publishErrors.map((m) => (
            <p key={m}>{m}</p>
          ))}
        </div>
      ) : null}
      {props.problem ? (
        <p className="error" role="alert">
          {props.problem}
        </p>
      ) : null}
    </>
  );
}
