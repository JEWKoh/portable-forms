import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { pageAfter, pageBefore, stageCompletedBy, stepOf, stepText, wizardSteps, wizardStages, type Form, type WizardPage, type WizardStage } from '@portable-forms/core';

/** Where a person is in a Wizard: the open Page and the Stages that are completed. It holds no answers (D-85). */
export interface Progress {
  page?: string;
  stages: string[];
}

export interface WizardState {
  /** The form is a Wizard and has at least one step. */
  active: boolean;
  pages: WizardPage[];
  current: WizardPage | undefined;
  index: number;
  count: number;
  step: string;
  stages: WizardStage[];
  done: string[];
  next: WizardPage | undefined;
  previous: WizardPage | undefined;
  titleRef: RefObject<HTMLHeadingElement | null>;
  /** The Page to check answers, when the Wizard has one (D-86). */
  review: WizardPage | undefined;
  /** The person came from the Page to check answers to change something, so Next goes back there (D-76). */
  returning: boolean;
  /**
   * Opens a Page. `completed` is the Stage that the move completes. The focus goes to the title of the Page unless `focus` is false.
   * `returning` says that Next goes back to the Page to check answers. Any other move ends that.
   */
  move: (id: string, options?: { completed?: string; focus?: boolean; returning?: boolean }) => void;
  /** The Page of a Stage that is completed, opened again. */
  openStage: (stage: WizardStage) => void;
  completes: (to: WizardPage | undefined) => string | undefined;
}

/**
 * The open Page of a Wizard, the completed Stages and the words in the title of the browser page (F-WIZ-02, F-WIZ-03, F-STG-01).
 * The steps come from the shown questions, so a Page that a condition hides is not counted. The progress is reported to the caller
 * when a person moves, never when the page opens, and it holds no answers (D-85).
 */
export function useWizard(form: Form, shown: readonly string[], options: { initial: Progress | undefined; onChange: ((progress: Progress) => void) | undefined; readOnly: boolean }): WizardState {
  const pages = useMemo(() => wizardSteps(form, shown), [form, shown]);
  const [returning, setReturning] = useState(false);
  const [open, setOpen] = useState(options.initial?.page);
  const [done, setDone] = useState<string[]>(options.initial?.stages ?? []);
  const { index, count } = stepOf(pages, open);
  const current = pages[index];
  const titleRef = useRef<HTMLHeadingElement>(null);
  const focusTitle = useRef(false);
  const report = useRef(options.onChange);
  report.current = options.onChange;
  const step = stepText(index, count);
  const active = pages.length > 0;

  const move: WizardState['move'] = (id, moveOptions = {}) => {
    const stages = moveOptions.completed !== undefined && !done.includes(moveOptions.completed) ? [...done, moveOptions.completed] : done;
    focusTitle.current = moveOptions.focus !== false && id !== current?.id;
    setOpen(id);
    setDone(stages);
    setReturning(moveOptions.returning === true);
    report.current?.({ page: id, stages });
  };

  useEffect(() => {
    if (!focusTitle.current) return;
    focusTitle.current = false;
    titleRef.current?.focus();
  }, [current?.id]);

  // The title of the browser page names the step and the Page. A preview leaves the title of the screen it is in.
  const before = useRef<string>(undefined);
  useEffect(() => {
    if (options.readOnly) return;
    before.current = document.title;
    return () => {
      document.title = before.current ?? '';
    };
  }, [options.readOnly]);
  useEffect(() => {
    if (options.readOnly || !active || !current) return;
    document.title = `${step}: ${current.title} - ${form.title}`;
  }, [options.readOnly, active, current, step, form.title]);

  const next = current ? pageAfter(pages, current.id) : undefined;
  return {
    active,
    pages,
    current,
    index,
    count,
    step,
    stages: useMemo(() => wizardStages(pages), [pages]),
    done,
    review: pages.find((p) => p.review === true),
    returning,
    next,
    previous: current ? pageBefore(pages, current.id) : undefined,
    titleRef,
    move,
    openStage: (stage) => {
      const first = stage.pageIds[0];
      if (first !== undefined) move(first);
    },
    completes: (to) => (current ? stageCompletedBy(pages, current.id, to?.id) : undefined),
  };
}
