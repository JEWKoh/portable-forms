import { getContainer, getQuestion } from './format/access.js';
import type { Container, Form } from './format/types.js';

/** One step of a Wizard: a Page that is shown, with the questions of it that are shown (D-86). */
export interface WizardPage {
  id: string;
  /** The title of the Page, or "Page 2" for a Page that has none. */
  title: string;
  /** The Stage that holds the Page. */
  stageId?: string;
  stageTitle?: string;
  /** Shown questions in reading order, also those inside the Sections of the Page. */
  questionIds: string[];
  /** The last step, the Page to check answers. It is no item of the form (D-86). */
  review?: true;
}

export interface WizardStage {
  id: string;
  title: string;
  /** The Pages of the Stage that are steps. */
  pageIds: string[];
}

/** Collects the shown questions of a Page in reading order. `info.shown` turns true when a shown information text stands in it. */
function questionsIn(form: Form, container: Container, shown: ReadonlySet<string>, out: string[], seen: Set<string>, info: { shown: boolean }): void {
  for (const id of container.children) {
    if (seen.has(id)) continue;
    seen.add(id);
    if (getQuestion(form, id)) {
      if (shown.has(id)) out.push(id);
      continue;
    }
    if (form.items[id]?.kind === 'info') {
      if (shown.has(id)) info.shown = true;
      continue;
    }
    const inner = getContainer(form, id);
    if (inner && inner.level === undefined) questionsIn(form, inner, shown, out, seen, info);
  }
}

/**
 * The steps of a Wizard for the questions and information texts that are shown now (`shown` is what `visibleItems` gives).
 * A Page with nothing shown is no step, so a Page that a condition hides is not counted (F-WIZ-02). A Page that holds only a shown
 * information text is a step (D-97). A form that is not a Wizard has no steps. The Page to check answers is added by `wizardSteps`.
 */
export function wizardPages(form: Form, shown: readonly string[]): WizardPage[] {
  if (form.layout !== 'wizard') return [];
  const visible = new Set(shown);
  const out: WizardPage[] = [];
  let pageNumber = 0;
  let stageNumber = 0;
  const take = (page: Container, stage?: { id: string; title: string }): void => {
    pageNumber += 1;
    const questionIds: string[] = [];
    const info = { shown: false };
    questionsIn(form, page, visible, questionIds, new Set(), info);
    if (questionIds.length === 0 && !info.shown) return;
    out.push({ id: page.id, title: page.title ?? `Page ${pageNumber}`, ...(stage ? { stageId: stage.id, stageTitle: stage.title } : {}), questionIds });
  };
  for (const id of getContainer(form, form.root)?.children ?? []) {
    const top = getContainer(form, id);
    if (top?.level === 'page') take(top);
    else if (top?.level === 'stage') {
      stageNumber += 1;
      const stage = { id: top.id, title: top.title ?? `Stage ${stageNumber}` };
      for (const child of top.children) {
        const page = getContainer(form, child);
        if (page?.level === 'page') take(page, stage);
      }
    }
  }
  return out;
}

/** The Stages that hold at least one step, in order. */
export function wizardStages(pages: readonly WizardPage[]): WizardStage[] {
  const out: WizardStage[] = [];
  for (const page of pages) {
    if (page.stageId === undefined) continue;
    const last = out[out.length - 1];
    if (last?.id === page.stageId) last.pageIds.push(page.id);
    else out.push({ id: page.stageId, title: page.stageTitle ?? '', pageIds: [page.id] });
  }
  return out;
}

/** The place of the open Page, counted from 0, and the number of steps. An id that is no step gives the first. */
export function stepOf(pages: readonly WizardPage[], openId: string | undefined): { index: number; count: number } {
  const index = pages.findIndex((p) => p.id === openId);
  return { index: Math.max(index, 0), count: pages.length };
}

/** "Step 2 of 4", from the place counted from 0. */
export function stepText(index: number, count: number): string {
  return `Step ${index + 1} of ${count}`;
}

export function pageAfter(pages: readonly WizardPage[], openId: string | undefined): WizardPage | undefined {
  return pages[stepOf(pages, openId).index + 1];
}

export function pageBefore(pages: readonly WizardPage[], openId: string | undefined): WizardPage | undefined {
  return pages[stepOf(pages, openId).index - 1];
}

/**
 * The Stage that is completed when the person goes forward from one Page to another (or to the end, when `to` is missing).
 * A move inside a Stage completes nothing.
 */
export function stageCompletedBy(pages: readonly WizardPage[], from: string, to: string | undefined): string | undefined {
  const here = pages.find((p) => p.id === from);
  if (!here?.stageId) return undefined;
  const next = pages.find((p) => p.id === to);
  return next?.stageId === here.stageId ? undefined : here.stageId;
}

/** The id of the last step, the Page to check answers (D-86). It is no item of the form. */
export const REVIEW_STEP_ID = 'review-step';

export const REVIEW_TITLE = 'Check your answers';

/** The steps of a Wizard and, last, the Page to check answers unless the form switched it off (D-86). */
export function wizardSteps(form: Form, shown: readonly string[]): WizardPage[] {
  const pages = wizardPages(form, shown);
  if (pages.length === 0 || form.review === false) return pages;
  return [...pages, { id: REVIEW_STEP_ID, title: REVIEW_TITLE, questionIds: [], review: true }];
}
