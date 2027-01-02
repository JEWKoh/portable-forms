import type { ReactNode } from 'react';
import { getQuestion, type WizardPage } from '@portable-forms/core';
import type { AnswerStore } from './store';

/** What is said for an answer that was not given. */
export const NOT_ANSWERED = 'Not answered';

type Level = 'h3' | 'h4' | 'h5' | 'h6';
const NEXT: Record<Level, Level> = { h3: 'h4', h4: 'h5', h5: 'h6', h6: 'h6' };

/**
 * The Page to check answers (F-RVW-01, D-76). Every shown answer is listed under the title of its Stage and of its Page, with a Change
 * button that opens the Page of the answer. What a condition hides is not listed, because only shown questions are in the steps.
 * An answer is text, never markup. `level` is the level of the headings of the Stages, and of the Pages when there are no Stages.
 */
export function ReviewPage(props: { pages: readonly WizardPage[]; store: AnswerStore; level: Level; onChange: (pageId: string) => void }): ReactNode {
  const { store } = props;
  const withStages = props.pages.some((p) => p.stageId !== undefined);
  const PageHeading = withStages ? NEXT[props.level] : props.level;
  const StageHeading = props.level;
  let stageId: string | undefined;
  return (
    <div className="review">
      {props.pages
        .filter((page) => page.review !== true && page.questionIds.length > 0)
        .map((page) => {
          const newStage = page.stageId !== undefined && page.stageId !== stageId;
          stageId = page.stageId;
          return (
            <section key={page.id} className="review-page" aria-label={page.title}>
              {newStage ? <StageHeading className="review-stage">{page.stageTitle}</StageHeading> : null}
              <PageHeading>{page.title}</PageHeading>
              <dl className="review-list">
                {page.questionIds.map((id) => {
                  const label = getQuestion(store.form, id)?.label ?? '';
                  const words = store.answerWords(id);
                  return (
                    <div key={id} className="review-item">
                      <dt>{label}</dt>
                      <dd>
                        <span className="review-answer">{words === '' ? NOT_ANSWERED : words}</span>
                        <button type="button" onClick={() => props.onChange(page.id)}>
                          Change<span className="sr-only"> {label}</span>
                        </button>
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </section>
          );
        })}
    </div>
  );
}
