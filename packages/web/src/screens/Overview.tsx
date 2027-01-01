import type { ReactNode } from 'react';
import type { QuestionOverview } from '@portable-forms/core';

const count = (n: number): string => `${n} ${n === 1 ? 'answer' : 'answers'}`;

/**
 * A short overview above the list of responses, one item per question: a count per option for choices, yes/no, dropdown, rating and
 * "I agree", the smallest, the largest and the mean for numbers, and the number of answers for the rest (F-OVW-01).
 * The bars are a picture of the counts. The numbers say the same in words.
 */
export function Overview(props: { lines: readonly QuestionOverview[] }): ReactNode {
  if (props.lines.length === 0) return null;
  return (
    <section className="overview" aria-labelledby="overview-title">
      <h2 id="overview-title">Overview</h2>
      <ul className="overview-list">
        {props.lines.map((line) => {
          const most = Math.max(1, ...(line.counts ?? []).map((c) => c.count));
          return (
            <li key={line.questionId} className="overview-item">
              <h3>{line.label}</h3>
              <p className="muted">{count(line.answered)}</p>
              {line.counts ? (
                <ul className="overview-counts">
                  {line.counts.map((c) => (
                    <li key={c.value}>
                      <span className="overview-name">{c.label}</span> <span className="overview-count">{c.count}</span>
                      <progress className="overview-bar" aria-hidden="true" max={most} value={c.count} />
                    </li>
                  ))}
                </ul>
              ) : null}
              {line.numbers ? (
                <p className="overview-numbers">
                  Smallest {line.numbers.smallest}, Largest {line.numbers.largest}, Mean {line.numbers.mean}
                </p>
              ) : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
