import { overviewOf, type Form, type OverviewEntry, type QuestionOverview } from '@portable-forms/core';
import type { AnswerRecord, FormsBackend } from '../backend';

const PAGE = 100;

/** Every answer of the form, newest first, read page by page. */
export async function allAnswers(backend: FormsBackend, formId: string): Promise<AnswerRecord[]> {
  const out: AnswerRecord[] = [];
  let cursor: string | undefined;
  for (;;) {
    const page = await backend.listAnswers(formId, cursor, PAGE);
    out.push(...page.items);
    if (page.nextCursor === null) return out;
    cursor = page.nextCursor;
  }
}

/** The overview of all the answers of a form, each one read with the form of its own version (F-OVW-01). */
export async function loadOverview(backend: FormsBackend, formId: string): Promise<QuestionOverview[]> {
  const answers = await allAnswers(backend, formId);
  const forms = new Map<number, Form>();
  for (const number of new Set(answers.map((a) => a.version))) forms.set(number, (await backend.getVersion(formId, number)).form);
  const entries: OverviewEntry[] = answers.flatMap((a) => {
    const form = forms.get(a.version);
    return form ? [{ version: a.version, form, values: a.values }] : [];
  });
  return overviewOf(entries);
}
