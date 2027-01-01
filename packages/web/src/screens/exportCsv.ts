import { answersToCsv, type CsvEntry, type Form } from '@portable-forms/core';
import type { FormsBackend } from '../backend';
import { download, fileNameFor } from '../editor/files';
import { allAnswers } from './allAnswers';

/** Makes the CSV of all answers in the browser and hands it over as a download (F-CSV-01). Each answer is read with the form of its own version. */
export async function exportCsv(backend: FormsBackend, formId: string, title: string): Promise<void> {
  const answers = await allAnswers(backend, formId);
  const forms = new Map<number, Form>();
  for (const number of new Set(answers.map((a) => a.version))) forms.set(number, (await backend.getVersion(formId, number)).form);
  const entries: CsvEntry[] = answers.flatMap((answer) => {
    const form = forms.get(answer.version);
    return form ? [{ answer: { id: answer.id, submittedAt: answer.submittedAt, version: answer.version, values: answer.values }, form }] : [];
  });
  download(fileNameFor(`${title} responses`, '.csv'), answersToCsv(entries), 'text/csv;charset=utf-8');
}
