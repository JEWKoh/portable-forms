import { failWith, ok, type Result } from '../errors.js';
import type { Form } from '../format/types.js';
import { parseForm } from '../format/validate.js';
import { newId } from '../ids.js';
import type { IdFn } from './commands.js';

const MAX_TITLE = 200;

/**
 * A new draft made from a form (F-CPY-01): new form id, title "Copy of ...", revision 1, the same sections, questions, options and conditions.
 * No published version, frozen names, closing date, limit, stamps, answers or history come along.
 * The form is read through parseForm first, so an old format is converted and a newer one is refused (E_FORMAT_TOO_NEW).
 */
export function copyForm(form: Form, ids: IdFn = newId): Result<Form> {
  const read = parseForm(JSON.parse(JSON.stringify(form)) as unknown);
  if (!read.ok) return failWith(read.code, read.problems);
  const copy: Form = { ...read.value, id: ids(), title: `Copy of ${form.title}`.slice(0, MAX_TITLE), revision: 1, status: 'draft' };
  for (const key of ['publishedVersion', 'frozenNames', 'closesAt', 'maxAnswers', 'createdAt', 'updatedAt'] as const) delete copy[key];
  return ok(copy);
}
