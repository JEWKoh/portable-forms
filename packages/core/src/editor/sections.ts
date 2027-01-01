import { fail, ok, type Result } from '../errors.js';
import { findParent, getContainer } from '../format/access.js';
import { MAX_SECTIONS, sectionCount } from '../format/limits.js';
import { MAX_SECTION_TITLE } from '../format/rules.js';
import type { Container, Form } from '../format/types.js';
import { newId } from '../ids.js';
import type { IdFn } from './commands.js';

export interface AddSectionInput {
  id?: string;
  title?: string;
  /** An item of the top container, or a question inside a section (the new section then goes behind that section). */
  afterId?: string;
}

/** The title as stored: trimmed, and an empty one means no title. */
function cleanTitle(title: string | undefined): string | undefined {
  const trimmed = title?.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** The position in the top container behind which a new section goes. */
function rootPosition(form: Form, root: Container, afterId: string | undefined): number | undefined {
  if (afterId === undefined) return root.children.length;
  const parent = findParent(form, afterId);
  if (!parent) return undefined;
  return parent.id === root.id ? root.children.indexOf(afterId) + 1 : root.children.indexOf(parent.id) + 1;
}

export function addSection(form: Form, input: AddSectionInput, ids: IdFn = newId): Result<{ form: Form; id: string }> {
  const root = getContainer(form, form.root);
  if (!root) return fail('E_VALIDATION', 'root', 'exists', 'The form has no top container.');
  if (sectionCount(form) >= MAX_SECTIONS) return fail('E_LIMIT', '', 'max-sections', `A form has at most ${MAX_SECTIONS} sections.`);
  const title = cleanTitle(input.title);
  if (title !== undefined && title.length > MAX_SECTION_TITLE) return fail('E_VALIDATION', 'title', 'title', `The title of a section needs 1 to ${MAX_SECTION_TITLE} characters.`);
  const id = input.id ?? ids();
  if (Object.hasOwn(form.items, id)) return fail('E_VALIDATION', id, 'unique', 'This id is already used.');
  const at = rootPosition(form, root, input.afterId);
  if (at === undefined) return fail('E_NOT_FOUND', input.afterId ?? '', 'exists', 'The place to add after does not exist.');
  const section: Container = title === undefined ? { id, kind: 'container', children: [] } : { id, kind: 'container', title, children: [] };
  const children = [...root.children.slice(0, at), id, ...root.children.slice(at)];
  return ok({ form: { ...form, items: { ...form.items, [id]: section, [root.id]: { ...root, children } } }, id });
}

function sectionOf(form: Form, id: string): Result<Container> {
  const section = id === form.root ? undefined : getContainer(form, id);
  return section ? ok(section) : fail('E_NOT_FOUND', id, 'exists', 'The section does not exist.');
}

export function renameSection(form: Form, id: string, title: string): Result<Form> {
  const found = sectionOf(form, id);
  if (!found.ok) return found;
  const clean = cleanTitle(title);
  if (clean !== undefined && clean.length > MAX_SECTION_TITLE) return fail('E_VALIDATION', id, 'title', `The title of a section needs 1 to ${MAX_SECTION_TITLE} characters.`);
  const renamed: Container = { ...found.value };
  delete renamed.title;
  if (clean !== undefined) renamed.title = clean;
  return ok({ ...form, items: { ...form.items, [id]: renamed } });
}

/**
 * Without its questions: they move into the top container in the place of the section, in order.
 * With them: they are deleted like deleteQuestion does, and questions that depended on them stay (findProblems reports them).
 */
export function deleteSection(form: Form, id: string, options: { withQuestions: boolean }): Result<Form> {
  const found = sectionOf(form, id);
  const root = getContainer(form, form.root);
  if (!found.ok) return found;
  if (!root) return fail('E_VALIDATION', 'root', 'exists', 'The form has no top container.');
  const section = found.value;
  const at = root.children.indexOf(id);
  const inPlace = options.withQuestions ? [] : section.children;
  const children = [...root.children.slice(0, at), ...inPlace, ...root.children.slice(at + 1)];
  const items = { ...form.items, [root.id]: { ...root, children } };
  delete items[id];
  if (options.withQuestions) for (const child of section.children) delete items[child];
  return ok({ ...form, items });
}
